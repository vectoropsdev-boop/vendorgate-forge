/**
 * VendorGate Atlassian Forge Backend Resolver, 5 Rovo/MCP Actions & Price-Drift Trigger.
 * 100% Zero-Egress (Runs on Atlassian eligible) using Jira REST v3, Confluence REST v2 & @forge/kvs.
 */

const Resolver = require('@forge/resolver').default;
const api = require('@forge/api').default;
const { route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const {
  evaluateVendorDeal,
  buildRedlineChecklistComment,
  aggregateSpendPipeline,
  extractPlainText,
} = require('./vendorEngine');

const resolver = new Resolver();

function adfParagraph(text) {
  return {
    type: 'doc',
    version: 1,
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  };
}

async function fetchJiraIssue(issueKey, useApp = false) {
  const client = useApp ? api.asApp() : api.asUser();
  const resp = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,comment,status,updated,project`,
    { headers: { Accept: 'application/json' } }
  );
  if (!resp.ok) {
    throw new Error(`Jira issue ${issueKey} lookup failed (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  const fields = data.fields || {};
  const comments = (fields.comment?.comments || []).map((c) => c.body);
  return {
    issueKey: data.key || issueKey,
    projectKey: fields.project?.key || '',
    summary: fields.summary || '',
    description: fields.description,
    comments,
    status: fields.status?.name || 'Open',
    updated: fields.updated || null,
  };
}

async function searchConfluencePolicies(queryText) {
  const terms = (queryText || 'procurement vendor approval policy')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 4);
  const cql = terms.length
    ? `type=page AND (${terms.map((t) => `text ~ "${t}"`).join(' OR ')} OR title ~ "Procurement" OR title ~ "Vendor")`
    : 'type=page AND (title ~ "Procurement" OR title ~ "Vendor")';

  const resp = await api
    .asUser()
    .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=4&expand=version`, {
      headers: { Accept: 'application/json' },
    });
  if (!resp.ok) return [];
  const data = await resp.json();
  return (data.results || []).map((p) => ({
    id: String(p.id),
    title: p.title || 'Untitled Policy',
    updatedAt: p.version?.when || null,
    url: p._links?.webui ? `/wiki${p._links.webui}` : null,
  }));
}

async function analyzeDealFull(issueKey) {
  const issue = await fetchJiraIssue(issueKey);
  const audit = evaluateVendorDeal(issue);
  const policies = await searchConfluencePolicies(issue.summary);
  const savedLock = await kvs.get(`vg_approval:${issueKey}`).catch(() => null);
  const priceDriftAlert = Boolean(
    savedLock && savedLock.approvalDigest && savedLock.approvalDigest !== audit.approvalDigest
  );
  return {
    ...audit,
    projectKey: issue.projectKey,
    matchedPolicies: policies,
    approvalLock: savedLock,
    priceDriftAlert,
  };
}

resolver.define('getVendorAudit', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) throw new Error('Missing issueKey');
  return analyzeDealFull(issueKey);
});

resolver.define('lockFinanceApproval', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) throw new Error('Missing issueKey');
  const full = await analyzeDealFull(issueKey);
  const lockObj = {
    issueKey,
    approvedAt: new Date().toISOString(),
    annualValueUsd: full.terms.annualValueUsd,
    approvalDigest: full.approvalDigest,
    tierCode: full.approvalTier.tierCode,
    drifted: false,
  };
  await kvs.set(`vg_approval:${issueKey}`, lockObj);
  return { ok: true, approvalLock: lockObj };
});

resolver.define('postRedlineComment', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) throw new Error('Missing issueKey');
  const full = await analyzeDealFull(issueKey);
  const body = buildRedlineChecklistComment(full);
  const resp = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adfParagraph(body) }),
  });
  if (!resp.ok) throw new Error(`Failed posting comment (HTTP ${resp.status})`);
  return { ok: true };
});

resolver.define('createApprovalTask', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  const approverRole = payload?.approverRole || 'VP Finance & Legal';
  const reason = payload?.reason || 'Commercial redline & contract approval required before signature.';
  const issue = await fetchJiraIssue(issueKey);
  const createResp = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: issue.projectKey },
        summary: `[${approverRole} Approval] ${issueKey}: ${issue.summary.slice(0, 70)}`,
        description: adfParagraph(`Parent Procurement Ticket: ${issueKey}\nRequired Approver: ${approverRole}\nDetails: ${reason}`),
        issuetype: { name: 'Task' },
      },
    }),
  });
  if (!createResp.ok) throw new Error(`Failed creating approval task (HTTP ${createResp.status})`);
  const created = await createResp.json();
  return { ok: true, createdKey: created.key };
});

resolver.define('getSpendPipeline', async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key || '';
  const jql = projectKey
    ? `project = "${projectKey}" ORDER BY updated DESC`
    : 'updated >= -365d ORDER BY updated DESC';
  const resp = await api
    .asUser()
    .requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=25&fields=summary,description,comment,status,updated`, {
      headers: { Accept: 'application/json' },
    });
  if (!resp.ok) throw new Error(`Spend search failed (HTTP ${resp.status})`);
  const data = await resp.json();
  const audits = (data.issues || []).map((iss) =>
    evaluateVendorDeal({
      issueKey: iss.key,
      summary: iss.fields?.summary || '',
      description: iss.fields?.description,
      comments: (iss.fields?.comment?.comments || []).map((c) => c.body),
      status: iss.fields?.status?.name || 'Open',
      updated: iss.fields?.updated || null,
    })
  );
  return {
    projectKey: projectKey || 'ALL',
    summary: aggregateSpendPipeline(audits),
    deals: audits,
  };
});

