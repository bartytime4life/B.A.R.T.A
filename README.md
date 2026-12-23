<p align="center"><img src="docs/img/hero.png" alt="Production Demand Desk. Know what to build and buy next." width="100%"></p>

# Production Demand Desk

[![Tests](https://github.com/bartytime4life/production-demand-desk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bartytime4life/production-demand-desk/actions/workflows/ci.yml)

**Know what to build, what to buy and what will be late, before it happens.** Production Demand Desk is a weekly planner for small manufacturers. Enter a sale and the whole plan moves with it: parts, orders, shifts and dates.

[Take the tour](docs/tour.md) · [Install it](docs/install.md) · [Read the guides](docs/README.md) · [Connect your apps](docs/connect-apps.md) · [Get help](docs/troubleshooting.md)

## What it does for you

| | |
| --- | --- |
| **Stops overloads early** | Sees a week that is too full and moves work to one that has room. |
| **Tells you when to order** | Gives the last week to place each order and still have the part in time. |
| **Explains every delay** | Names the part, shift or approval that is holding a job up. |
| **Follows your deliveries** | A late shipment changes the plan, so you find out before the line stops. |
| **Shows what you can build now** | Checks parts at each location before you record a build. |
| **Keeps the records with you** | Runs on your Windows PC, with one database file and hourly backups. |

## See it work

A fictional shop, Smoky Hill Cycles, builds three bikes from shared parts. It has more work than people in its busy weeks. The desk moved five batches earlier. Three overloaded weeks became none, with no late jobs.

![Assembly minutes before and after scheduling, for a sample shop](docs/img/chart-leveling.svg)

The same plan becomes a buying list, dated by week.

![Proposed purchases by week, for a sample shop](docs/img/chart-spend.svg)

| | |
| --- | --- |
| **One page for the plan**<br>![Overview](docs/img/overview.png) | **Shifts, breaks and overtime**<br>![Shift calendar](docs/img/calendar.png) |
| **Orders that swing more than sales**<br>![Bullwhip](docs/img/bullwhip.png) | **Budget and margin**<br>![Financials](docs/img/financials.png) |

All figures are sample data, planned by the desk's own code. [See the full tour](docs/tour.md).

## How it works

![Demand becomes parts, supply, time and actions](docs/img/how-it-works.svg)

Forecasts and sales are broken down into parts. Stock and open orders are taken off. What is left is fitted into your lead times and shifts. [Read the details](docs/how-it-works.md).

## Get started

You need Windows. Setup finds or downloads everything else.

1. [Download the desk](https://github.com/bartytime4life/production-demand-desk/archive/refs/heads/main.zip) and extract it to a folder you will keep.
2. Double-click `setup.cmd`.
3. Choose **Create bicycle example** to look around, or **Create desk** to plan [your first product](docs/user-guide.md#set-up-your-first-product).

![Install, update and uninstall](docs/img/lifecycle.svg)

Run `setup.cmd` again to update. Run `uninstall.cmd` to remove it. Your records stay either way. Read [Install and update](docs/install.md) and [Uninstall](docs/uninstall.md) before you move or delete anything.

On a Mac or Linux, run `node server.cjs` with Node.js 24. The installer and tray icon are for Windows.

## Part of a suite

The desk works alone. It also shares records with six other apps, so an order entered once can be planned, bought, built, shipped and invoiced.

![How the apps share records](docs/img/suite.svg)

[Download Business Suite](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) to install every app together. Then [connect them](docs/connect-apps.md). If you already use the desk on this PC, [read this first](docs/install.md#business-suite).

<a id="orders-from-sales"></a>
**Coming from Sales?** Read [Orders from Sales](docs/connect-apps.md#orders-from-sales).

## Guides

| Start | Use | Look after |
| --- | --- | --- |
| [Product tour](docs/tour.md) | [User guide](docs/user-guide.md) | [Administration](docs/administration.md) |
| [How it works](docs/how-it-works.md) | [Scheduling](docs/scheduling.md) | [Troubleshooting](docs/troubleshooting.md) |
| [Install and update](docs/install.md) | [Suppliers and deliveries](docs/deliveries.md) | [Uninstall](docs/uninstall.md) |
| [Glossary](docs/glossary.md) | [Connect your apps](docs/connect-apps.md) | [Development](docs/development.md) |

Inside the desk, choose **Help** on any page.

## Good to know

- It runs on one PC and only answers that PC. It is not a website or a cloud service.
- Until you [turn on sign-in](docs/administration.md#sign-in-and-the-change-record), anyone who can use the PC can change the desk.
- It does not send orders to suppliers, take payments or do your accounts.
- The Business Suite installer is not code-signed, so Windows may ask you to confirm it. A complete install of every app has not been tested automatically.
