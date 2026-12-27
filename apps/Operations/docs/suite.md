# The Business Suite

Operations is one of eight apps that work together. Each does one job and keeps its own records. Operations is the one that compares them. They belong to [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A), which also has Product Support, Maintenance, Compliance & Safety, Continuing Education & Training, Payroll and the Employee Portal. Operations doesn't read those six.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/suite-map-dark.png">
  <img alt="Sales sends orders to Demand Desk. Demand Desk, Purchasing, Shipping and Receiving, and Ledger share records through one folder on the PC. Operations reads all four. Workflow turns each finding into a task. A saved daily summary goes back to Sales. Central Storage Backup installs, updates and backs up every app." src="assets/suite-map-light.png" width="860">
</picture></p>

## Who does what

| App | Its job | What Operations gets from it |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Quotes and customer orders | The order number, passed on by Demand Desk, so you can search for SO-1002 |
| [Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | The production plan, material needs and finished goods | Sales, forecasts, material requirements and the returns it has counted |
| [Purchasing](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Requests, purchase orders, receipts and purchased stock | Vendors, items, stock by bin, requests, purchase orders and receipts |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | The dock: arrivals, shipments and returns | Arrivals, shipments and both kinds of return |
| [Ledger](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Bills, invoices, payments and the books | Vendor bills for shared orders, whether they are paid, and each payment. Also [a summary of its books](checks.md#what-ledger-says-about-its-books) |
| **Operations** | Compares the four apps above | |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | A task list for the team | Nothing. It turns what Operations finds into tasks |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | The Windows installer, updates and daily backups | Nothing. It keeps the apps current and backed up |

## Start with the apps you have

A check runs when the apps it compares are connected. Add an app when its job starts to matter to you, and more checks switch on.

| Connected to Operations | Checks that run | What you can catch |
| --- | ---: | --- |
| Purchasing and Demand Desk | 7 | Material nobody has requested in time, and needs that changed after ordering |
| Purchasing and Ledger | 11 | Bills that do not match their orders, receipts nobody has billed, and books that do not add up |
| Purchasing and Shipping & Receiving | 11 | Deliveries never booked into stock, and counts that differ |
| Purchasing, Shipping & Receiving and Ledger | 18 | A purchase from order to payment, and shipments nobody invoiced |
| All four | 22 | All of the above, plus shipments and packed goods against what was sold |

The full list is in [the 23 checks](checks.md). The last one waits for data that no app shares yet.

## How the apps are linked

```mermaid
flowchart LR
  S0[Sales] -->|Confirmed order lines| D[Demand Desk]
  D -->|Sales and requirements| R[(One shared folder)]
  P[Purchasing] -->|Orders and receipts| R
  S[Shipping & Receiving] -->|Arrivals and shipments| R
  L[Ledger] -->|Bills and payments| R
  R --> Q{{Operations}}
  Q -->|Saved summary| W[Workflow]
  Q -->|Saved summary| S0
```

Everything after Sales travels as files in one folder on the PC:

```text
C:\SiteData
├── site.json          name, site ID, currency and time zone
├── outbox
│   ├── desk           shared by Demand Desk
│   ├── purchasing     shared by Purchasing
│   ├── shipping       shared by Shipping & Receiving
│   └── ledger         shared by Ledger
└── reconcile          summaries saved by Operations
```

Each app adds to its own folder and only reads the others. No app opens another app's database, so one app can be stopped or updated without breaking the rest. [Connect your site](connect.md) sets this up.

## Operations and Sales

Sales has no folder in `outbox`. It sends each confirmed order line to Demand Desk, and Desk shares the line with the Sales order number. Operations reads that number, so searching for `SO-1002` finds the sale, its shipments, the purchases behind it and anything raised on them.

In return, Sales shows how many items are open, from the latest [summary](reports.md#the-daily-summary) in `reconcile`. [Turn on the daily summary](connect.md#save-a-daily-summary) to keep that count current.

An order reference typed into Desk by hand, or sent by another till system, is not shown in Operations, because it could hold anything.

## Operations and Workflow

Operations finds problems. Workflow gives them to people. It reads the saved summary and lists each item as a task for the role that usually handles it. If the summary is missing or out of date, Workflow can run the same checks itself.

It carries its own copy of the Operations reader and rules. After a change under `src` or `docs/alignment`, that copy needs an update too. [Development](development.md#changing-the-rules) explains how.

## Operations and Central Storage Backup

On Windows, this app does the housekeeping for all the others:

- **It installs them.** One setup file puts all the suite apps on the PC.
- **It updates them.** A Windows task checks at sign-in and every 15 minutes, and backs everything up first.
- **It backs them up.** Once a day at 9 AM, and each time an app starts. [What is in the backup, and how to test it](backups.md)

It also expects every app it has ever protected to be there. If the Operations folder disappears, backups and updates stop for the whole suite, so follow [the removal guide](uninstall.md#retire-operations-and-keep-the-suite) rather than deleting the folder.

## Links between the apps

**All apps**, the button with nine dots beside the name, lists every app in B.A.R.T.A and shows which are closed. Every app has the same button. Select an open app to go there, or a closed one to start it from the B.A.R.T.A page. An item in the queue also has a button for the app where it is put right. If an app has another address, [set it](settings.md#addresses-of-the-other-apps).

The B.A.R.T.A page, at [127.0.0.1:4300](http://127.0.0.1:4300/), starts Operations and the other apps from one place.

Sales, Workflow and Purchasing have a shortcut that opens Operations at [127.0.0.1:4350](http://127.0.0.1:4350/). It works on the PC where Operations runs. If you use another port, set `SALES_OPERATIONS_URL`, `WORKFLOW_OPERATIONS_URL` or `PURCHASING_OPERATIONS_URL` for that app. A shortcut only opens a page. It carries no data.

> [!NOTE]
> Demand Desk has a screen of its own called **Operations desk**. It plans production and is a different thing from this app.

## Guides in the other apps

| Topic | Guide |
| --- | --- |
| Setting up all the apps together | [Connect the apps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md), in Sales |
| Turning on sharing in Demand Desk | [Connect your apps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/connect-apps.md), in Demand Desk |
| Installer, updates and backups | [Business Suite for Windows](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/suite/README.md), in Central Storage Backup |
| The shared file format | [Alignment contract](alignment/README.md) |

**Next:** [connect your site](connect.md) or [install the suite](install.md).
