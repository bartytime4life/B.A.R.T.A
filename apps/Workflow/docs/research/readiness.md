# 7X · Enterprise integration evidence and release holds

## Repository reconciliation

Main at 9d096a2 includes #96. #97 merged into review/outcome-learning after the main integration, leaving the 15 financial files absent or behind on main. The prerequisite commit restores the exact #97 file versions. #92 targeted review/resource-checks. Its eight-file operator handoff difference includes crew, payroll and run-event code. The handoff guide is absent on main. Reconcile separately against current run custody before adopting it. No complete standalone 7T foundation was verified. See [executive audit](executive-audit.md), [financial workflow](decision-value.md) and [delivery pilot](outcome-learning.md).

## Ownership and acceptance matrix

Evidence comes from the repository catalog, docs/alignment/ownership.json, code and isolated exercises. A destination in the catalog is not proof of an available installation.

| Domain | Authoritative link and evidence | Readiness boundary |
|---|---|---|
| Sales and Demand Desk | src/sales.mjs and scripts/network-smoke.mjs connect full sales reference to demand and material request | Short references are ambiguous. Quotation lifecycle not exercised |
| Purchasing and inventory | lib/fabric.mjs indexes request sources, PO lines and receipt IDs. scripts/purchasing-smoke.mjs covers approvals and partial receipts | Multiple sources can share a PO. No inferred expense allocation |
| Shipping and Receiving | src/returns.mjs, src/dispatch.mjs and lib/reconcile.mjs distinguish recorded delivery, return, reversal and Desk acknowledgment | Customer-signed arrival time unavailable |
| Accounting | lib/order-economics.mjs and scripts/economics-smoke.mjs match reviewed job, postings and receipt | Manager must reattach the matching Ledger file. No live notification from a private export |
| Operations | scripts/operations-smoke.mjs compares bundled modules, returns and damaged feed handling | No assumption of continuous synchronization |
| Workflow, forecasts, digital twin and decisions | lib/forecast-register.mjs, lib/execution-store.mjs and test/shortage.test.mjs exercise frozen order, independently verified tasks, floor events, split shipments and recovery allocation | Single dedicated job and exclusive recovery only. Financial fixture supplies reviewed postings |
| Maintenance and Training | lib/pulse.mjs and scripts/crew-smoke.mjs check outage and qualification evidence | No new payroll or operator handoff approval |
| Payroll, Employee Portal, Compliance and Safety | public/capabilities.js and existing crew qualification boundaries | No new private record joins. Cross-role field access and packaged deployment require separate acceptance |
| Customer Support, IT Helpdesk, Marketing | Executive directory and front-door workspaces | No assumed warranty, ticket or campaign cost attribution |
| Business Central Storage Backup | Central test_backup.py, test_live.py and test_central_state.py cover temporary archives, WAL, open writers, lock contention and checksum failure | No full installation restore, production RPO or RTO claim |

## Manager procedure and change impact

- Executive → Integration shows verified feed count, checkpoint and findings by responsible role. This filter does not grant permissions. Only managers can load financial evidence. Ask about outdated reports, a demand ID, or recovery evidence. Unavailable restore evidence returns ABSTAIN.
- The checkpoint now includes all stock balance and arrival revisions, even if the envelope timestamp is unchanged. A changed workspace may conservatively invalidate unrelated orders. No source ID is merged or rewritten. The scoped event mirror still uses publisher, workspace, type, ID and revision. Stock IDs with warehouse separators remain outside that path namespace.
- On upgrade review the new checkpoint. Discard an obsolete pending batch through the existing manager controls, preview current sources and stage and complete a fresh review. Existing receipts remain readable. Older reviews without dependency fingerprints require revalidation.
- At load, compare the latest review against delivery, order, purchase links, invoice balances, production logs, approval receipt and checkpoint. A supplied Ledger job must also reproduce the current candidate token. Changed inputs are STALE. Missing inputs are INCOMPLETE. Workspace conflicts block review. Older versions are SUPERSEDED. With no current file, Prevention holds all amounts for REVIEW REQUIRED. Only VERIFIED rows enter the current comparison. Explicit historical replay is labeled and keeps original amounts. No background polling, approval mutation or automatic restatement.
- Refresh after source changes. A replaced export is invisible until reattached. A correction needs the existing reviewed allocation process. The production extract remains browser-local. The financial screen cannot establish external file freshness, audit certification or causality. For rollback preserve Board settings and archives, revert the change as a unit, and refresh checkpoints under the matching application version.

## Reproduction

From apps/Workflow run node --test and node scripts/layouts.mjs. With trusted siblings run network, purchasing, dock and crew smoke scripts against the apps directory, operations-smoke against Operations, and economics-smoke and receivables-smoke with the documented Python environment. In the central backup app run python -m unittest test_backup test_live test_central_state with isolated fixtures. Never restore over a live workspace.

Generate the offline lab with node scripts/year-lab.mjs BARTA-Year-Lab.html. Seed 73 produces 10,000 distinct orders, 33,694 generated revisions and 300 held orders. The slider selects final outcomes by due date, including later evidence. Only the Desk and Shipping reconciliation logic processes these simulated revisions. Cost, cash, disruption, facilities and supplier warnings are assumptions. The year is not an import, employee simulation or proof of an integrated 365-day deployment.

Run node scripts/readiness-bench.mjs for an isolated comparison. One Node 24 run, with identical results asserted, measured the material link operation below. The reference scans every source per order. The new code builds indexes once per load and preserves source ordering.

| Orders | Scan ms | Index ms |
|---:|---:|---:|
| 100 | 0.67 | 0.27 |
| 1,000 | 26.13 | 1.60 |
| 10,000 | 2362.27 | 22.15 |

The same run measured 100 loopback manager reads of the small demo checkpoint at concurrency four including JSON parsing. Median 8.82 ms, p95 13.71 ms, p99 24.90 ms. Offline Chromium initial load and first results were 236–247 ms across 320, 768 and 1440 pixels on this host. These are observations, not service guarantees.

## Release decision and next gates

Historical baseline before [bounded synchronization](bounded-sync.md). Hold production. The earlier integration capped review at 100 orders and 8,000 mirrored events. The synthetic benchmark does not lift either limit. Next implement bounded checkpoint pages and idempotent restart without weakening duplicate or stale checks. Demonstrate interrupted processing, simultaneous approvals and a verified restore of matching totals on 10,000 orders before reconsidering capacity. Then verify #92 handoffs, labor and inventory corrections, role-specific access, staged upgrades and a complete multi-app restore on isolated supported operating systems. Require per-app evidence before displaying a green release status.
