# Executive workspace audit and adoption checklist

**Scope.** Source review of the [Phase 7D merge](https://github.com/bartytime4life/B.A.R.T.A/tree/9d8b769d40fc2b9129d2767839e6d091e156c1ec). No production data, customer environment, installed version or restore was inspected. This review records the baseline before the executive workspace changes.

## Why the counts differ

The [launcher catalog](../../../../front-door/lib/catalog.mjs) supervises **13 applications**. The [launcher page](../../../../front-door/public/index.html) and [server](../../../../front-door/server.mjs) include two built-in workspaces, IT Helpdesk and Marketing & Advertising. That gives **15 business destinations**. The [suite manifest](../../../../suite.json) instead lists 14 packages, including Business Central Storage Backup as infrastructure. The [navigation menu](../../suite-menu.json) includes the launcher itself and the 13 applications. The launcher, backups, Ask BARTA and planning tools should not inflate the count of business destinations.

The [executive directory](../../public/capabilities.js) mirrors the 13 application IDs and labels in catalog order and adds the two local workspaces. It describes scope and ownership. It cannot determine whether an application is installed, a server is reachable, its records are fresh or an employee is authorized. Recheck the catalog and both workspace routes when changing this directory. The baseline [Workflow URL configuration](../../lib/config.mjs) calls Accounting `ledger`, omits Product Support from its link settings and does not supply direct Helpdesk or Marketing URLs. Do not synthesize private-network links from loopback defaults.

## Record boundaries

| Destination | Evidence the owner maintains | Executive interpretation |
| --- | --- | --- |
| Sales | Quotes and orders | Check export status, sales links and remaining dispatch quantities. A link alone cannot establish the entire backlog. |
| Production Demand Desk | Demand, schedules, requirements and bills of materials | Compare the scope of a twin against published demand before using a capacity figure. |
| Purchasing Manager | Vendors, stock, requisitions, purchase orders and receipts | Respect reserved stock, partial receipts and line revisions. Manager ETA notices in Workflow never change stock. |
| Shipping & Receiving | Arrivals and shipments | Separate physical arrival from Purchasing acceptance. Identify shipments by record ID. |
| Accounting | Customer, posting, payment, match and invoice records | Keep ledger evidence and scenario estimates separate. A subset of invoices cannot establish cash, profit or liquidity. |
| Product Support | Warranty and customer cases | Use the owner for customer case history. Do not infer case volume from Workflow tasks. |
| Workflow | Shared tasks, approvals, notices and planning views | Follow signed-in scope. A simulated recovery package carries no execution authority. |
| Operations | Cross-record findings | Check the report date and digest. Identify a recomputed result separately from a published one. |
| Maintenance | Assets, repairs and availability | Explicit outages and returns drive Pulse. Repair duration does not establish a return time. |
| Compliance & Safety | Inspections and obligations | Require owner confirmation. No planning policy can waive a mandatory restriction. |
| Training | Qualifications and renewals | Snapshot skill windows need independent reconciliation to current training evidence. |
| Payroll | Pay, hours and taxes | Exclude private pay records. Estimated relief shift quotes are hypothetical. |
| Employee Portal | Internal communications and requests | Keep employee submissions in the owner application. |
| IT Helpdesk | Internal tickets in the launcher | The baseline desk relies on local access. Never collect sensitive incident evidence into an executive search index. |
| Marketing & Advertising | Campaigns and manually entered costs and leads | Confirm spend against Accounting before making financial claims. |

The [shared ownership contract](../alignment/ownership.json) identifies four publishers. The [reader](../../src/reader.mjs) validates manifests, site identity, batch hashes and ordered revisions. [Workflow](../../server.mjs) separately assesses Operations and Sales, while normal refresh can synchronize tasks. Use a read-only projection for executive analysis. Avoid interpreting a successful file read as proof of current staffing, inventory or equipment condition.

[Pulse](../../lib/pulse.mjs) uses an optional same-host SQLite reader. [Supplier notices](../../lib/supply.mjs) require verified Purchasing evidence. [The twin](../../public/twin.js) checks the mode, site, date, time zone, dispatch limits and planning horizon. [Recovery search](../../public/optimizer.js) limits the expanded action catalog to its fictional exercise. Its independent [schedule validator](../../public/feasible.js) checks modeled resource use. No source here proves eligibility for actual overtime, a substitute part, additional carrier capacity or alternate purchasing.

## Adoption gates

These checks need evidence for each installation. Keep the pilot read-only until owners record their decisions.

- [ ] Exercise the [launcher](../../../../front-door/README.md) in sample mode. Confirm all required apps start, including the Accounting Python environment. Check missing-app messages and record installed versions.
- [ ] Verify the [discovery paths](../../../../front-door/lib/find.mjs), company root, account separation, explicit path overrides and backup locations. Keep real records out of rebuildable sample folders.
- [ ] Initialize the first local manager, test recovery access, then verify private HTTPS origins and allowed links using [Workflow settings](../settings.md). Check non-manager, expired session, switched-user and wrong-site behavior. Require separate authority for financial or employee details.
- [ ] Import only a synthetic pilot order first. Trace its demand, materials, purchase order, partial receipt, dispatch and reconciliation. Exercise a stale file, a disconnected share and a duplicate revision. Confirm unavailable values remain unknown.
- [ ] Check each facility calendar, time zone, equipment ID, qualified shift, material unit, route limit, reserved quantity and supplier revision with the responsible owner. Record the snapshot scope and system time before comparing alternatives.
- [ ] Require independent confirmation of incremental costs and spending authority. Keep scenario exports private. Test a canceled search and confirm no purchase, employee reassignment, notification or posting results.
- [ ] Verify the inventory of [Central archives](../../../Business-Central-storage-Backup/docs/backups.md), including the launcher databases after first use. Check secondary destination scope separately. Rehearse [restore](../../../Business-Central-storage-Backup/docs/recovery.md) on an isolated copy and reconcile notice sequences, site identity, revisions and open outages before reconnecting.
- [ ] Train an owner and a backup operator to explain one warning, trace it to source records, identify missing inputs, export a private review and distinguish simulated savings from booked outcomes.

**Readiness judgment.** The shared order flow supports an evidence-led pilot. A commercial deployment still requires customer-specific access testing, verified restore, operating calendars, confirmed integration coverage and user acceptance. Prioritize role-scoped owner adapters and freshness evidence before expanding coverage to personal or financial records.

## Phase 7E measurement

Node 24.24, local synthetic run. Starting with the in-memory demo snapshot, project the permitted records, construct the fixture and build the executive model for scenes 0–3 in rotation. After five warmups, 100 iterations measured approximately 0.95 ms median and 1.62 ms p95. This excludes file reads, requests, rendering and optimizer search. It establishes no capacity guarantee for a live site.

For the 38-unit exercise, hold delivers 32, 22, 8 and 4 units on time across the four successive scenarios. Redispatch delivers 8 in the combined case. The default recovery search finds 14 for $540 extra, or $710 estimated incremental contribution after cost at the assumed $125 per additional unit versus holding. The separate $162 approved balance is neither a budget nor a benefit.
