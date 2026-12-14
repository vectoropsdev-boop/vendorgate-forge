# VendorGate — Zero-Egress Procurement, Contract SLA & CFO Approval Copilot

> **Atlassian Codegeist 2026 (Apps for Business Teams + Best Forge MCP Server)** · 100% Serverless Atlassian Forge (`nodejs24.x`) · **Runs on Atlassian Eligible** (Zero External Data Egress)

**VendorGate** brings deterministic SaaS contract intelligence, 3-year compounded TCO modeling, Confluence procurement policy governance, native Rovo Chat automation, and cryptographic SHA-256 post-approval quote-drift protection directly into Jira and Confluence — without a single byte of confidential pricing leaving Atlassian Cloud.

---

## Live Atlassian Forge Deployment

- **Forge App ID:** `1124924f-5973-4e47-91ef-a5f35c2d5259` (`production`, **Runs on Atlassian** eligible)
- **Atlassian Forge Remote MCP Endpoint:** `https://mcp.atlassian.com/forge/1124924f-5973-4e47-91ef-a5f35c2d5259`
- **One-Click Forge Install Link (Jira + Confluence):** See [INSTALL_LINK.txt](INSTALL_LINK.txt)
- **Agent Companion Skill:** [skills/vendorgate-procurement/SKILL.md](skills/vendorgate-procurement/SKILL.md)

---

## Key Capabilities for Finance, Procurement & Legal Teams

1. **Jira Issue Panel (`VendorGate Procurement & Approval Desk`)**
   - Deterministic **7-Gate Commercial & Legal Audit**: Annual Contract Value (ACV), Payment Terms (Net 30+), Renewal & Uplift Cap Protection, SOC 2 / ISO 27001 & DPA, Uptime SLA & Service Credits, MSA Liability Cap & Termination Rights, and Business Owner / Cost Center.
   - Automatic **4-Tier Approval Routing**:
     - `< $10,000/yr` -> Department Manager
     - `$10,000–$49,999/yr` -> VP Finance
     - `$50,000–$149,999/yr` -> CFO + Legal & InfoSec Sign-Off
     - `$150,000+/yr` -> Executive Committee / Board + General Counsel
   - Real-time **3-Year Compounded TCO** & benchmark **Negotiable Savings** modeling.
   - **1-Click Actions:** `Lock Approval` (stores canonical SHA-256 `approvalDigest` in `@forge/kvs`), `Post Redlines` (protected with `SELF_COMMENT_PREFIX` so checklists never inflate readiness scores), and `Create Sign-Off Task` (linked Legal/Finance approval Jira task).

2. **Post-Approval Price-Drift Guard (`avi:jira:updated:issue`, `ignoreSelf: true`)**
   - Watches locked deals in `@forge/kvs`. If quote pricing, payment terms, or renewal clauses are edited *after* Finance approval, VendorGate recomputes the SHA-256 digest and immediately flags **Post-Approval Price / Term Drift** in Jira.

3. **Jira Project Page (`VendorGate Spend & Renewal Hub`)**
   - Executive project-wide rollup of **Active Annual Spend**, **3-Yr Projected TCO**, **Estimated Negotiable Savings**, **Pending CFO/Exec Sign-Offs**, and **Auto-Renewal Traps** with one-click redline filtering.

4. **Confluence Content Byline (`VendorGate Policy Sync` via Confluence REST API v2)**
   - Reads live Legal/Procurement policy pages via `/wiki/api/v2/pages/{id}` and surfaces active Jira vendor deals governed by that policy.

5. **Native Rovo Agent (`VendorGate Spend Copilot`) + 5 `rovo:mcp` Tools**
   - `audit-vendor-deal`
   - `calculate-3yr-tco`
   - `check-procurement-policy`
   - `scan-spend-pipeline`
   - `create-approval-subtask`

---

## Architecture & Security

- **Zero External Egress:** `manifest.yml` declares **zero** `permissions.external.fetch` domains — 100% of vendor quotes, pricing, and approval digests stay inside Atlassian Cloud (`@forge/kvs` + Jira/Confluence APIs).
- **Pure Deterministic Engine (`src/vendorEngine.js`):** Zero external runtime packages, strict ADF text extraction, negative-lookahead currency normalization, negated auto-renewal clause handling, and key-order-invariant SHA-256 hashing.
- **Native UI Kit 2 (`@forge/react`):** Fast, accessible Jira Issue Panel, Jira Project Page, and Confluence Content Byline.

---

## Run Automated Tests

```bash
npm install
npm test
```

All 6 unit test suites (`test/vendorEngine.test.mjs`) run via built-in Node.js `node:test` with zero external test dependencies.

## License

MIT — see [LICENSE](LICENSE).
