# Workflow

See who has to do what next. Workflow reads the records the other business apps already share and turns them into one task list for the team: request these parts, approve this order, post this delivery, ship this sale. People take tasks and hand them over. Most tasks finish by themselves when the work shows up in the app that owns it.

**Node.js 24** · **No packages to install** · **One SQLite database per site** · **Windows and Linux**

[Download Workflow](https://github.com/bartytime4life/Workflow/archive/refs/heads/main.zip) · [Set up a site](docs/setup.md) · [What creates a task](#what-creates-a-task) · [Tests](#tests)

## Try the sample

1. Extract the ZIP and double-click **Demo.cmd** on Windows, or run `node server.mjs --demo`. Open [the sample workspace](http://127.0.0.1:4371/).
2. Under **My work**, open **Request parts**. MR-1004 needs 36 brake sets and nobody has requested them. Select **Take this task**, add a note, then hand it to someone else.
3. Open **Order progress** and select **DS-2002**. It shows how far the sale has got, each open task and every linked record from the wheel requirement to the shipments.
4. Open **All work**, then **Problems**. These come from Operations.

The sample is the same fictional bike shop that Operations uses. Changes reset when you stop it.

## Start a real workspace

Run **Launch.cmd** or `node server.mjs`, open [Workflow](http://127.0.0.1:4370/) and create the first manager account. It works on its own for tasks you type in. To connect the other apps and share it with the team, follow [the setup guide](docs/setup.md).

## How it fits with the other apps

| App | What Workflow reads | What stays there |
| --- | --- | --- |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | Sales, returns it has counted and the parts each sale needs | Plans, finished stock and returns |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | Requests, orders, receipts and vendor names | Every request, approval, order and receipt |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | Arrivals and shipments | Packing, dispatch and dock records |
| [Accounting · Ledger](https://github.com/bartytime4life/Accounting) | Vendor bills for shared orders, and customer names if sharing is on | Bills, invoices, credits and payments |
| [Operations](https://github.com/bartytime4life/Operations) | The latest saved check | The checks themselves |
| [Sales](https://github.com/bartytime4life/Sales) | Sales arrive through Demand Desk and keep their Sales reference. [An exported order list](docs/setup.md#orders-not-yet-sent-from-sales) adds orders not sent yet, if you want them | Quotes, orders and prices |

Workflow uses the [shared contract](docs/alignment/README.md), version 0.2.3, and the same verified file reader as Operations. It never opens another app's database, writes to its folder, or approves, orders, ships or pays for anything. Its own tasks, notes and accounts stay in its own database.

## What creates a task

| Task | Duty | Appears when | Finishes when |
| --- | --- | --- | --- |
| Send order to Demand Desk | Planner | An exported Sales order is confirmed but not sent | A newer export shows it was sent or cancelled |
| Request parts | Buyer | A material requirement is open and nobody has requested it | A request or order names it |
| Review purchase request | Purchase approver | A request is waiting | It is approved, rejected or withdrawn |
| Create purchase order | Buyer | A request is approved | It becomes an order |
| Submit draft order, Send approved order | Buyer | An order is a draft, or approved but not issued | It moves on |
| Approve purchase order | Purchase approver | An order has no approval yet | It has one |
| Chase late delivery | Buyer | An open order is past its due date and the goods are not at the dock | They arrive, or the due date changes |
| Post delivery to stock | Receiver | An arrival has no linked receipt | A receipt names it |
| Enter vendor bill | Payables clerk | A receipt has no linked bill | A bill names the order line |
| Resolve bill on hold | Payables clerk | Ledger holds a bill | Ledger releases it |
| Approve or pay vendor bill | Payment approver | A bill is ready | It is approved or paid |
| Pack and ship sale, Send packed shipment | Shipper | Units are left to pack, or a shipment is packed | Shipping marks them shipped |
| Review customer return | Planner | Demand Desk has not counted a return | It counts it |
| Invoice shipped goods, Decide credit for return | Payables clerk | Goods left or came back | **A person marks it done** |
| Problems | As Operations assigns | A saved Operations check finds one | A later check no longer finds it |

- **Two tasks need a person to confirm them.** Ledger does not share customer invoices or credits, so Workflow cannot see them. It lists them only for goods that moved from 30 days before you first connected it.
- **A quiet list does not hide a broken feed.** When an app's files are missing or damaged, its tasks stay open and are marked **Cannot be checked now**.
- **Mark a task blocked** when it is waiting on something, and say what. It stays open under **Blocked** until someone clears it or the work is finished.
- **Export what you see.** The download button in **All work** saves the filtered list as a CSV file.
- **Closing a task by hand needs a reason.** It changes nothing in the other apps. The task comes back if the facts behind it change.
- **Time limits come from the contract:** 2 days to post an arrival, 10 days for a vendor bill and 5 days for a customer invoice.
- **Three Operations findings are left out** because they are already tasks here: R02, R05 and R15.

Workflow does not know about finished stock, work on the shop floor or records an app has not published. "Parts still open" on a shipping task means a linked requirement is not covered yet. Some units may still be ready to go.

## Accounts

| Access | Can do |
| --- | --- |
| Read only | See tasks, sales and notes |
| Member | Take tasks, add tasks and notes, and hand over, block, release or close their own |
| Manager | Everything a member can, for anyone's tasks, plus accounts and duties |

Duties decide what appears under **My work**. They use the contract's role names but grant nothing in the other apps, and each app keeps its own sign-in and approval rules. Everyone signed in can see all tasks, vendor and customer names, and quantities.

## Tests

```sh
npm run check
node scripts/suite-smoke.mjs /path/to/parent-of-checkouts
node scripts/layouts.mjs
```

The first needs only Node. It includes files captured from all four real apps. The second needs checkouts of Purchasing Manager, Operations, Accounting, Demand Desk and Sales. It moves a purchase through the real Purchasing Manager code from request to receipt, checks that each task appears and finishes, and fails if the copied reader, the contract or the columns of the Sales export differ from the originals. The third needs Playwright and Chrome.

`lib/reader.mjs`, `lib/dispatch.mjs`, `lib/returns.mjs` and `lib/demo.mjs` are exact copies from Operations. Change them there first.
