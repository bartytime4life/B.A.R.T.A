# Workflow

Workflow turns sales, purchasing, dock and accounting records into one task list. Take a task, hand it to a teammate and follow the order from requested parts to the last shipment. When the source app publishes a change, Workflow checks whether the task is finished.

**Node.js 24** · **No packages to install** · **One SQLite database per site** · **Windows and Linux**

[Download Workflow](https://github.com/bartytime4life/Workflow/archive/refs/heads/main.zip) · [Set up a site](docs/setup.md) · [What creates a task](#what-creates-a-task) · [Tests](#tests)

![My work at Smoky Hill Cycles showing due dates and tasks a buyer or receiver can take](docs/screens/desktop-queue.png)

[Phone view](docs/screens/mobile-queue.png) · [Order details](docs/screens/order-trace.png)

## Try the sample

1. Extract the ZIP and double-click **Demo.cmd** on Windows, or run `node server.mjs --demo`. Open [the sample workspace](http://127.0.0.1:4371/).
2. Under **My work**, open **Request parts**. MR-1004 needs 36 brake sets and nobody has requested them. Select **Take this task**, add a note, then hand it to someone else.
3. Open **Order progress** and select **DS-2002**. It shows how far the sale has got, each open task and every linked record from the wheel requirement to the shipments.
4. In **Order progress**, check the dispatch counts on DS-2002. Ten units shipped, two are packed and eighteen remain to pack.
5. Under **All work**, select **Problems** or **Unavailable** to see exceptions and missing evidence. Search by record number, then choose **Export CSV** to download just the matching tasks.

The sample is the same fictional bike shop that Operations uses. Changes reset when you stop it.

## Start a real workspace

Run **Launch.cmd** or `node server.mjs`, open [Workflow](http://127.0.0.1:4370/) and create the first manager account. It works on its own for tasks you type in. To connect the other apps and share it with the team, follow [the setup guide](docs/setup.md).

## How it fits with the other apps

| App | What Workflow reads | What stays there |
| --- | --- | --- |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | Sales, returns it has counted and the parts each sale needs | Plans, finished stock and returns |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | Requests, orders, receipts and vendor names | Every request, approval, order and receipt |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | Arrivals and shipments | Packing, dispatch and dock records |
| [Accounting · Ledger](https://github.com/bartytime4life/Accounting) | Vendor bills for shared orders, linked recorded payments and optional customer names | Posting bills, invoices, credits and payments |
| [Operations](https://github.com/bartytime4life/Operations) | A matching saved check or an in-memory check of the latest publications | Scheduled summaries and report files |
| [Sales](https://github.com/bartytime4life/Sales) | Order references from Demand Desk and an optional order export for pending or interrupted bookings | Quotes, orders and prices |

Workflow uses the [shared contract](docs/alignment/README.md), version 0.2.3, and the same verified file reader as Operations. It never opens another app's database, writes to its folder, or approves, orders, ships or pays for anything. Its own tasks, notes and accounts stay in its own database.

## What creates a task

| Task | Duty | Appears when | Finishes when |
| --- | --- | --- | --- |
| Request parts | Buyer | A material requirement is open and nobody has requested it | A request or order names it |
| Review purchase request | Purchase approver | A request is waiting | It is approved, rejected or withdrawn |
| Create purchase order | Buyer | A request is approved | It becomes an order |
| Review a draft or check issue status | Buyer | The order is a draft or still awaiting issue after a review | Purchasing publishes the next stage |
| Review purchase order | Purchase approver | The order is pending without a published review | A review is published or its status changes |
| Chase late delivery | Buyer | An open order is past its due date and the goods are not at the dock | They arrive, or the due date changes |
| Match a dock arrival | Receiver | An arrival has no linked receipt | A receipt names it |
| Check for an unlinked bill | Payables clerk | A receipt has no linked bill | A bill names the order line |
| Resolve bill on hold | Payables clerk | Ledger holds a bill | Ledger releases it |
| Check vendor bill match or balance | Payment approver | A bill is matched, approved or partially paid | Its status or supporting evidence changes |
| Pack and ship sale, Send packed shipment | Shipper | Units are left to pack, or a shipment is packed | Shipping marks them shipped |
| Review customer return | Planner | Demand Desk has not counted a return | It counts it |
| Invoice shipped goods, Decide credit for return | Payables clerk | Goods left or came back | **A person marks it done** |
| Check a booking or delivery promise | Sales / requester | An export shows an unfinished booking or Desk shows an at-risk order | A person confirms the outcome or verified records resolve it |
| Review a return | Planner, Sales or buyer | A customer return needs acknowledgment or a vendor return leaves the dock | Desk records the return or the responsible person confirms the review |
| Problems | As Operations assigns | A check finds a discrepancy | A later available check clears it |

- **Customer billing and credit reviews require confirmation.** Ledger does not share customer invoices or credits, so Workflow cannot see them. It lists them only for goods that moved from 30 days before you first connected it.
- **A quiet list does not hide a broken feed.** When an app's files are missing or damaged, its tasks stay open and are marked **Cannot be checked now**.
- **Mark a task blocked** when it is waiting on something, and say what. It stays open under **Blocked** until someone clears it or the work is finished.
- **Closing a task by hand needs a reason.** It changes nothing in the other apps. The task comes back if the facts behind it change.
- **Purchasing owns approval.** A published review count cannot establish that all required people have signed off. Verify the decision in Purchasing before issuing an order.
- **The contract allows** 2 days to post an arrival, 10 days for a vendor bill and 5 days for a customer invoice.
- **R02, R05 and R15** appear as ordinary follow-up tasks to avoid listing each problem twice.
- **A damaged shipment needs review.** If eight units arrive and three are damaged, Workflow only counts five against the outstanding delivery. If receipt records disagree with the order, check the Purchasing balance and the dock record before calling the vendor.
- **Order progress follows the product and order line.** A matching requirement number for another product cannot satisfy a request. A short closure ends the late-delivery reminder. It leaves the unreceived materials out of the received count.
- **Check data** on a sale means Workflow cannot verify all stages. Open **Connections** and look for missing publications. Each missing or damaged publisher gets its own task under **Problems**.

Workflow does not know about finished stock, work on the shop floor or records an app has not published. "Parts still open" on a shipping task means a linked requirement is not covered yet. Some units may still be ready to go.

## Accounts

| Access | Can do |
| --- | --- |
| Read only | See tasks, sales and notes |
| Member | Take tasks, add tasks and notes, and hand over, block, release or close their own |
| Manager | Everything a member can, for anyone's tasks, plus accounts and duties |

Duties decide what appears under **My work**. They use the contract's role names but grant nothing in the other apps, and each app keeps its own sign-in and approval rules. Everyone signed in can see all tasks, vendor and customer names, and quantities.

## Tests

Run `npm run check` with Node 24. It includes offline replays from four publishers, access and history checks, partial deliveries, damaged feeds, Sales exports and a local HTTPS test. The temporary certificate test needs the OpenSSL command.

For integration checks, place the six trusted repositories in `companions/` using the names and commits in [Workflow checks](.github/workflows/checks.yml). Use the runnable [Shipping & Receiving app](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) containing `store.mjs`. The full order test also needs Python and Accounting’s requirements. Each scenario uses a temporary site with fictional data.

| Command | Check |
| --- | --- |
| `npm run test:operations -- companions/Operations` | Compare the [bundled reader and rules](docs/operations.md) with Operations and verify that a damaged feed stays isolated. |
| `npm run test:purchase-cycle -- companions` | Follow a request through Purchasing, a receipt and Operations reconciliation. |
| `npm run test:purchasing -- companions` | Verify two reviews, issue and deliveries of four then six units. |
| `npm run test:dock -- companions` | Exercise customer returns, cancelled vendor returns and pickup holds. |
| `npm run test:suite -- companions` | Book three kits in Sales, request five tubes, ship two kits, check Ledger and retain the last kit’s assignment after refresh. |
| `npm run test:layouts` | Test task handoffs, filtered CSV, order details and six connections from 320 to 1440 pixels. Install Playwright for development and set `BROWSER_EXE` to Chrome or Chromium. |
| `npm run test:team` | With the same browser setup, sign in as a manager, a mobile buyer and a read-only viewer. Verify an assignment and note across all three sessions. |

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. The normal server also handles live copy requests through its open SQLite connection. Demo runs skip backups.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
