# How Sales works

This page explains what happens behind the screens. You do not need it to use Sales. It helps when you are deciding whether to trust it, or looking into a problem.

## The short version

- One program on one computer serves the web pages and stores the orders.
- Orders live in a single SQLite database file.
- Sales sends confirmed orders to Demand Desk. Everything else it knows about production, purchasing, shipping and accounting comes from files those apps publish.
- Every app keeps ownership of its own records. Sales never opens another app's database.

## One order from start to finish

<img src="images/order-journey.png" alt="SO-1001 becomes DS-0001, MR-0001, PR-1001, SH-0001 and an invoice to review" width="860">

| Record | Made by | Means |
| --- | --- | --- |
| `SO-` | Sales | The customer order |
| `DS-` | Demand Desk | One line of the order in the production plan |
| `MR-` | Demand Desk | Material the plan is short of |
| `PR-` and `PO-` | Purchasing | A purchase request, then a purchase order |
| `AV-` | Shipping | An arrival at the dock, including a customer return |
| `GR-` | Purchasing | A receipt of purchased goods |
| `SH-` | Shipping | A shipment |
| `CUS-` | Accounting | A customer |

Sales finds related records by the order's **reference**, such as `SO-1001-3ec8666b`. The second half is unique, so an order from another database cannot be mistaken for yours.

## The life of an order

<img src="images/order-status.png" alt="Quote to confirmed to sending to sent, with revise, cancel and retry" width="860">

Each change is written together with a history entry, or not at all. Every order has a version number. If two people edit the same one, the second save is refused until that person refreshes.

Totals are calculated by the server in whole cents.

## Sending an order

<img src="images/safe-handoff.png" alt="Line 1 is accepted. The reply for line 2 is lost. Sales retries line 2 with the same ID and Demand Desk answers that it is already recorded" width="860">

1. Sales checks the whole order before it sends the first line.
2. It sends one line at a time to Demand Desk on the same computer and saves each answer.
3. If an answer is lost, the order becomes **Retry needed**. Demand Desk may have booked that line, so Sales will not let you edit it.
4. A retry uses the same line ID. Demand Desk recognizes it and does not add a second sale.
5. If Demand Desk clearly refuses the very first line because of its product name or date, nothing was booked. The order opens for revision.

A retry must go to the same site and desk as the first attempt.

## Reading the other apps

Demand Desk, Purchasing, Shipping and Accounting each write their records to a shared folder. Sales reads that folder when you open or refresh a page. It checks, for each app:

- the site ID matches
- every file listed is present, in sequence, with the right size and SHA-256 checksum
- each record has a valid format and an unbroken revision history

If one check fails, Sales sets aside **everything from that app** and says so under **Connections**. It does not quietly show older data. The other apps are unaffected.

It keeps only the fields it needs. Vendor bills, costs and account details in those files are ignored.

Operations is slightly different. It saves a dated summary, and Sales shows the number of findings from the latest one.

## What Sales shares

In a shared site, Sales keeps one small file for Workflow, `sales/waiting.json` in the site folder. It lists the confirmed orders that have not fully reached Demand Desk: the reference, the stage, the due date and how many lines were accepted. Customers, products, prices and notes stay in Sales. The file is replaced whenever an order changes, and an order leaves it once it is sent, reopened or cancelled.

If Sales can't write there, orders still work and **Connections** says so.

## Working out what is left to ship

> **Remaining** = ordered − fulfilled − shipped but not yet counted by Demand Desk − packed

Demand Desk's fulfilled number already allows for returns it has acknowledged, so Sales does not subtract them again.

| Demo order | Ordered | Shipped | Returned | Fulfilled | Remaining |
| --- | ---: | ---: | ---: | ---: | ---: |
| SO-1008 | 10 | 4 | 0 | 4 | **6** |
| SO-1004 | 12 | 2 | 1 | 1 | **11** |
| SO-1001 | 8 | 8 | 0 | 8 | **0** |

If quantities, customers, prices, dates or returns do not match, the remaining figure is withheld and the order says **Check records**.

## What runs where

<img src="images/private-access.png" alt="Office PCs and phones reach the team apps on the host through private HTTPS. The public internet is refused. Demand Desk and Operations stay on the host" width="860">

| Part | Detail |
| --- | --- |
| Server | Node.js 24 with its built-in web server and SQLite. No other packages |
| Address | `127.0.0.1:4360`. The demo uses `4361` |
| Database | `sales.sqlite` in `.sales`. One running copy holds it at a time |
| Pages | Plain HTML, CSS and JavaScript served by Sales itself. No outside fonts, scripts or trackers |
| Backups | [Central Storage Backup](backup.md) on Windows |

The code is small enough to read. [Development and tests](development.md) has a map.
