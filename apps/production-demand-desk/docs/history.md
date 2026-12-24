# Project history

The project began with a question about delivery. If several jobs support one customer request, which work actually satisfies it? That distinction still matters when a shipment, a return and a replacement all refer to the same sale.

## From a prototype to a working desk

| Change in the repository | What it means for an operator |
| --- | --- |
| [Original model](https://github.com/bartytime4life/production-demand-desk/commit/06765ba) → [integrated desk](https://github.com/bartytime4life/production-demand-desk/commit/7a861e8) | The profile preview illustrates different kinds of work. Open **Operations** to save actual plans, inventory and sales. The [original schema](../core/schema.sql) is a separate prototype. |
| [Current week](https://github.com/bartytime4life/production-demand-desk/commit/e35e484) and [sales corrections](https://github.com/bartytime4life/production-demand-desk/commit/cafd6c6) | Overdue work can be planned from today. Correct the recorded transaction instead of adding another sale to compensate. |
| [Automatic backups](https://github.com/bartytime4life/production-demand-desk/commit/1e975b4), [Windows setup](https://github.com/bartytime4life/production-demand-desk/commit/c3e87eb) and [tray controls](https://github.com/bartytime4life/production-demand-desk/commit/17506dc) | The desk can keep checking suppliers with the browser closed while the Windows user stays signed in. |
| [Shared root](https://github.com/bartytime4life/production-demand-desk/commit/4f16fda), [permanent IDs](https://github.com/bartytime4life/production-demand-desk/commit/d82194b) and [exports](https://github.com/bartytime4life/production-demand-desk/commit/497cf84) | The apps exchange versioned records. Stable IDs let a buyer follow a requirement back to demand even after a correction. |
| [Accounts and history](https://github.com/bartytime4life/production-demand-desk/commit/9c5534d) and [build checks](https://github.com/bartytime4life/production-demand-desk/commit/1614444) | A planner can see who changed stock and check the local parts balance before posting a build. |
| [Return accounting](https://github.com/bartytime4life/production-demand-desk/commit/a329508) and [duplicate protection](https://github.com/bartytime4life/production-demand-desk/commit/956176d) | Returned units belong to an original shipment line. Review replacements before cancelling a shipment. |
| [Purchasing data](https://github.com/bartytime4life/production-demand-desk/commit/49e81d0) and [Ledger budgets](https://github.com/bartytime4life/production-demand-desk/commit/9e370cf) | The planner can use the buyer’s available stock and finance team’s spending limit. A linked value must be corrected at its source. |
| [Existing data links](https://github.com/bartytime4life/production-demand-desk/commit/0f28199), [local drafts](https://github.com/bartytime4life/production-demand-desk/commit/4ce3f58) and [cross-computer history](https://github.com/bartytime4life/production-demand-desk/commit/16bfff7) | Program files and records can live apart. Recovered drafts still need review and saving. Keep verified database backups independently. |
| [Windows test shutdown](https://github.com/bartytime4life/production-demand-desk/commit/f61a7ed) and [guided setup and removal](https://github.com/bartytime4life/production-demand-desk/pull/32) | Tests allow time for clean shutdown. Operators get searchable offline help and a Windows uninstaller that retains records. |

## What has been exercised

- [Windows and browser CI](https://github.com/bartytime4life/production-demand-desk/actions/workflows/ci.yml) runs application tests, monitor checks, setup on a disposable runner and a Chrome workflow. Check the commit on the run before relying on its result.
- The [live supplier check](../feeds.test.cjs) exercised ten profiles and one unchanged control. OneDrive retrieved online-only files. Two remote Google Drive folder changes moved planned work to week 2 and back to week 1 at 10 a.m. These were synthetic shipments on one Windows setup. Independent supplier access and a complete multi-app deployment need separate acceptance checks.
- The [pilot](pilot.md) compares two deterministic plans. Repeat it with the [development instructions](development.md) when changing scheduling rules. A sample plan cannot predict a particular customer's savings.

Browse the [commit history](https://github.com/bartytime4life/production-demand-desk/commits/main/) or [merged changes](https://github.com/bartytime4life/production-demand-desk/pulls?q=is%3Apr+is%3Amerged) for the full record.
