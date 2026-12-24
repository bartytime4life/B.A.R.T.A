![Purchasing Manager — Know what’s approved, what’s on order and what actually arrived.](docs/media/cover.svg)

**[Take the tour](docs/guide/Tour.md)**　 ·　 [Install](docs/guide/Install.md)　 ·　 [Connect the suite](docs/guide/Suite.md)　 ·　 [Help center](https://github.com/bartytime4life/purchasing-manager/wiki)　 ·　 [Full reference](REFERENCE.md)

# Purchasing Manager

A truck delivers 24 of the 40 brackets you ordered. Production needs to know what it can build. The buyer needs to chase the other 16. Finance needs to know why the bill covers all 40.

Purchasing Manager gives those teams a common order number. Follow it from an approved request through a supplier quote, a partial receipt and the bill status shared by Ledger. Run the workspace on your own computer or serve a small team from one host.

[![Purchasing overview with sample spend, open orders, pending approvals and overdue deliveries](docs/media/overview.png)](docs/guide/Tour.md)

*Demo workspace. The overview shows sample records. Select an exception in the app to investigate the underlying work.*

## What each team can decide

| Question | Where to look | Next action |
| --- | --- | --- |
| Do we need another order? | Demand Desk and Inventory | Check usable stock and incoming supply before requesting material. |
| Can we commit the spend? | Sourcing, Budgets and Approvals | Compare bids, check the funding and record a decision. |
| Can production use this shipment? | Receiving and Quality | Record the physical quantity and release inspected units. |
| Which supplier needs attention? | Control tower and Scorecards | Assign the exception and document the response. |
| Why is the bill waiting? | Invoices | Compare what arrived with the bill. Make accounting changes in Ledger. |

**[Follow one order](docs/guide/Orders.md)** · [See the executive dashboard](executive-dashboard-demo.png) · [Explore the supplier map](supplier-network-demo.png)

## Try it without connecting a business database

[Download the offline walkthrough](docs/Tour.html) using GitHub’s **Download raw file** button. Open it in a browser to explore the chart and change a delivery quantity. No account or server is required for the walkthrough.

**To see the app at work,** [download it](https://github.com/bartytime4life/purchasing-manager/archive/refs/heads/main.zip), extract the ZIP and open **Demo.cmd** (`npm run demo` on a Mac or on Linux, with Node.js 24). A sample company with a year of invented purchasing opens at [127.0.0.1:4321](http://127.0.0.1:4321/). Choose one of its nine people and look from their desk. It runs beside the real app, never reads its records and starts afresh every time.

To try your own entries instead, use a fresh checkout with Node.js 24 and Git. These PowerShell settings apply to the current terminal and keep the demonstration in memory.

```powershell
git clone https://github.com/bartytime4life/purchasing-manager.git
cd purchasing-manager
$env:CENTRAL_BACKUP_ON_START = "0"
$env:PURCHASING_DB = ":memory:"
$env:PORT = "4396"
node server.mjs
```

Open [the local demo](http://127.0.0.1:4396/), create a temporary Admin and choose **Demo workspace**. Use invented records. Stop with Ctrl+C and close that terminal. The in-memory database disappears when the process ends. Use a separate browser profile for the demo.

**For real work**, follow [Windows and Node setup](docs/guide/Install.md). Windows setup can install or reuse Central Storage Backup. The app requires a persistent disk for a lasting workspace.

## From demand to a buying decision

![Synthetic weekly demand from May to December 2026. FRAME totals 1,632 units and DECK totals 847.](docs/media/demand.svg)

In the [sample file](demo-weekly-demand.csv), FRAME demand rises from 148 units in the first four weeks to 260 in the last four. Does the next build fit the work center schedule? [Check capacity](production-capacity-demo.png), then compare component needs with incoming orders before buying more.

## Where Purchasing fits

The bundled Demand Desk shares the Purchasing server. Separate suite apps exchange selected records through a local data folder. Each app owns its database. **New live bills and payments belong in Ledger.** The local accounting and treasury examples use demo data.

[Sales](https://github.com/bartytime4life/Sales) · [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) · [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) · [Ledger](https://github.com/bartytime4life/Accounting) · [Operations](https://github.com/bartytime4life/Operations) · [Workflow](https://github.com/bartytime4life/Workflow) · [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup)

### Shared files

If you see a publication warning after restoring a backup, preserve the current outbox. [Review the recovery procedure](docs/guide/Recovery.md#move-to-a-suite-folder-or-recover-live-service) and [how shared files are rebuilt](REFERENCE.md#shared-files) before restarting exchange.

## Run and maintain the workspace

| Getting started | Daily work | Administration |
| --- | --- | --- |
| [Client walkthrough](docs/guide/Tour.md) | [Requests and approvals](docs/guide/Orders.md) | [Back up, restore and update](docs/guide/Recovery.md) |
| [Install and invite users](docs/guide/Install.md) | [Receiving and returns](docs/guide/Receiving.md) | [Uninstall and reinstall](docs/guide/Uninstall.md) |
| [Suite connection checklist](docs/guide/Suite.md) | [Planning and supplier risk](docs/guide/Planning.md) | [Troubleshooting](docs/guide/Help.md) |

[All guides](docs/guide/Home.md) · [Project history](docs/guide/History.md) · [Engineering reference](CONTRIBUTING.md) · [Data exchange specification](docs/alignment/README.md)

---

**Planning a pilot?** Bring one example order, one receiving exception and the names of the teams involved. [Talk to Barta AI Solutions LLC](https://bartaaisolutions.com/#contact) about fitting the workflow to your site. Use fictional data for an initial conversation.
