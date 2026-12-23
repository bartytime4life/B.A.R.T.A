# How the project evolved

This guide follows the work through [revision 2cc795a](https://github.com/bartytime4life/purchasing-manager/commit/2cc795a). The history contains parallel lines of development. Read the later workspace rules before following an older demonstration.

| Milestone | What changed | What an operator should know |
| --- | --- | --- |
| [First shared workspace](https://github.com/bartytime4life/purchasing-manager/commit/85fdd05) and [approval limits](https://github.com/bartytime4life/purchasing-manager/commit/91cc68c) | Team accounts, review and Demand Desk synchronization | Set a spending policy and create individual accounts. |
| [Warehouse balances](https://github.com/bartytime4life/purchasing-manager/commit/74d9a66), [tracking](https://github.com/bartytime4life/purchasing-manager/commit/9eb2ce0) and [counts](https://github.com/bartytime4life/purchasing-manager/commit/5420ef0) | Bins, eligible supply, lots, serials and variance approval | Check location and trace records before treating goods as usable. |
| [Daily backups](https://github.com/bartytime4life/purchasing-manager/pull/7) and [shared data root](https://github.com/bartytime4life/purchasing-manager/pull/11) | Checked daily copies and a common site layout | Document the active database before moving an older installation. |
| [Publication](https://github.com/bartytime4life/purchasing-manager/pull/12), [material needs](https://github.com/bartytime4life/purchasing-manager/pull/13), [arrivals](https://github.com/bartytime4life/purchasing-manager/pull/14) and [bills](https://github.com/bartytime4life/purchasing-manager/pull/15) | Separate apps exchange revisioned records | Each system remains responsible for its own changes. |
| [List imports](https://github.com/bartytime4life/purchasing-manager/pull/18), [arrival review](https://github.com/bartytime4life/purchasing-manager/pull/20) and [returns](https://github.com/bartytime4life/purchasing-manager/pull/21) | Spreadsheet intake and safeguards against duplicate movements | Link deliveries already received. Deduct only goods previously stocked. |
| [Central setup](https://github.com/bartytime4life/purchasing-manager/commit/79fd7ac) and [draft history](https://github.com/bartytime4life/purchasing-manager/commit/f2d0fcb) | Shared Windows backup setup and recovery of unfinished work | Check both database snapshots and Central archives. Draft history is separate. |
| [Purchasing and production expansion](https://github.com/bartytime4life/purchasing-manager/pull/23) | Integrated 19 dependent feature commits covering sourcing, valuation, quality, supplier risk, finance demonstrations and production planning | Validate these workflows against the current site and roles. |
| [Test window](https://github.com/bartytime4life/purchasing-manager/pull/24) | Extended the combined GitHub Actions job from 10 to 20 minutes | The job retains its verification and browser tests. |
| [Ledger ownership](https://github.com/bartytime4life/purchasing-manager/pull/26) | New bookkeeping, journal delivery and treasury actions move out of live Purchasing | Enter new bills and payments in Ledger. Existing history remains visible. Exchange rates still support foreign-currency orders. |
| [Solo reviews](https://github.com/bartytime4life/purchasing-manager/pull/25) | A solo Admin can complete reviews throughout the workspace | Switch back to independent review when the team grows. |

## What connects the pieces

The browser presents role-specific actions. [The API](../../api.mjs) checks sessions and workspace revisions, [workflow rules](../../workflow.mjs) decide which transitions are allowed and [inventory](../../inventory.mjs) tracks physical balances. [The outbox](../../outbox.mjs) publishes shared records. [Snapshots](../../snapshot.mjs) provide recoverable copies. These boundaries explain why a local save may succeed while sharing needs attention.

[All commits](https://github.com/bartytime4life/purchasing-manager/commits/main/) · [Automated checks](https://github.com/bartytime4life/purchasing-manager/actions) · [Contributing](../../CONTRIBUTING.md)