resolver.define('getConfluencePolicyCoverage', async ({ context }) => {
  const pageId = context?.extension?.content?.id;
  if (!pageId) throw new Error('Missing Confluence page ID');
  // Confluence Cloud REST API v2 (never deprecated v1!)
  const pageResp = await api
    .asUser()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, {
      headers: { Accept: 'application/json' },
    });
  if (!pageResp.ok) throw new Error(`Confluence v2 page fetch failed (HTTP ${pageResp.status})`);
  const page = await pageResp.json();
  const pageTitle = page.title || 'Procurement Policy';
  const pageText = extractPlainText(page.body?.storage?.value || '');
  const updatedAt = page.version?.createdAt || null;

  const jiraResp = await api
    .asUser()
    .requestJira(route`/rest/api/3/search/jql?jql=${'updated >= -365d ORDER BY updated DESC'}&maxResults=15&fields=summary,description,comment,status,updated`, {
      headers: { Accept: 'application/json' },
    });
  const jiraData = jiraResp.ok ? await jiraResp.json() : { issues: [] };
  const deals = (jiraData.issues || []).map((iss) =>
    evaluateVendorDeal({
      issueKey: iss.key,
      summary: iss.fields?.summary || '',
      description: iss.fields?.description,
      comments: (iss.fields?.comment?.comments || []).map((c) => c.body),
      status: iss.fields?.status?.name || 'Open',
      updated: iss.fields?.updated || null,
    })
  );

  return {
    pageId: String(pageId),
    pageTitle,
    updatedAt,
    policyExcerpt: pageText.slice(0, 260),
    governedDeals: deals.slice(0, 8),
    pipelineSummary: aggregateSpendPipeline(deals),
  };
});

exports.resolverHandler = resolver.getDefinitions();

// 5 Rovo Agent & Forge MCP Actions
exports.auditVendorDealAction = async (payload) => analyzeDealFull(payload.issueKey);
exports.calculate3YrTcoAction = async (payload) => {
  const full = await analyzeDealFull(payload.issueKey);
  return { issueKey: full.issueKey, annualValueUsd: full.terms.annualValueUsd, tco: full.tco, riskFlags: full.riskFlags };
};
exports.checkProcurementPolicyAction = async (payload) => {
  const full = await analyzeDealFull(payload.issueKey);
  return { issueKey: full.issueKey, approvalTier: full.approvalTier, matchedPolicies: full.matchedPolicies };
};
exports.scanSpendPipelineAction = async (payload) => {
  const jql = payload?.projectKey
    ? `project = "${payload.projectKey}" ORDER BY updated DESC`
    : 'updated >= -365d ORDER BY updated DESC';
  const resp = await api
    .asUser()
    .requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=20&fields=summary,description,comment,status,updated`, {
      headers: { Accept: 'application/json' },
    });
  if (!resp.ok) return { error: `HTTP ${resp.status}` };
  const data = await resp.json();
  const audits = (data.issues || []).map((iss) =>
    evaluateVendorDeal({
      issueKey: iss.key,
      summary: iss.fields?.summary || '',
      description: iss.fields?.description,
      comments: (iss.fields?.comment?.comments || []).map((c) => c.body),
      status: iss.fields?.status?.name || 'Open',
      updated: iss.fields?.updated || null,
    })
  );
  return { summary: aggregateSpendPipeline(audits), topDeals: audits.slice(0, 8) };
};
exports.createApprovalSubtaskAction = async (payload) => {
  const issue = await fetchJiraIssue(payload.issueKey);
  const createResp = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: issue.projectKey },
        summary: `[${payload.approverRole} Sign-Off] ${payload.issueKey}: ${issue.summary.slice(0, 70)}`,
        description: adfParagraph(`Parent Deal: ${payload.issueKey}\nApprover: ${payload.approverRole}\nReason: ${payload.reason || 'Contract approval'}`),
        issuetype: { name: 'Task' },
      },
    }),
  });
  if (!createResp.ok) return { ok: false, status: createResp.status };
  const created = await createResp.json();
  return { ok: true, createdKey: created.key };
};

// Post-Approval Price-Drift Trigger (ignoreSelf: true prevents infinite loops!)
exports.issueUpdatedTrigger = async (event) => {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;
  const savedLock = await kvs.get(`vg_approval:${issueKey}`).catch(() => null);
  if (!savedLock || !savedLock.approvalDigest) return;
  const latest = await fetchJiraIssue(issueKey, true);
  const audit = evaluateVendorDeal(latest);
  if (audit.approvalDigest !== savedLock.approvalDigest) {
    await kvs.set(`vg_approval:${issueKey}`, {
      ...savedLock,
      drifted: true,
      driftedAt: new Date().toISOString(),
      latestAnnualValueUsd: audit.terms.annualValueUsd,
      latestDigest: audit.approvalDigest,
    });
  }
};
