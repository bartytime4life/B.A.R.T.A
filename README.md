# Workflow

[![Workflow checks](https://github.com/bartytime4life/Workflow/actions/workflows/checks.yml/badge.svg)](https://github.com/bartytime4life/Workflow/actions/workflows/checks.yml)

Assign work across Sales, Production Demand Desk, Purchasing, Shipping & Receiving, Accounting and Operations. Follow each order from the sales reference to the dock. Give each follow-up an owner, a date and a record of what happened.

**Node.js 24+** · **No runtime packages** · **Windows and Linux** · **Local or private HTTPS**

[Connect the apps](docs/setup.md) · [Private HTTPS](docs/setup.md#4-optional-private-https) · [Phone view](docs/screens/mobile-queue.png) · [Order trace](docs/screens/order-trace.png)

![Workflow work queue showing departmental tasks, owners, due dates and blocked work in a fictional workshop](docs/screens/desktop-queue.png)

## Try it

[Download Workflow](https://github.com/bartytime4life/Workflow/archive/refs/heads/main.zip) and extract it. Double-click **Demo.cmd** on Windows, or run the following command and open [the sample queue](http://127.0.0.1:4371/).

```sh
node server.mjs --demo
```

1. Open **Order flow** and choose **PUMP-KIT**. The order calls for 24 units. Twelve shipped, four are packed and eight remain to pack.
2. Select **VI-7001** to find why the bill needs review. Accounting sees 42 seals billed against 36 received.
3. Choose an owner, select **Blocked**, add a note and save. Return to **Work queue** and choose **Blocked**. Open the task again to see who recorded the decision.

The sample uses fictional records, ignores real settings and resets when stopped. Workflow never posts a payment, changes stock, records a shipment or submits an order.

## How work moves between departments

| When this happens | What to do in Workflow |
| --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) sends an order to [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | Search for the order in **Order flow**. Switch between its products and review late or partial deliveries. |
| The planner changes a material need | Give a planner or buyer the follow-up. Trace the requirement to [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) before ordering more. |
| Purchasing converts a request to an order | Track its draft and review status until issue. After issue, follow outstanding quantities. A published approval count alone cannot confirm that every required reviewer has signed off. |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) records an arrival, packing or departure | Check the receipt link or remaining quantity with the dock. Workflow uses Operations' calculation so a departure already counted by Desk only counts once. |
| [Accounting](https://github.com/bartytime4life/Accounting) reports a vendor bill discrepancy | Assign the three-way review. Compare the order, receipt and bill. Customer invoice status stays in Ledger. |
| [Operations](https://github.com/bartytime4life/Operations) reports a failed feed or incomplete coverage | Open **Connections**. Inspect the failing publisher and refresh. Unknown counts stay unknown. |

The list and board share the same tasks. Search by reference, filter by owner or department, or export the matching tasks as CSV. Owner names can be a login or a team label. Assigning work does not send notifications. Everyone with a Workflow account can read this site's queue and notes.

**Done** and **Blocked** require a note. A source task can reopen when its evidence changes. Previously edited tasks that disappear from the publication stay under **Inactive** with read-only history. Check the owning application before concluding the issue was resolved.

## Use an existing site

Follow the [site setup and backup guide](docs/setup.md). Install a trusted copy of [Operations](https://github.com/bartytime4life/Operations) next to Workflow. Run **Launch.cmd** or supply the existing shared folder containing site.json and outbox with the command below. Keep business data outside both repositories.

```sh
node server.mjs --root /srv/site-data --operations ../Operations
```

Open [Workflow](http://127.0.0.1:4370/) on the host and create the first admin. Use **My account** to add operators or viewers. Refresh after publishers update. Workflow uses Operations' reader and report engine. Sales references come from Desk, and an optional Sales CSV covers pending orders. Workflow stores assignments and history separately in the current user's .barta-workflow folder.

The app runs on the host by default. For a private LAN or VPN, use a same-host HTTPS proxy after local account setup. Each app has its own login. [See the proxy example](docs/Caddyfile.example).

## Verification

Run `npm run check` for the standalone tests. With trusted sibling checkouts, use `npm run test:operations` to exercise Operations and `npm run test:suite` to run the full synthetic order through all seven apps.

| Test | What it verifies |
| --- | --- |
| `npm run check` | Account access, site binding, revisions, conflict detection, source coverage and CSV parsing. Node 24 with no install. |
| `python scripts/browser-smoke.py` | Desktop and phone layouts, record tracing, edits, history, filters and CSV downloads. Requires Python Playwright with Chromium, or set `BROWSER_EXE` to Chrome. |
| `npm run test:operations -- ../Operations` | Two products on one Sales order, returns, bill linkage, unchanged source files and isolation of a damaged feed. |
| `npm run test:purchasing -- ..` | Purchasing publishes a draft, two separate approvals, an issued order and receipts of four then six units. The delivery task clears once all ten are received. |
| `npm run test:suite -- ..` | Sales books three kits, Purchasing requests five tubes, Shipping dispatches two kits, Operations calculates one left and Ledger previews two to invoice. Workflow retains the assignment and history after refresh. |

The suite test uses the parent of the six trusted checkouts, Python 3.11+ and Accounting's requirements. The [continuous integration workflow](.github/workflows/checks.yml) lists the tested repository names and pinned revisions. Use the runnable Shipping repository linked above. The test can also use a checkout named `Shipping---Receiving` when it includes the dock application. Tests work in temporary directories with fictional records. No business data belongs in this repository.
