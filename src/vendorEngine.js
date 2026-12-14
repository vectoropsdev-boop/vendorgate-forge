/**
 * VendorGate Core Commercial, Procurement & Contract Risk Engine (Pure Zero-Dependency JS)
 *
 * Designed for Atlassian Codegeist 2026 — Category: Apps for Business Teams.
 * - Deterministic extraction of annual contract value (ACV), uplift %, term, Net payment terms, SLA %
 * - 7-Gate Commercial & Legal Readiness Audit (with SELF_COMMENT_PREFIX anti-inflation protection)
 * - Auto-renewal & uncapped price-uplift trap detector
 * - Budget authority tier routing (Manager -> VP Finance -> CFO + Legal -> Executive Board)
 * - 3-Year compounded TCO & negotiable savings estimator
 * - Canonical sorted-key SHA-256 approvalDigest for post-approval quote-drift alerts
 */

const crypto = require('crypto');

const SELF_COMMENT_PREFIX = '[VendorGate Redline & Approval Brief]';

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalStringify(v)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`)
    .join(',')}}`;
}

function computeApprovalDigest(payload) {
  return crypto.createHash('sha256').update(canonicalStringify(payload), 'utf8').digest('hex');
}

function extractPlainText(input) {
  if (!input) return '';
  if (typeof input === 'string') {
    return input
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (Array.isArray(input)) {
    return input.map(extractPlainText).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  if (typeof input === 'object') {
    if (typeof input.text === 'string') return input.text;
    if (Array.isArray(input.content)) return extractPlainText(input.content);
  }
  return '';
}

function parseDollarValue(rawNum, suffix) {
  const clean = Number(String(rawNum).replace(/,/g, ''));
  if (!Number.isFinite(clean) || clean <= 0) return null;
  const s = (suffix || '').toLowerCase();
  if (s === 'm' || s === 'million') return Math.round(clean * 1_000_000);
  if (s === 'k') return Math.round(clean * 1_000);
  return Math.round(clean);
}

/**
 * Extracts annual contract value (ACV) in USD cleanly from procurement text.
 * Supports: "$48,000/yr", "$120k annual", "$4,000/mo" (annualized x12), "USD 75,000".
 */
function extractContractTerms(text) {
  const src = text || '';
  let annualValueUsd = null;
  let billingCadence = 'unknown';

  // Monthly explicit figures (annualize x12)
  const monthlyRe = /(?:\$|USD\s*)(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*([kKmM])?\s*(?:\/\s*mo(?:nth)?|per\s+month|monthly)\b/i;
  const annualRe = /(?:\$|USD\s*)(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*([kKmM]|million)?(?!\s*(?:\/\s*mo(?:nth)?|per\s+month|monthly)\b)(?:\s*(?:\/\s*yr|\/\s*year|per\s+year|annually|annual|acv|total|contract|quote))?/gi;

  const monthlyM = monthlyRe.exec(src);
  let bestAnnual = null;
  let match;
  while ((match = annualRe.exec(src)) !== null) {
    const val = parseDollarValue(match[1], match[2]);
    if (val !== null && val >= 500 && val <= 50_000_000) {
      if (bestAnnual === null || val > bestAnnual) {
        bestAnnual = val;
      }
    }
  }

  if (bestAnnual !== null) {
    annualValueUsd = bestAnnual;
    billingCadence = 'annual';
  } else if (monthlyM) {
    const moVal = parseDollarValue(monthlyM[1], monthlyM[2]);
    if (moVal !== null && moVal >= 50) {
      annualValueUsd = moVal * 12;
      billingCadence = 'monthly_annualized';
    }
  }

  // Renewal uplift percentage (e.g. "8% uplift", "7% annual increase", "capped at 3%")
  const upliftM = /\b(\d{1,2}(?:\.\d+)?)\s*%\s*(?:annual\s+)?(?:uplift|increase|escalation|price\s+cap|cap\b)/i.exec(src);
  const uncappedRenewal = /\b(?:uncapped\s+(?:renewal|uplift|increase)|no\s+price\s+cap|standard\s+list\s+price\s+at\s+renewal)\b/i.test(src);
  const renewalUpliftPct = upliftM ? Number(upliftM[1]) : (uncappedRenewal ? 10 : 5);

  // Payment terms (Net 15 / Net 30 / Net 45 / Net 60)
  const netM = /\bNet[\s-]?(\d{2})\b/i.exec(src);
  const paymentTermsDays = netM ? Number(netM[1]) : null;

  // Auto-renewal notice trap (respect explicit negations like "no auto-renewal"!)
  const negatedAutoRenewal = /\b(?:no|without|not|non[\s-]?|disable[sd]?|remove[sd]?|opt[\s-]?in\s+only,?\s+no)\s+(?:auto[\s-]?renew(?:al|s|ing)?|automatic\s+renewal)\b/i.test(src);
  const hasAutoRenewal = !negatedAutoRenewal && /\b(?:auto[\s-]?renew(?:al|s|ing)?|automatic\s+renewal)\b/i.test(src);
  const noticeM = /\b(\d{2,3})[\s-]?days?\s*(?:prior\s+)?(?:written\s+)?(?:notice|opt[\s-]?out|cancellation)\b/i.exec(src);
  const noticeWindowDays = noticeM ? Number(noticeM[1]) : null;

  // SLA Uptime %
  const slaM = /\b(99(?:\.\d{1,3})?)\s*%\s*(?:uptime|sla|availability)?/i.exec(src);
  const slaUptimePct = slaM ? Number(slaM[1]) : null;

  return {
    annualValueUsd,
    billingCadence,
    renewalUpliftPct,
    uncappedRenewal,
    paymentTermsDays,
    hasAutoRenewal,
    noticeWindowDays,
    slaUptimePct,
  };
}

function classifyApprovalTier(annualValueUsd) {
  if (annualValueUsd === null || annualValueUsd === undefined) {
    return {
      tierCode: 'TIER_UNPRICED',
      label: 'Quote Required Before Routing',
      approvers: ['Department Owner', 'Procurement Desk'],
      requiresLegal: false,
    };
  }
  if (annualValueUsd >= 150_000) {
    return {
      tierCode: 'TIER_4_EXEC_BOARD',
      label: 'Executive / Board & General Counsel',
      approvers: ['CFO', 'General Counsel', 'CISO', 'Executive Sponsor'],
      requiresLegal: true,
    };
  }
  if (annualValueUsd >= 50_000) {
    return {
      tierCode: 'TIER_3_CFO_LEGAL',
      label: 'CFO + Legal & InfoSec Sign-Off',
      approvers: ['CFO', 'Legal Counsel', 'InfoSec Lead'],
      requiresLegal: true,
    };
  }
  if (annualValueUsd >= 10_000) {
    return {
      tierCode: 'TIER_2_VP_FINANCE',
      label: 'VP Finance + Procurement Review',
      approvers: ['VP Finance', 'Procurement Manager'],
      requiresLegal: false,
    };
  }
  return {
    tierCode: 'TIER_1_DEPT_MANAGER',
    label: 'Department Manager Fast-Track',
    approvers: ['Department Manager'],
    requiresLegal: false,
  };
}

function calculateThreeYearTco(terms) {
  const baseAcv = terms.annualValueUsd || 0;
  const r = (terms.renewalUpliftPct || 0) / 100;
  const year1 = baseAcv;
  const year2 = Math.round(year1 * (1 + r));
  const year3 = Math.round(year2 * (1 + r));
  const total3Yr = year1 + year2 + year3;

  // Benchmark negotiated target: cap uplift at 3% and achieve 8% multi-year/benchmark discount on >$25k deals
  const targetRate = Math.min(r, 0.03);
  const targetY1 = baseAcv >= 25_000 ? Math.round(baseAcv * 0.92) : baseAcv;
  const targetY2 = Math.round(targetY1 * (1 + targetRate));
  const targetY3 = Math.round(targetY2 * (1 + targetRate));
  const target3Yr = targetY1 + targetY2 + targetY3;
  const estimatedSavings3Yr = Math.max(0, total3Yr - target3Yr);

  return {
    year1Usd: year1,
    year2Usd: year2,
    year3Usd: year3,
    total3YrUsd: total3Yr,
    benchmark3YrUsd: target3Yr,
    estimatedNegotiableSavings3YrUsd: estimatedSavings3Yr,
    assumedUpliftPct: terms.renewalUpliftPct,
  };
}

const COMMERCIAL_GATES = [
  {
    id: 'budget_quote',
    title: 'Pricing & Annual Contract Value',
    weight: 18,
    check: (text, terms) => terms.annualValueUsd !== null,
    remediation: 'Attach vendor quote with clear annual USD contract value (ACV) and seat/usage quantities.',
  },
  {
    id: 'payment_terms',
    title: 'Payment Terms (Net 30+)',
    weight: 12,
    check: (text, terms) => terms.paymentTermsDays !== null && terms.paymentTermsDays >= 30,
    remediation: 'Negotiate standard Net 30 or Net 45 invoicing terms (avoid upfront credit-card or Net 15 lock-in).',
  },
  {
    id: 'renewal_cap',
    title: 'Renewal & Price-Uplift Protection',
    weight: 18,
    check: (text, terms) => !terms.uncappedRenewal && (!terms.hasAutoRenewal || (terms.noticeWindowDays !== null && terms.noticeWindowDays <= 30)) && terms.renewalUpliftPct <= 5,
    remediation: 'Remove automatic renewal trap (or cap opt-out notice <= 30 days) and cap annual renewal uplift at <= 3–5%.',
  },
  {
    id: 'security_dpa',
    title: 'SOC 2 / ISO 27001 & Data Processing (DPA)',
    weight: 16,
    check: (text) => /\b(?:soc\s*2|iso\s*27001|dpa|data\s+processing\s+agreement|gdpr|baa|hipaa|security\s+review)\b/i.test(text),
    remediation: 'Collect vendor SOC 2 Type II / ISO 27001 report and signed Data Processing Agreement (DPA).',
  },
  {
    id: 'sla_remedy',
    title: 'Uptime SLA & Service Credits',
    weight: 12,
    check: (text, terms) => terms.slaUptimePct !== null || /\b(?:sla|service\s+level|service\s+credits?|uptime)\b/i.test(text),
    remediation: 'Confirm written >= 99.9% availability SLA with explicit service-credit remedies.',
  },
  {
    id: 'legal_msa',
    title: 'MSA, Liability Cap & Termination Rights',
    weight: 12,
    check: (text) => /\b(?:msa|master\s+services\s+agreement|liability\s+cap|indemnif|termination\s+for\s+convenience|redline)\b/i.test(text),
    remediation: 'Confirm standard MSA liability cap (12 months fees) and termination-for-cause/convenience terms.',
  },
  {
    id: 'business_owner',
    title: 'Business Justification & Cost Center',
    weight: 12,
    check: (text) => /\b(?:cost\s+center|budget\s+code|roi|business\s+case|owner|department|sponsor|approved\s+budget)\b/i.test(text),
    remediation: 'Document the sponsoring business owner, cost center code, and measurable ROI/replacement savings.',
  },
];

function evaluateVendorDeal({ issueKey, summary, description, comments = [], status = 'Open', updated = null }) {
  // Filter out VendorGate's own posted checklists so bot comments never inflate scores!
  const humanComments = (comments || [])
    .map((c) => extractPlainText(c))
    .filter((txt) => txt && !txt.startsWith(SELF_COMMENT_PREFIX));

  const combinedText = [summary || '', extractPlainText(description), ...humanComments].join('\n');
  const terms = extractContractTerms(combinedText);
  const approvalTier = classifyApprovalTier(terms.annualValueUsd);
  const tco = calculateThreeYearTco(terms);

  const gates = COMMERCIAL_GATES.map((g) => {
    const passed = Boolean(g.check(combinedText, terms));
    return {
      id: g.id,
      title: g.title,
      weight: g.weight,
      passed,
      remediation: passed ? null : g.remediation,
    };
  });

  const readinessScore = gates.reduce((acc, g) => acc + (g.passed ? g.weight : 0), 0);

  // Explicit red-flag risk traps surfaced prominently to Finance & Legal
  const riskFlags = [];
  if (terms.hasAutoRenewal && (terms.noticeWindowDays === null || terms.noticeWindowDays > 30)) {
    riskFlags.push({
      code: 'AUTO_RENEWAL_TRAP',
      severity: 'HIGH',
      message: `Auto-renewal clause detected (${terms.noticeWindowDays ? `${terms.noticeWindowDays}-day notice` : 'unspecified notice window'}). Request opt-in renewal or <= 30-day notice.`,
    });
  }
  if (terms.uncappedRenewal || terms.renewalUpliftPct > 5) {
    riskFlags.push({
      code: 'EXCESSIVE_PRICE_UPLIFT',
      severity: 'HIGH',
      message: `Renewal price uplift is ${terms.uncappedRenewal ? 'uncapped' : `${terms.renewalUpliftPct}%/yr`}. Redline to <= 3–5% hard cap.`,
    });
  }
  if (terms.paymentTermsDays !== null && terms.paymentTermsDays < 30) {
    riskFlags.push({
      code: 'SHORT_PAYMENT_TERMS',
      severity: 'MEDIUM',
      message: `Vendor requests Net ${terms.paymentTermsDays} payment terms. Standard enterprise policy requires Net 30+.`,
    });
  }
  if (approvalTier.requiresLegal && !gates.find((g) => g.id === 'legal_msa').passed) {
    riskFlags.push({
      code: 'LEGAL_REVIEW_REQUIRED',
      severity: 'HIGH',
      message: `Deal ACV ($${(terms.annualValueUsd || 0).toLocaleString('en-US')}) requires Legal MSA & liability review before signature.`,
    });
  }

  const verdict =
    readinessScore >= 80 && riskFlags.filter((r) => r.severity === 'HIGH').length === 0
      ? 'READY_FOR_SIGNATURE'
      : readinessScore >= 50
        ? 'REDLINES_NEEDED'
        : 'BLOCKED_MISSING_DOCS';

  const approvalDigest = computeApprovalDigest({
    issueKey,
    annualValueUsd: terms.annualValueUsd,
    renewalUpliftPct: terms.renewalUpliftPct,
    paymentTermsDays: terms.paymentTermsDays,
    hasAutoRenewal: terms.hasAutoRenewal,
    readinessScore,
    riskCodes: riskFlags.map((r) => r.code).sort(),
  });

  return {
    issueKey,
    summary: summary || '',
    status,
    updated,
    readinessScore,
    verdict,
    terms,
    approvalTier,
    tco,
    gates,
    failedGates: gates.filter((g) => !g.passed),
    riskFlags,
    approvalDigest,
  };
}

function buildRedlineChecklistComment(audit) {
  const lines = [
    `${SELF_COMMENT_PREFIX} Commercial Audit for ${audit.issueKey}`,
    `• Deal Readiness: ${audit.readinessScore}/100 (${audit.verdict})`,
    `• Annual Value (ACV): ${audit.terms.annualValueUsd ? `$${audit.terms.annualValueUsd.toLocaleString('en-US')}` : 'Not specified'} · 3-Yr TCO: $${audit.tco.total3YrUsd.toLocaleString('en-US')} (Est. Negotiable Savings: $${audit.tco.estimatedNegotiableSavings3YrUsd.toLocaleString('en-US')})`,
    `• Approval Routing: ${audit.approvalTier.label} (${audit.approvalTier.approvers.join(', ')})`,
    `• Canonical Approval Digest: ${audit.approvalDigest.slice(0, 16)}`,
  ];
  if (audit.riskFlags.length > 0) {
    lines.push('• Contract Red Flags:');
    for (const rf of audit.riskFlags) {
      lines.push(`  - [${rf.severity}] ${rf.code}: ${rf.message}`);
    }
  }
  if (audit.failedGates.length > 0) {
    lines.push('• Required Items Before Signature:');
    for (const fg of audit.failedGates) {
      lines.push(`  - [ ] ${fg.title}: ${fg.remediation}`);
    }
  }
  return lines.join('\n');
}

function aggregateSpendPipeline(audits) {
  let totalAnnualSpendUsd = 0;
  let total3YrTcoUsd = 0;
  let totalNegotiableSavingsUsd = 0;
  let pendingExecApprovals = 0;
  let autoRenewalTraps = 0;

  for (const a of audits) {
    totalAnnualSpendUsd += a.terms.annualValueUsd || 0;
    total3YrTcoUsd += a.tco.total3YrUsd || 0;
    totalNegotiableSavingsUsd += a.tco.estimatedNegotiableSavings3YrUsd || 0;
    if (a.approvalTier.tierCode === 'TIER_3_CFO_LEGAL' || a.approvalTier.tierCode === 'TIER_4_EXEC_BOARD') {
      pendingExecApprovals += 1;
    }
    if (a.riskFlags.some((r) => r.code === 'AUTO_RENEWAL_TRAP')) {
      autoRenewalTraps += 1;
    }
  }

  const meanReadiness = audits.length
    ? Math.round(audits.reduce((s, a) => s + a.readinessScore, 0) / audits.length)
    : 0;

  return {
    dealCount: audits.length,
    totalAnnualSpendUsd,
    total3YrTcoUsd,
    totalNegotiableSavingsUsd,
    pendingExecApprovals,
    autoRenewalTraps,
    meanReadiness,
  };
}

module.exports = {
  SELF_COMMENT_PREFIX,
  canonicalStringify,
  computeApprovalDigest,
  extractPlainText,
  extractContractTerms,
  classifyApprovalTier,
  calculateThreeYearTco,
  evaluateVendorDeal,
  buildRedlineChecklistComment,
  aggregateSpendPipeline,
};
