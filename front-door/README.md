# B.A.R.T.A front door

Business Automation, Reporting & Transformation Architecture

**One front door to the Business Suite.** Start, open and stop every app from a single page, and see at a glance what is running.

![B.A.R.T.A's home page with all thirteen sample apps running](docs/home.png)

*Sample data.*

## Open it

On a PC with a Business Suite released from this repository, choose **Start > Business Suite > B.A.R.T.A**. You can also start it from this folder:

| | Windows | Any system with Node.js 24 |
| --- | --- | --- |
| **Sample data** | `Demo.cmd` | `node server.mjs --demo --open` |
| **Your own records** | `Launch.cmd` | `node server.mjs --open` |

Then choose **Start all**, or start only the apps you need. The page is at `http://127.0.0.1:4300`, or `4301` with sample data. The two can run side by side.

**Sample data** runs the copies in [`apps/`](../apps). It never touches your records. B.A.R.T.A hides your settings from the sample apps, and what you enter is gone when they stop.

**Your own records** runs the apps installed by [Business Suite setup](https://github.com/bartytime4life/B.A.R.T.A/releases/latest), or separate app folders beside this repository. It never uses `apps/`, because some apps keep records in their program folder and that copy gets rebuilt.

With sample data, Accounting needs Python set up once: run `Demo.cmd` in `apps/Accounting` and close it again, or see `BARTA_PYTHON` below.

## The apps

| Follow an order | See the whole business | Look after people and plant |
| --- | --- | --- |
| [Sales](../apps/Sales/README.md) | [Workflow](../apps/Workflow/README.md) | [Maintenance](../apps/Maintenance/README.md) |
| [Production Demand Desk](../apps/production-demand-desk/README.md) | [Operations](../apps/Operations/README.md) | [Compliance & Safety](../apps/compliance-safety/README.md) |
| [Purchasing Manager](../apps/purchasing-manager/README.md) | | [Training](../apps/Continuing-Education-Training/README.md) |
| [Shipping & Receiving](../apps/bartytime4life-Shipping---Receiving/README.md) | | [Payroll](../apps/Payroll/README.md) |
| [Accounting](../apps/Accounting/README.md) | | [Employee Portal](../apps/Employee-portal/README.md) |
| [Product Support](../apps/product-line-customer-support-/README.md) | | |

Each app keeps its own records and still works alone. IT Helpdesk and Marketing & Advertising keep their own local records in regular mode. Back up both as described below.

## Get around

Every app has the same button beside its name, nine dots called **All apps**. It lists the whole suite, shows which apps are closed and leads back to B.A.R.T.A. A closed app's line opens this page at that app, ready to start. The button is left out when people reach an app through its shared HTTPS address, because the other apps' addresses only work on this computer.

**Late or waiting** appears at the top while Operations is running. It counts what Operations finds in the records your apps share: customer orders and purchase orders past their dates, deliveries without a receipt, and records that don't agree. Each count opens the details there. Counts kept behind an app's sign-in, such as Workflow tasks, are not shown, because this page has none.

## Good to know

- **Keep the B.A.R.T.A window open.** Closing it closes the apps you started from it. On Windows, stopping an app ends it at once, so save your work first.
- **Apps opened another way are left alone.** B.A.R.T.A shows them as running, but you close them where you opened them.
- **Some apps need something first.** With your own records:
  - Maintenance asks for a user name and password at startup. Open it with its own `Launch.cmd`, or set `CMMS_USERS`.
  - Operations needs the [shared folder](../apps/Business-Central-storage-Backup/docs/suite.md#apps-that-share-a-folder). The foot of the page says whether your apps share one.
  - Accounting needs its `Launch.cmd` run once to set up Python.
  - Demand Desk is left to its own tray icon if you installed that.
- **Updates arrive with the suite's.** Close B.A.R.T.A and open it again to use the new version. Apps that you opened from it restart by themselves when their pages are idle.
- **It answers only on this computer.** There is no sign-in, so anyone using this computer while B.A.R.T.A is open can start and stop apps. Each app keeps its own sign-in.

## Settings

All are optional.

| Variable | What it does |
| --- | --- |
| `BARTA_APPS` | Folder that holds the apps. Separate several with `;` on Windows or `:` elsewhere. Replaces the places above. |
| `BARTA_PORT` | Port for the B.A.R.T.A page. |
| `BARTA_PYTHON` | Python to run Accounting with, in place of its own `.venv`. |

B.A.R.T.A used to be called Mainspring. Settings that start with `MAINSPRING_` still work.

## Development

There are no packages to install.

```
npm test             # the front door by itself
npm run test:suite   # starts and stops every app in apps/, with sample data
```

Each app is described once, in [lib/catalog.mjs](lib/catalog.mjs): folder names, start command, port and page title. Update it when an app changes any of those, and add new apps there. The **All apps** button is the same three files in every app: `suite-menu.json` (names, addresses), `suite-menu.js` (the button) and `suite-menu.cjs` (the server's part, or `suite_menu.py` in Accounting). Change every copy together. The tests here compare them with each other and with the catalog.

## IT Helpdesk

Select **IT Helpdesk** in the launcher. Log internal hardware, software, account, network and security issues here. Use Product Support for customer cases and Maintenance for plant repairs.

- Record the issue, requester or team, priority and next follow-up date. Assign an owner before starting or waiting. Each update needs a progress note.
- **Follow-ups due** includes today and earlier dates on this computer, including resolved tickets awaiting confirmation. Refresh to see changes from other tabs. Reminders are on screen only.
- **Cybersecurity** lists open security tickets, with High as the minimum priority. Contact the security lead separately using your established channel. Record only a reference and a brief summary. Confirm the review at resolution and closure.
- Close a resolved ticket after the requester confirms the fix. Reopen it with a new note and date if the issue returns.

In sample mode, tickets last until the launcher stops. In regular mode the local SQLite file is ~/.barta/helpdesk/tickets.sqlite under the operator’s home directory. Stop the launcher before copying the folder for backup. The desk has no automatic backup, separate user accounts, identity verification or private incident vault. Anyone with access to the local launcher can view and edit tickets. Keep credentials, personal records and detailed incident evidence out. Review checkboxes record operator statements. The desk does not send notifications or perform remediation.

## Marketing & Advertising

Use the launcher search to open Marketing & Advertising. Enter an audience, copy, owner, channel and launch date. Update actual spending and lead counts manually. The stage filter also filters totals. Cost per lead is combined spend divided by combined leads and stays blank (—) with zero leads. Overspending remains visible.

These two workspaces run inside the launcher and need no separate start. Normal mode saves campaign history in ~/.barta/marketing/campaigns.sqlite on this computer. Protect and back it up separately with the launcher closed. Sample mode uses memory. No automatic publishing, advertising purchases, customer imports or accounting entries are made.
