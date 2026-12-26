> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Sales` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img src="docs/images/banner.png" alt="Sales. From quote to loading dock, on one screen. The order list is shown on a desktop with an order open on a phone. Demo screens with fictional records." width="100%"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/sales-checks.yml"><img alt="Sales checks" src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/sales-checks.yml/badge.svg?branch=main"></a>
  <img alt="Node.js 24 or newer" src="https://img.shields.io/badge/Node.js-24%2B-126855">
  <img alt="No runtime packages" src="https://img.shields.io/badge/runtime_packages-none-126855">
  <img alt="Windows and Linux" src="https://img.shields.io/badge/runs_on-Windows_%7C_Linux-126855">
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/user-guide.md">User guide</a></b> ·
  <b><a href="docs/suite.md">The Business Suite</a></b> ·
  <b><a href="docs/troubleshooting.md">Get help</a></b> ·
  <b><a href="docs/uninstall.md">Uninstall</a></b>
</p>

# Sales

**“We ordered ten bikes. When can we expect the other six?”** Open the order, match the four bikes that shipped to the four counted by production, then follow the outstanding wheel sets to the supplier order.

Sales helps small manufacturers and workshops write quotes, confirm orders and answer delivery questions. Use it on its own for the order book. Connect the Business Suite for production, purchasing and shipping records.

<p><b><a href="docs/order-review.html">Answer three customer calls</a></b> · <a href="docs/sales-brief.pdf">Printable brief (PDF)</a><br>
Use the sample order to explain what shipped and what still needs parts. Choose <b>Download raw file</b> on GitHub, then open the saved HTML in your browser. The sample works offline.</p>

[Explore three customer calls](docs/order-review.md) · [Plan a pilot](docs/pilot.md) · [Browse the guides](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales/docs)

It runs on one Windows or Linux computer that you control. Your team uses it from a browser. Your orders stay in one database file on that computer.

<p align="center"><img src="docs/images/walkthrough.gif" alt="A quote is created for Summit Trail Co., confirmed as an order, and an earlier order is followed to its shipment. Fictional demo records." width="860"></p>

## What you get

| | |
| --- | --- |
| **Quotes that become orders** | Pick a customer, add up to 50 products, print it or save it as a PDF, then confirm. Every step is kept in the order's history. |
| **One view of each order** | See what was dispatched, what came back and what is left to ship, with tracking numbers. |
| **The parts behind the promise** | See which material an order is waiting for, and whether it has been requested or ordered. |
| **A warning when records disagree** | If production and shipping tell different stories, the order is flagged for review and the remaining quantity is withheld. |
| **Safe sending** | Every order line has a permanent ID. If a connection drops halfway, a retry does not book the line twice. |
| **Access by role** | Managers run accounts, sales staff write orders, viewers can read and export. |

## See your order book at a glance

<p align="center"><img src="docs/images/insights.png" alt="Sales Insights shows booked value, a delivery calendar, customer rankings and the remaining units on each sent order." width="860"></p>

Switch the calendar from dollars to order counts, select a due day or expand a customer to open the orders behind the numbers. [Explore Insights](docs/user-guide.md#read-insights) or [search the in-app guides](docs/user-guide.md#get-help-inside-sales).

<p align="center"><img src="docs/images/order-book.png" alt="Demo order book. $33,600 is booked: $24,300 sent to Desk across three orders and $9,300 confirmed across two. $11,050 is in three open quotes. Riverbend Bikes is the largest customer at $10,190." width="860"></p>

And know what is still owed to each customer, including after a return:

<p align="center"><img src="docs/images/delivery-progress.png" alt="Demo delivery progress. Flint Hills Outfitters: 4 of 10 shipped, 6 left. Blue Stem Supply: 2 of 12 shipped and 1 returned, 11 left. Tallgrass Tours: 8 of 8 shipped, complete." width="860"></p>

<sub>Both charts are drawn from the fictional records in the demo. They illustrate the data. The app shows these figures as totals and order details.</sub>

## Try it in two minutes

You need no account, and nothing you do in the demo is saved.

1. [Download Sales](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract the ZIP.
2. On Windows, double-click **Demo.cmd**. If the PC has no suitable Node.js, this downloads a private copy first. On Linux, run `node server.mjs --demo` with Node.js 24 or newer.
3. Open [the sample workspace](http://127.0.0.1:4361/) if it does not open by itself.
4. Choose **Start guided tour** or [open the tour directly](http://127.0.0.1:4361/#tour). A customer ordered ten bikes and received four. Can you promise the other six by the due date?
5. Follow **SO-1008** from quote to shipment, compare a damaged return on **SO-1004**, and decide what to tell the buyer.
6. Choose **Explore Insights** or [start the dashboard tour](http://127.0.0.1:4361/#insights-tour). Find the two orders awaiting production handoff, compare delivery days and open the shipment behind a return.

<p align="center"><a href="docs/tour.md"><img src="docs/images/guided-tour.png" width="860" alt="The interactive Sales tour opens with a customer asking about ten Trail 29 bikes."></a></p>

The [product tour](docs/tour.md) walks through each screen with pictures.

## Install it for real

| You want | Do this |
| --- | --- |
| **The whole suite on Windows** | Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), then right-click it and choose **Run with PowerShell**. It installs all the suite apps, daily backups and automatic updates. |
| **Only Sales on Windows** | Extract the [Sales ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) to a permanent folder and double-click **Launch.cmd**. |
| **Sales on Linux** | Extract or clone it and run `node server.mjs`. |

Then open [Sales on this computer](http://127.0.0.1:4360/) and create the first manager account. The [installation guide](docs/install.md) covers requirements, what gets put on the PC, team access, updates and moving to a new computer.

## Follow an order through the Business Suite

<p align="center"><img src="docs/images/suite-map.png" alt="Sales sends orders to Production Demand Desk. Demand Desk passes material needs to Purchasing Manager and sales to Shipping and Receiving. Both feed Accounting. Operations, Workflow and Central Storage Backup support all of them." width="860"></p>

Sales handles quotes, orders, printing and CSV exports by itself. Connect the other apps when you want production, purchasing, shipping and accounting to follow the same order. [See how the suite fits together](docs/suite.md) or go straight to [connecting the apps](docs/companions.md).

## Your data stays yours

- Orders live in `.sales` in the host user's home folder by default. An earlier install keeps its folder, whose name ends in `-sales`. If you set `SALES_HOME`, keep that folder separate from the program. [Check backup dependencies before removal](docs/uninstall.md).
- Sales listens only on its own computer until you set up private HTTPS for your team.
- On Windows, setup adds a daily backup of the database. Each archive is checked before it counts as done.
- There is no telemetry in the app. It sends orders only to Demand Desk on the same computer, when you press **Send to Desk**. Cloud copies of backups and drafts are off until you connect them.

More in [security and privacy](docs/security.md) and [backup and restore](docs/backup.md).

## All the guides

| Guide | Read it when |
| --- | --- |
| [Desk quick reference](docs/quick-help.md) | You need the next step while a customer is on the phone |
| [Pilot checklist](docs/pilot.md) | You want to verify the workflow with your own team |
| [Project history](docs/history.md) | You want to trace delivery, backup and draft behavior to the code changes |
| [Product tour](docs/tour.md) | You are deciding whether Sales fits |
| [Installation](docs/install.md) | You are setting it up, updating it or moving it |
| [User guide](docs/user-guide.md) | You write quotes and orders |
| [How it works](docs/how-it-works.md) | You want to know what happens behind each button |
| [The Business Suite](docs/suite.md) | You want to see what the other apps add |
| [Connect the apps](docs/companions.md) | You are linking the apps or sharing them with the team |
| [Settings](docs/configuration.md) | You need the name of a setting |
| [Backup and restore](docs/backup.md) | You want to protect or recover your orders |
| [Ask AI](docs/assistant.md) | You want a local model to draft an update or sum up open orders |
| [Security and privacy](docs/security.md) | You are reviewing it for your business |
| [Troubleshooting](docs/troubleshooting.md) | Something is not working |
| [Uninstall](docs/uninstall.md) | You are removing it |
| [Development and tests](docs/development.md) | You are changing the code |

## Good to know before you choose it

- Prices are in US dollars, before tax and freight. Invoices and payments are handled in Accounting.
- One copy of Sales runs per site, on one computer. It is not a hosted cloud service.
- The Windows suite installer is not code-signed, so Windows may ask you to confirm it.

Built by [Barta AI Solutions](https://bartaaisolutions.com). Get in touch there about setup or a version for your business.
