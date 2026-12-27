# How Sales evolved

The Git history shows a recurring design question. After an interruption, which record can the next person trust? Order history, published shipments, database backups and unfinished edits answer different parts of that question.

## From quote to dispatch

| Milestone | What changed for the team | Evidence |
| --- | --- | --- |
| Local order book | One host stores the orders. People use a browser with role-based access. Private HTTPS supports team access. | [Initial workspace](https://github.com/bartytime4life/B.A.R.T.A/commit/2efd828) |
| Partial deliveries | A rep can trace material needs to purchasing and compare a dispatch with Desk’s count of the same units. | [Materials](https://github.com/bartytime4life/B.A.R.T.A/commit/f3c70aa) · [Demo reconciliation](https://github.com/bartytime4life/B.A.R.T.A/commit/94dbd28) |
| Returns and follow-up | Physical returns and Desk decisions became distinct. Workflow can compare the exported booking list with published work. | [Return handling](https://github.com/bartytime4life/B.A.R.T.A/commit/6b9dca1) · [Booking reminders](https://github.com/bartytime4life/B.A.R.T.A/commit/0334264) |

## From a single workstation to a managed suite

- **Backups.** [Startup requests](https://github.com/bartytime4life/B.A.R.T.A/commit/5857e34) and [shared setup](https://github.com/bartytime4life/B.A.R.T.A/commit/ac25778) let Windows installations reuse Central Storage Backup. A running Sales server can provide a consistent SQLite copy. Check the archive result independently of the app launch.
- **Installation.** The Windows helpers added private [Python](https://github.com/bartytime4life/B.A.R.T.A/commit/aface1b) and [Node.js](https://github.com/bartytime4life/B.A.R.T.A/commit/8219a02) runtimes. Other apps can share these files. That is why [retiring one app](uninstall.md#retire-sales-and-keep-the-suite) differs from removing the whole suite.
- **Updates and drafts.** [Coordinated restarts](https://github.com/bartytime4life/B.A.R.T.A/commit/8223d40) and [open-form recovery](https://github.com/bartytime4life/B.A.R.T.A/commit/253ffa6) expanded into [local draft storage](https://github.com/bartytime4life/B.A.R.T.A/commit/7fae647) and [Central recovery](https://github.com/bartytime4life/B.A.R.T.A/commit/b5e82ff). A draft can help resume typing. Only a saved order establishes the booking history.
- **Optional Drive sync.** [Checksum checks](https://github.com/bartytime4life/B.A.R.T.A/commit/75e366b), [retries](https://github.com/bartytime4life/B.A.R.T.A/commit/0a7db34), [recovery notices](https://github.com/bartytime4life/B.A.R.T.A/commit/f6d14b1), [per-app status](https://github.com/bartytime4life/B.A.R.T.A/commit/b79a5ad) and [per-computer history](https://github.com/bartytime4life/B.A.R.T.A/commit/f10b1e1) help operators distinguish a sync problem from a database problem. Keep the live database on local disk.
- **Reproducible demonstrations.** [PR #1](https://github.com/bartytime4life/B.A.R.T.A/commit/97c12c3d7d5cf9da0f79b05e87036fe4fabb8856) expanded companion folder discovery for integration testing. [PR #2](https://github.com/bartytime4life/B.A.R.T.A/commit/7eec3d6f86d98abac469dcf449feeea821e7a099) added a reproducible screenshot gallery, illustrated guides and wiki publishing.

## Verify the claims

Use the [customer walkthrough](order-review.md) for the fictional bike orders. The [automated suite rehearsal](development.md) uses a **separate** three-kit order with its own numbering. Identical short IDs across those examples do not identify the same sale.

[Architecture](how-it-works.md) · [Pilot checklist](pilot.md) · [Full commit history](https://github.com/bartytime4life/B.A.R.T.A/commits/main/apps/Sales)
