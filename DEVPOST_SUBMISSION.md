# Codegeist 2026 Devpost Submission — VendorGate (Category: Apps for Business Teams)

- **Project Name:** `VendorGate — Zero-Egress Procurement, Contract Redline & CFO Approval Copilot`
- **Tagline (<= 60 chars):** `Zero-egress Jira & Rovo procurement, TCO & approval copilot`
- **Primary Category:** `Apps for Business Teams ($15,000 / $8,000 / $5,000)`
- **Bonus Prize Eligibility:** `Best Forge MCP Server` (`rovo:mcp` with 5 procurement tools + public `SKILL.md`) / `Runs on Atlassian` (100% zero external egress!)
- **Built With:** `atlassian-forge`, `jira`, `confluence`, `rovo`, `mcp`, `nodejs`, `react`, `ui-kit-2`, `forge-kvs`
- **Forge App ID:** `1124924f-5973-4e47-91ef-a5f35c2d5259` (`production`, **Runs on Atlassian** eligible)
- **Live Forge MCP Endpoint:** `https://mcp.atlassian.com/forge/1124924f-5973-4e47-91ef-a5f35c2d5259`
- **Public Agent Skill (`SKILL.md`):** `https://vectoropsdev-boop.github.io/vendorgate-skill/SKILL.md`
- **Target GitHub Repo (MIT):** `https://github.com/vectoropsdev-boop/vendorgate-forge`
- **Cover Image:** `d:\Income_1\codegeist_vendorgate\assets\vendorgate_cover.jpg`

---

## Inspiration
Finance, Procurement, and Legal teams manage millions of dollars of SaaS renewals, vendor quotes, and vendor onboarding requests inside Jira and Confluence — yet critical commercial traps routinely slip past manual review:
- **60–90 day auto-renewal clauses** that silently lock companies into unwanted multi-year contracts.
- **Uncapped 8–15% annual price-uplift escalators** buried in quotes that blow up 3-year Total Cost of Ownership (TCO).
- **Post-approval quote drift**, where a vendor updates pricing or drops a DPA/SOC 2 commitment *after* Finance already signed off in Jira.
- **Data residency blockers**, where CFOs and General Counsel refuse to install SaaS procurement bots that exfiltrate sensitive vendor quotes and pricing to third-party AI servers.

We built **VendorGate** to bring deterministic contract intelligence, 3-year TCO modeling, Confluence policy governance, and cryptographic post-approval drift protection directly inside Atlassian Cloud — with **zero external egress** (`Runs on Atlassian` eligible).

## What It Does
1. **Jira Issue Panel (`VendorGate Procurement & Approval Desk`):**
   - Runs a deterministic **7-Gate Commercial & Legal Audit** on any Jira procurement ticket (Annual Contract Value, Payment Terms, Renewal Uplift Cap, SLA Uptime %, Security/SOC 2/DPA/MSA coverage, Auto-Renewal Notice Trap, and Business Owner / Budget Code).
   - Automatically routes every purchase to the exact **4-tier approval matrix**:
     - `< $10,000/yr`: Department Manager
     - `$10,000–$49,999/yr`: VP Finance
     - `$50,000–$149,999/yr`: CFO + Legal Counsel
     - `$150,000+/yr`: Executive Committee / Board + General Counsel
   - Computes **3-Year Compounded TCO**, annual uplift exposure, and benchmark **negotiable savings** in real time.
   - Includes **1-click Lock Approval** (persists a canonical SHA-256 `approvalDigest` in `@forge/kvs`), **Post Redlines** (posts a structured Jira comment prefixed with a self-comment guard so it never artificially inflates future readiness scores), and **Create Sign-Off Task** (spins up a linked Legal/Finance approval Jira task).

2. **Post-Approval Price-Drift Guard (`avi:jira:updated:issue` Trigger with `ignoreSelf: true`):**
   - Watches every Jira issue whose Finance approval digest was locked in `@forge/kvs`.
   - The moment someone edits pricing, payment terms, or contract clauses after Finance sign-off, VendorGate recomputes the canonical SHA-256 `approvalDigest` and immediately raises a **Post-Approval Price / Term Drift Detected** warning banner in Jira.

