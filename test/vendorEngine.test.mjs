import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  SELF_COMMENT_PREFIX,
  aggregateSpendPipeline,
  buildRedlineChecklistComment,
  calculateThreeYearTco,
  classifyApprovalTier,
  computeApprovalDigest,
  evaluateVendorDeal,
  extractContractTerms,
} = require('../src/vendorEngine.js');

test('extractContractTerms parses ACV, monthly annualized, uplift %, Net terms, and auto-renewal traps', () => {
  const t1 = extractContractTerms(
    'Snowflake Enterprise Renewal: $72,000/yr, 8% annual uplift, Net 15 terms, auto-renewal with 60 days notice, 99.95% uptime SLA.'
  );
  assert.equal(t1.annualValueUsd, 72000);
  assert.equal(t1.renewalUpliftPct, 8);
  assert.equal(t1.paymentTermsDays, 15);
  assert.equal(t1.hasAutoRenewal, true);
  assert.equal(t1.noticeWindowDays, 60);
  assert.equal(t1.slaUptimePct, 99.95);

  const t2 = extractContractTerms('SaaS analytics subscription at $1,500/month with Net 30 terms.');
  assert.equal(t2.annualValueUsd, 18000);
  assert.equal(t2.billingCadence, 'monthly_annualized');
});

test('classifyApprovalTier routes deals accurately from Manager to Executive Board', () => {
  assert.equal(classifyApprovalTier(5000).tierCode, 'TIER_1_DEPT_MANAGER');
  assert.equal(classifyApprovalTier(25000).tierCode, 'TIER_2_VP_FINANCE');
  assert.equal(classifyApprovalTier(75000).tierCode, 'TIER_3_CFO_LEGAL');
  assert.equal(classifyApprovalTier(200000).tierCode, 'TIER_4_EXEC_BOARD');
});

test('calculateThreeYearTco compounds uplift and estimates negotiable savings', () => {
  const tco = calculateThreeYearTco({ annualValueUsd: 100000, renewalUpliftPct: 10 });
  assert.equal(tco.year1Usd, 100000);
  assert.equal(tco.year2Usd, 110000);
  assert.equal(tco.year3Usd, 121000);
  assert.equal(tco.total3YrUsd, 331000);
  assert.ok(tco.estimatedNegotiableSavings3YrUsd > 35000);
});

test('evaluateVendorDeal flags auto-renewal traps and NEVER inflates score from own checklist comment', () => {
  const baseDeal = {
    issueKey: 'PROC-10',
    summary: 'Renew CRM vendor ($60,000/yr)',
    description: 'Vendor wants $60,000/yr with uncapped renewal and 60-day auto-renewal notice.',
    comments: [],
  };
  const first = evaluateVendorDeal(baseDeal);
  assert.equal(first.approvalTier.tierCode, 'TIER_3_CFO_LEGAL');
  assert.ok(first.riskFlags.some((r) => r.code === 'AUTO_RENEWAL_TRAP'));
  assert.ok(first.riskFlags.some((r) => r.code === 'EXCESSIVE_PRICE_UPLIFT'));

  // Posting VendorGate's own checklist comment (which mentions SOC 2, DPA, MSA, SLA, Net 30) MUST NOT raise score!
  const botComment = buildRedlineChecklistComment(first);
  assert.ok(botComment.startsWith(SELF_COMMENT_PREFIX));
  const afterBot = evaluateVendorDeal({ ...baseDeal, comments: [botComment] });
  assert.equal(afterBot.readinessScore, first.readinessScore);
  assert.equal(afterBot.approvalDigest, first.approvalDigest);
});

test('evaluateVendorDeal scores a complete clean enterprise deal as READY_FOR_SIGNATURE', () => {
  const clean = evaluateVendorDeal({
    issueKey: 'PROC-22',
    summary: 'Datadog Observability Annual Agreement ($42,000/yr)',
    description:
      'Annual quote: $42,000/yr, Net 45 invoicing, 3% annual uplift cap, no auto-renewal, SOC 2 Type II + signed DPA attached, 99.9% uptime SLA with service credits, MSA liability cap approved, Cost Center CC-401 ROI business case approved by VP Finance.',
  });
  assert.equal(clean.readinessScore, 100);
  assert.equal(clean.verdict, 'READY_FOR_SIGNATURE');
  assert.equal(clean.riskFlags.length, 0);
});

test('computeApprovalDigest is key-order invariant and aggregateSpendPipeline sums accurately', () => {
  assert.equal(
    computeApprovalDigest({ b: 2, a: { y: 1, x: 0 } }),
    computeApprovalDigest({ a: { x: 0, y: 1 }, b: 2 })
  );
  const d1 = evaluateVendorDeal({ issueKey: 'P-1', summary: 'Vendor A $80,000/yr', description: 'auto-renewal 60 days notice' });
  const d2 = evaluateVendorDeal({ issueKey: 'P-2', summary: 'Vendor B $20,000/yr', description: 'Net 30' });
  const agg = aggregateSpendPipeline([d1, d2]);
  assert.equal(agg.dealCount, 2);
  assert.equal(agg.totalAnnualSpendUsd, 100000);
  assert.equal(agg.pendingExecApprovals, 1);
  assert.equal(agg.autoRenewalTraps, 1);
});
