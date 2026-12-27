# The Business Suite

Workflow is one of the apps that run a small manufacturer or workshop together. Each app does one job, owns its own records and works without the others. Workflow is the one that turns everybody’s records into a to-do list.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/suite-dark.svg">
  <img src="art/suite-light.svg" width="100%" alt="Sales sends orders to Production Demand Desk. Demand Desk, Purchasing Manager, Shipping and Receiving, and Ledger add files to one shared folder. Workflow and Operations only read them. Maintenance, Compliance and Safety, and Continuing Education and Training send their own tasks to Workflow. Central Storage Backup installs, updates and backs up every app.">
</picture></p>

**On this page:** [The apps](#the-apps) · [Which ones do you need?](#which-ones-do-you-need) · [One order through all of them](#one-order-through-all-of-them) · [How the apps are connected](#how-the-apps-are-connected) · [Who decides what](#who-decides-what)

## The apps

| App | Its job | What Workflow gets from it | Its guide |
| --- | --- | --- | --- |
| **Sales** | Quotes and customer orders | The order number on each sale, through Demand Desk, and a list of confirmed orders that were not sent yet | [Sales guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales/docs) |
| **Production Demand Desk** | Plans production and works out which parts are needed | Sales, needed parts, what is left to build and counted returns | [Demand Desk guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk/docs) |
| **Purchasing Manager** | Requests, approvals, orders, receipts and stock | Requests, orders, approvals still needed, stock counts to approve, receipts and vendor names | [Purchasing guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager/docs) |
| **Shipping & Receiving** | What arrives at the dock and what leaves it | Arrivals, returns and shipments | [Shipping guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving/docs) |
| **Ledger**, in the Accounting folder | Bills, invoices and payments | Vendor bills for shared orders, payments, and customer names if you choose | [Ledger guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/README.md) |
| **Operations** | Compares the records and lists what disagrees | The same checks, which are built into Workflow | [Operations guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations/docs) |
| **Maintenance** | Machines, work orders, spare parts and downtime | A task for each work order or low part that somebody sends over | [Maintenance guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/README.md) |
| **Compliance & Safety** | Inspections, incidents, hazards and obligations | A task to review a record. Names, places and notes stay there | [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety#readme) |
| **Continuing Education & Training** | Courses, renewals and who has passed what | A task for each training that is due. It finishes by itself | [Training guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/README.md) |
| **Workflow** | Who has to do what next | | You are here |
| **Central Storage Backup** | Installs, updates and backs up all of them | Nothing. It protects Workflow’s data | [Backup guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/README.md) |

## Which ones do you need?

Workflow needs none of them, but it is most useful with a few.

| You use | Workflow can help with |
| --- | --- |
| Workflow alone | A shared to-do list with owners, due dates, notes and history |
| Demand Desk and Purchasing | Missing parts, requests to approve, orders to place and late deliveries |
| Those and Shipping | Arrivals to book in, sales to pack, shipments to send and returns |
| Those and Ledger | Bills that do not match, bills to approve and pay, and goods nobody has billed for |
| Sales as well | Delivery promises, forgotten bookings and searching by order number |
| Maintenance, Safety or Training | Repairs, spare parts, safety reviews and training that is due, in the same list |

Start with what you have. When another app starts sharing, its tasks appear by themselves.

## One order through all of them

| Step | Record | App | Task in Workflow while it waits |
| ---: | --- | --- | --- |
| 1 | `SO-` Customer order | Sales | Send order to Demand Desk |
| 2 | `DS-` Sale to fulfill | Demand Desk | Build finished goods, then Pack and ship sale |
| 3 | `MR-` Parts needed | Demand Desk | Request parts |
| 4 | `PR-` Purchase request | Purchasing | Review purchase request, then Create purchase order |
| 5 | `PO-` Purchase order | Purchasing | Submit draft order, Review purchase order, Issue approved order, Chase late delivery |
| 6 | `AV-` Arrival | Shipping | Match a dock arrival |
| 7 | `GR-` Receipt into stock | Purchasing | Check the receipt for an unlinked bill |
| 8 | `VI-` Vendor bill | Ledger | Review the vendor bill match, Verify the vendor bill balance |
| 9 | `PAY-` Payment | Ledger | None, unless the numbers disagree |
| 10 | `SH-` Shipment | Shipping | Send packed shipment, Verify customer billing |

[What creates a task](tasks.md) has the complete list. Maintenance, Safety and Training have no part in an order. They [send their own tasks](#tasks-from-other-apps).

## How the apps are connected

There are four kinds of connection, and each one works without the others.

### The shared folder

This is the one that matters most. Four apps publish their records into one folder on your computer, and Sales adds a list of orders that wait to be sent. Workflow and Operations read them.

```text
C:\SiteData
├── site.json            business name, site ID, currency and time zone
├── outbox
│   ├── desk             published by Demand Desk
│   ├── purchasing       published by Purchasing Manager
│   ├── shipping         published by Shipping & Receiving
│   └── ledger           published by Ledger
├── sales                orders waiting to be sent, listed by Sales
└── reconcile            reports saved by Operations
```

- Every app has its own setting for this folder. All of them must point at the same one. On Windows, **Start > Business Suite > Connect the apps** sets them all at once.
- Each app writes only to its own part. Workflow writes nothing here at all.
- The folder has to be on the computer’s own disk. The apps refuse one inside OneDrive, Dropbox or Google Drive.

| App | Setting | Port |
| --- | --- | ---: |
| Sales | `SALES_DATA_ROOT` | 4360 |
| Production Demand Desk | `DESK_DATA_ROOT` | 4387 |
| Purchasing Manager | `PURCHASING_DATA_ROOT` | 4320 |
| Shipping & Receiving | `SHIPPING_DATA_ROOT` | 4340 |
| Ledger | `LEDGER_DATA_ROOT` | 8766 |
| Operations | `OPERATIONS_DATA_ROOT` | 4350 |
| **Workflow** | `WORKFLOW_DATA_ROOT` | 4370 |

[Connect and share](setup.md) has the steps for Workflow. The [Sales companion guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md) covers all the apps in order.

### Tasks from other apps

Three apps do not use the shared folder. They sign in to Workflow with an account of their own and add a task when there is something to do.

| App | Task in Workflow | Who sees it first | How it ends | Port |
| --- | --- | --- | --- | ---: |
| Maintenance | `WO-0001 / Investigate coolant leak`, or `Review stock` for a part that runs low. Somebody selects **Send to Workflow** there | The duty of the app that has to act, such as **Buyer** for Purchasing | A person marks it done | 4388 |
| Compliance & Safety | `Review safety record CS-0001`, with its due date. Somebody selects **Send review to Workflow** there | **Site admin** | A person marks it done | 4410 |
| Continuing Education & Training | `Training #1 · Lift truck evaluation`, with its due date. It comes by itself, and again before each renewal | **Site admin**, or another duty you choose | By itself, when the learner passes | 4400 |

A task from Maintenance carries the details of the work order, such as the machine, the note and the cost so far. A training task names the learner only by number, and a safety task names nobody. [Let other apps send tasks](setup.md#let-other-apps-send-tasks) has the steps.

Maintenance can also ask Training whether the person on a work order is qualified, and warn if not. Workflow has no part in that. [Check training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/suite.md#check-training) in the Maintenance guide has the steps.

### Links between the apps

A link opens the other app in a new tab. It carries no data, and people sign in there with that app’s own account.

| From | To Workflow | From Workflow |
| --- | --- | --- |
| Sales | `SALES_WORKFLOW_URL` | `WORKFLOW_SALES_URL` |
| Production Demand Desk | None | `WORKFLOW_DESK_URL` |
| Purchasing Manager | `PURCHASING_WORKFLOW_URL` | `WORKFLOW_PURCHASING_URL` |
| Shipping & Receiving | None | `WORKFLOW_SHIPPING_URL` |
| Ledger | None | `WORKFLOW_LEDGER_URL` |
| Operations | None | `WORKFLOW_OPERATIONS_URL` |
| Maintenance | None | `WORKFLOW_MAINTENANCE_URL` |
| Compliance & Safety | None | `WORKFLOW_SAFETY_URL` |
| Continuing Education & Training | `TRAINING_WORKFLOW_URL` | `WORKFLOW_TRAINING_URL` |
| Payroll | None | `WORKFLOW_PAYROLL_URL` |
| Employee Portal | None | `WORKFLOW_PORTAL_URL` |
| B.A.R.T.A | None | `WORKFLOW_BARTA_URL` |

On the computer that runs everything, the links work without any settings. Once people use a private web address, only the links you set are shown. [Link the apps to each other](setup.md#link-the-apps-to-each-other) explains when to set them.

### The backup and the installer

Central Storage Backup puts every app on a Windows computer, keeps them up to date and copies their data every day. It expects every app it has protected before to stay in place, so follow the [uninstall guide](uninstall.md) if you ever remove one. [Backups and updates](backup-and-updates.md) has the details, and [this list](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/suite.md#where-each-app-keeps-its-records) shows where each app keeps its records.

## Who decides what

Workflow shows work. It does not do it.

| Question | Decided in |
| --- | --- |
| May we buy this? | Purchasing Manager |
| Is this bill right, and may we pay it? | Ledger |
| Has this left the building? | Shipping & Receiving |
| How many do we have to build? | Production Demand Desk |
| What did we promise the customer? | Sales |
| Is the machine fixed? | Maintenance |
| What happened, and is it settled? | Compliance & Safety |
| Is this person trained for the job? | Continuing Education & Training |
| Who is on it, and is it late? | **Workflow** |

A duty in Workflow gives no rights in another app, and an account in one app does not open another.

**Next:** [connect and share](setup.md).