3. **Jira Project Page (`VendorGate Spend & Renewal Hub`):**
   - Aggregates live project-wide **Active Annual Spend**, **3-Year Projected TCO**, **Estimated Negotiable Savings**, **Pending CFO/Exec Sign-Offs**, and **Auto-Renewal Traps** with a one-click *Filter Redlines & Traps* toggle.

4. **Confluence Content Byline (`VendorGate Policy Sync` via Confluence REST API v2):**
   - Reads the live Confluence Procurement Policy page using modern **Confluence Cloud REST API v2** (`/wiki/api/v2/pages/{id}`) and cross-references active Jira vendor deals governed by that policy.

5. **Rovo Agent + 5 Native `rovo:mcp` Tools + Public `SKILL.md`:**
   - Exposes `audit-vendor-deal`, `calculate-3yr-tco`, `check-procurement-policy`, `scan-spend-pipeline`, and `create-approval-subtask` to both **Rovo Chat** and external MCP clients (Claude Desktop, Cursor, Copilot) via Atlassian Forge Remote MCP.

## How We Built It
- **100% Zero-Egress Atlassian Forge (`nodejs24.x`):** Zero `permissions.external.fetch` entries — every byte stays inside Atlassian Cloud infrastructure (`Runs on Atlassian` eligible).
- **Pure Deterministic Business Engine (`src/vendorEngine.js`):** Zero external runtime dependencies, strict ADF-to-plain-text extraction, `SELF_COMMENT_PREFIX` loop/inflation guard, negative-lookahead currency parser (preventing `$1,500/month` from mis-matching annual quote patterns), negated auto-renewal detection (`"no auto-renewal"` vs `"60-day auto-renewal"`), and canonical sorted-key SHA-256 digesting.
- **Native UI Kit 2 (`@forge/react`):** Fast, accessible Jira Issue Panel, Jira Project Page, and Confluence Content Byline.
- **Automated Verification (`test/vendorEngine.test.mjs`):** 6/6 native Node.js unit tests verifying high-risk CFO quotes, compliant quick-approve deals, monthly-to-annual normalization, negated auto-renewal handling, self-comment non-inflation, and pipeline spend aggregation.

## Challenges We Ran Into
- **Preventing self-comment score inflation:** Posting a redline checklist containing words like `"SOC 2"` or `"DPA"` back onto a Jira ticket could trick naive keyword scanners into marking missing security gates as passed on the next audit. We solved this with a strict `SELF_COMMENT_PREFIX` filter inside `vendorEngine.js` that excludes VendorGate's own comments during re-evaluation.
- **Ambiguous quote syntax:** Procurement tickets mix monthly subscriptions (`$1,500/month`), annual quotes (`$72,000/yr`), and negated clauses (`"no auto-renewal"`). We built deterministic regex ordering with negative lookaheads and explicit negation guards verified by regression tests.
- **Bounded JQL compliance on Jira Cloud REST v3:** Ensured every `/rest/api/3/search/jql` fallback query enforces bounded date windows (`updated >= -365d ORDER BY updated DESC`) so cross-project scans never fail with Jira Cloud's unbounded-JQL HTTP 400 error.

## Accomplishments That We're Proud Of
- Built a full **Business Teams** (Procurement, Finance, Legal) governance platform across Jira, Confluence (REST v2), Rovo Chat, Forge KVS, Forge Event Triggers, and Forge MCP — with **zero external egress**.
- Cryptographic SHA-256 **post-approval quote-drift locking** that solves a genuine audit nightmare for CFOs and Legal teams.

## What's Next for VendorGate
- Multi-currency FX normalization (EUR/GBP/CAD to USD reporting) stored inside `@forge/kvs`.
- Scheduled 90-day renewal opt-out reminder triggers before auto-renewal notice windows close.
- Marketplace rollout for Finance, Procurement, and Legal operations teams running on Jira & Confluence.
