# The Business Suite

Sales is one of eight apps that work together. Each does one job and works by itself. Together they follow an order from the first quote to the invoice. The suite installer also adds Product Support, Maintenance, Compliance & Safety, Continuing Education & Training, Payroll and Employee Portal, which keep separate records.

<img src="images/suite-map.png" alt="Sales sends orders to Demand Desk, which feeds Purchasing and Shipping, which feed Accounting. Operations, Workflow and Central Storage Backup support them all" width="860">

## Who does what

| App | Its job | What it adds to Sales |
| --- | --- | --- |
| **Sales** | Quotes, orders and the view of each order | |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | Plans production and works out what materials are needed | Orders go to production with one button. You see the units fulfilled |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Requests, purchase orders, receipts and stock | You see part availability and the purchase orders behind an order |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | Dispatches, arrivals and returns at the dock | You see shipments, tracking numbers and returns |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Customers, bills, invoices and payments | You pick customers from a shared list. Shipped units are ready to review for invoicing |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Compares everyone's records and flags what does not match | You see how many findings are open |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | A shared task list built from those records | You can look up an order's tasks by its reference |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | Daily backups, draft recovery, and the Windows installer and updater | Your orders are backed up and Sales stays current |

You do not need all of them. Add an app when its job starts to matter to you.

| You want to | Add |
| --- | --- |
| Quote and book orders | Nothing. Sales is enough |
| Pick customers from your books | Accounting |
| Hand orders to production | Demand Desk |
| See shipments and returns on each order | Demand Desk and Shipping |
| See parts and purchase orders on each order | Demand Desk and Purchasing |
| Catch mismatches | Operations |
| Assign follow-up work | Workflow |

## How the apps are linked

There are three kinds of link, and each works without the others.

1. **Orders out.** Sales sends confirmed lines to Demand Desk on the same computer, using a private token.
2. **Records in.** The apps share one site folder. Demand Desk, Purchasing, Shipping and Accounting publish their records there. The rest read them.
3. **Launch links.** Optional shortcuts in Sales open the other apps. They carry no data.

```text
C:\SiteData
├── site.json          name, site ID, currency and time zone
├── outbox
│   ├── desk           published by Demand Desk
│   ├── purchasing     published by Purchasing Manager
│   ├── shipping       published by Shipping & Receiving
│   └── ledger         published by Accounting
├── sales              orders waiting to be sent, listed by Sales for Workflow
└── reconcile          summaries saved by Operations
```

Nobody edits another app's records. A person still reviews and posts every invoice. Sales does not post invoices, record payments, buy parts or book shipments.

## See the link working

<img src="images/connections.png" alt="Connections page in the demo with a card for each app" width="860">

**Connections** shows each app and whether its published files were read and verified. In the demo every card says **Sample**.

## Set it up

1. [Install the suite](install.md#install-the-whole-suite-on-windows). This puts the programs in place. It does not connect them.
2. [Prepare one shared site folder](companions.md#prepare-one-site).
3. [Turn on publishing in each app](companions.md#enable-the-feeds).
4. [Check one order from end to end](companions.md#check-one-order) on a test site before you use real ones.
5. [Share the apps with the team](companions.md#private-access).

## Take one app away

Leave its folder in place if the rest of the suite is staying. The shared backup stops with an error when an app disappears. For Sales, follow [Retire Sales and keep the suite](uninstall.md#retire-sales-and-keep-the-suite).
