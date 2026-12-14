---
name: vendorgate-procurement
description: Enterprise vendor quote auditing, auto-renewal trap detection, 3-year TCO modeling, and CFO/Legal approval routing using VendorGate Forge MCP.
---

# VendorGate Procurement & Spend Workflow

- **Atlassian Forge Remote MCP Endpoint:** `https://mcp.atlassian.com/forge/1124924f-5973-4e47-91ef-a5f35c2d5259`
- **Architecture:** 100% Zero-Egress Atlassian Forge (`Runs on Atlassian` eligible — zero third-party data transfer)

When reviewing any SaaS vendor quote, renewal, MSA, or SOW Jira ticket (e.g. `PLAT-33512`):

1. Call `audit-vendor-deal(issueKey)` to evaluate all 7 commercial & legal gates, detect auto-renewal notice traps (`AUTO_RENEWAL_TRAP`) or uncapped uplifts (`EXCESSIVE_PRICE_UPLIFT`), and determine the required approval authority tier.
2. Call `calculate-3yr-tco(issueKey)` to quantify compounded 3-year Total Cost of Ownership and benchmark negotiation savings.
3. Call `check-procurement-policy(issueKey)` to surface matching Confluence Procurement Policies and MSA playbooks via Confluence REST API v2.
4. If Legal, InfoSec, or CFO approval is required, offer to call `create-approval-subtask(issueKey, approverRole, reason)`.
5. For quarterly or executive spend reviews, call `scan-spend-pipeline(projectKey)` to aggregate total annual spend, 3-year TCO, pending CFO sign-offs, and negotiable savings.
