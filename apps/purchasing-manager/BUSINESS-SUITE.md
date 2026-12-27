# Business Suite | ChatGPT and Codex context

This guide covers nine apps of the wider suite. They live in one repository, [bartytime4life/B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A), under `apps/`, with separate data owners. Use the exact folder names below. Check current source before recommending changes. Cite the app folder and file for each finding. Distinguish implemented connections from proposed ones.

## Follow an order

Sales hands a confirmed order to Production Demand Desk. Desk plans the build and identifies material needs. Purchasing manages requests and purchase orders. Shipping & Receiving records dock activity. Ledger handles financial records. Operations compares published records for discrepancies. Workflow turns shared information into assigned tasks. Each app can run independently.

For a short shipment, compare the ordered quantity, dock quantity, usable quantity and invoice quantity separately. Trace the original IDs through partial deliveries, returns and reversals. Check that refreshing Workflow preserves manual assignments. Start with Workflow/scripts/network-smoke.mjs and Sales/scripts/suite-smoke.mjs for an executable example.

Maintenance uses Workflow to review published records and send tasks. A low-stock task for a buyer does not itself create a purchase order. Central Storage protects application data and supports installation and recovery. Verify coverage in its current configuration before promising that a particular app is backed up.

## Where to work

Run commands from the listed folder unless a subfolder is specified. Use Node 24 and Python 3.11 or later. For Accounting, activate a Python environment with the dependencies in requirements.txt installed.

| App folder | Responsibility and starting points | Local check |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Quotes and orders. See docs/companions.md and lib/ | npm test |
| [production-demand-desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | Production planning, demand and returns. See contract.cjs and docs/connect-apps.md | npm test |
| [purchasing-manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Requests, approvals, stock and purchase orders. See CONTRIBUTING.md and docs/architecture.md | npm run verify |
| [bartytime4life-Shipping---Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | Dock arrivals, shipments and returns. See receiving.mjs, shipping.mjs and returns.mjs | npm test |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Ledger, bills, invoices and payments. See docs/connections.md and src/ | python -m unittest discover -s tests |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Reconciliation and discrepancy reports. See src/reader.mjs and src/report.mjs | npm test |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | Tasks, assignments and integration. See docs/suite.md and lib/integration.mjs | npm run check |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) | Equipment, work orders and spares. See docs/development.md and bridge.mjs | npm test |
| [Business-Central-storage-Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | Installation, backup and recovery. See backup.py, live.py and test_connected.py | python -m unittest |

## Working across apps

For a single app, run the relevant local check above. The integration tests find the other apps beside it in `apps/`. Use synthetic data and set CENTRAL_BACKUP_ON_START=0 in the test shell.

- **Order flow** · With Ledger dependencies available, run `npm run test:suite` in Workflow. This checks the order lifecycle and task assignment. Set SALES_SMOKE_PYTHON to the Python executable with Ledger dependencies if necessary.
- **Maintenance** · Set WORKFLOW_SOURCE to the absolute path of `apps/Workflow` before running the Maintenance tests to include task routing and retry checks.
- **Recovery** · Run Central Storage's tests separately. Passing the order flow alone does not verify recovery.

The integration tests need loopback connections. The order flow also creates temporary directory junctions on Windows. Report any tests that could not run.

## Using this guide in ChatGPT

With GitHub connected, ask ChatGPT to read [the suite guide in Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/BUSINESS-SUITE.md) and inspect the relevant app folders. For example, “Trace a partial delivery from the dock to the buyer, Ledger and Workflow. Show the files involved, flag gaps and propose tests before changing code.”

Keep this guide consistent across its copies when ownership or integration contracts change. If copies disagree, check the current implementation and flag the difference.
