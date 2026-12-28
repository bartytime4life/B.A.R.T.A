> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Workflow` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img src="docs/art/banner.svg" width="100%" alt="Workflow. Everyone knows what to do next. One shared to-do list, built from the records your business apps already keep."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/workflow-checks.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/workflow-checks.yml/badge.svg?branch=main" alt="Automated checks on main"></a>
  <a href="docs/late-delivery.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive sample"></a>
  <a href="docs/workflow-brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> &nbsp;·&nbsp;
  <b><a href="#try-it-in-two-minutes">Try the sample</a></b> &nbsp;·&nbsp;
  <b><a href="docs/install.md">Install</a></b> &nbsp;·&nbsp;
  <b><a href="docs/uninstall.md">Uninstall</a></b> &nbsp;·&nbsp;
  <b><a href="docs/workflow-brief.pdf">One-page PDF</a></b> &nbsp;·&nbsp;
  <b><a href="docs/README.md">All guides</a></b>
</p>

# Workflow

Sales has promised a date. Purchasing is waiting for wheels. There is a pallet at the dock that nobody has booked in, and a vendor has billed for more than it sent. Every app knows its own part. Nobody sees the whole list.

**Workflow does.** It reads the records your business apps already keep, works out what has to happen next, and gives the team one shared to-do list with owners and due dates. When the records show that a job is done, the task finishes by itself.

<p><b><a href="docs/late-delivery.html">Follow the missing wheels</a></b> · <a href="docs/workflow-brief.pdf">Printable brief (PDF)</a><br>
Step through the vendor call, the posted receipt and the task that closes itself. Choose <b>Download raw file</b> on GitHub, then open the saved HTML in your browser. The sample works offline.</p>

<p align="center">
  <a href="docs/tour.md#one-task-in-40-seconds"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/my-work.webp">
    <img src="docs/screens/walkthrough.webp" width="100%" alt="A short silent film of Workflow. Sam takes the task for a late delivery and writes a note. At noon the wheels arrive and are booked in with Purchasing. The task finishes by itself, the order shows what comes next, and a calendar shows the whole week.">
  </picture></a>
  <br><sub>One late delivery, from “four days late” to done. Recorded in the app with the sample company.</sub>
</p>

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/facts-dark.svg">
  <img src="docs/art/facts-light.svg" width="100%" alt="Six business apps read and none of them changed. Five minutes between checks. One file holds every account, task and note. No cloud accounts, packages or trackers.">
</picture></p>

## Paperwork

Managers can create reusable templates, sign completed review sheets and optionally invite an outside signer by email. See [template, signature and email settings](docs/settings.md#templates-signatures-and-email). Email and external signing start disabled.

Open a task and take it, then choose **Prepare a review sheet**. Workflow fills in the task details, record numbers, duty, owner and due date. Enter what you checked and the proposed next step. **Send to managers** puts the sheet in **Paperwork**. Manual tasks, including Maintenance handoffs, work too.

Managers can sign off or return a sheet with a review note. Managers can review their own submissions. Everyone with access to Workflow can read and print copies, so leave confidential details out. Choose **Print / Save PDF** for a copy. Sign-off records the logged-in account and time for internal review only. It leaves the task open and changes nothing in the source apps.

If the task version changes before sign-off, including a handover or a record update, the sheet moves to the archive as superseded. Open the task to submit a fresh copy. Previous sheets and decisions remain available in Paperwork.

## What your team gets

<table>
<tr>
<td width="50%" valign="top"><b>One list for everyone</b><br>
People see the work that matches their duties. Managers see who has what, what is late and what nobody has taken.</td>
<td width="50%" valign="top"><b>Tasks that finish themselves</b><br>
Nobody ticks a box to say an order was placed. The order says so.</td>
</tr>
<tr>
<td width="50%" valign="top"><b>An answer to “where is my order?”</b><br>
One page follows a sale from the parts it needs to the last shipment, with every record in between.</td>
<td width="50%" valign="top"><b>Problems before they cost money</b><br>
A bill for goods that never arrived shows up as a task, so someone looks before anyone pays.</td>
</tr>
<tr>
<td width="50%" valign="top"><b>No false calm</b><br>
If an app’s files are missing or damaged, its tasks stay open and say so. A quiet list never means “we could not check”.</td>
<td width="50%" valign="top"><b>Records that stay yours</b><br>
Everything runs on your own computer, even the optional text assistant. Nothing is sent to a cloud service.</td>
</tr>
</table>

## A busy morning, made clear

The pictures below show the built-in sample, a made-up bicycle maker called Smoky Hill Cycles. The company is fictional. The rules are the ones the app uses, so you can look up every number in [the sample](#try-it-in-two-minutes) yourself.

### 22 jobs, already sorted by duty and by day

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/morning-dark.svg">
  <img src="docs/art/morning-light.svg" width="100%" alt="A calendar with one square for each of 22 tasks, in rows by duty. Five are late, seven are due within a week, four are due later and six have no date. The payables clerk has the most, with nine.">
</picture></p>

Nobody typed these in. Workflow found them in the records of four apps and gave each one to the right duty, with a due date wherever the records allow it. In the app, this is the **Calendar** under **All work**, and every square opens its task.

<details>
<summary>The same numbers as a table</summary>

| Duty | Late | Due in 7 days | Due later | No date | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Planner | 0 | 1 | 0 | 1 | 2 |
| Sales / requester | 0 | 0 | 0 | 1 | 1 |
| Buyer | 2 | 0 | 0 | 0 | 2 |
| Purchase approver | 1 | 0 | 0 | 0 | 1 |
| Receiver | 1 | 0 | 0 | 1 | 2 |
| Shipper | 0 | 1 | 3 | 0 | 4 |
| Payables clerk | 1 | 5 | 0 | 3 | 9 |
| Payment approver | 0 | 0 | 1 | 0 | 1 |
| **Everyone** | **5** | **7** | **4** | **6** | **22** |

</details>

### $984 to question before anyone pays

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/bill-dark.svg">
  <img src="docs/art/bill-light.svg" width="100%" alt="48 wheels were ordered at $87 each and 36 arrived, worth $3,132. The vendor billed 42 wheels at $98, which is $4,116. Six wheels that never arrived add $522 and the higher price adds $462.">
</picture></p>

The order, the receipt and the bill live in two different apps. Workflow puts them side by side and asks the payables clerk to look.

<details>
<summary>The same numbers as a table</summary>

| Step | Wheels | Price each | Amount |
| --- | ---: | ---: | ---: |
| Arrived, at the agreed price | 36 | $87 | $3,132 |
| Billed but not received | 6 | $87 | + $522 |
| Billed above the agreed price | 42 | $11 more | + $462 |
| **What the bill says** | **42** | **$98** | **$4,116** |

</details>

### One sale, every record, every next step

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/trace-dark.svg">
  <img src="docs/art/trace-light.svg" width="100%" alt="Sale DS-2002 for 30 bikes: 10 shipped, 2 packed and 18 left. Lines join ten records in four apps to the seven open tasks that depend on them.">
</picture></p>

When a customer calls, the whole story is on one page. See it in [the tour](docs/tour.md#order-progress).

## Try it in two minutes

You do not need the other apps, an account or an internet connection for this. You need [Node.js 24](https://nodejs.org/en/download) or, on Windows, just the download. It fetches a private copy of Node.js if the computer has none.

1. [Download Workflow](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip). On Windows, right-click the ZIP, choose **Properties**, tick **Unblock** and choose **OK**. Then extract it.
2. On Windows, double-click **Demo.cmd**. On Linux, run `node server.mjs --demo` in the folder.
3. Open the [sample workspace](http://127.0.0.1:4371/) if your browser does not open it for you.

Then try these:

- **Take a job.** In **My work**, open **Request parts**. 36 brake sets are needed and nobody has asked for them. Select **Take this task**, add a note, then hand it to someone else.
- **See the week.** In **All work**, select **Calendar**. Point at a square to read what it is. Select **Person** to see who has what.
- **Follow an order.** In **Order progress**, select **DS-2002**. Ten bikes have shipped, two are packed and eighteen are left.
- **Look for trouble.** In **All work**, select **Problems**. Search for `PO-4002`, then choose **Export CSV** to save what you see.

Changes disappear when you close the sample.

## How it works

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/journey-dark.svg">
  <img src="docs/art/journey-light.svg" width="100%" alt="An order travels from Sales to Demand Desk to Shipping. If parts are missing it takes a second line through a purchase request, an order, a dock arrival, a receipt, a vendor bill and a payment. Workflow raises a task for the right person at each stop.">
</picture></p>

Each app saves the records it wants to share as files in one folder on your computer. Workflow reads that folder, checks that every file is complete and unchanged, and turns what it finds into tasks. It looks again every five minutes, when someone opens a page, and when someone selects **Refresh**.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/life-dark.svg">
  <img src="docs/art/life-light.svg" width="100%" alt="A record changes, a task appears, someone takes it, the work is done in the app that owns the record, and the task finishes itself. A task can also be blocked, impossible to check for now, waiting for a person to confirm it, or come back after someone closed it.">
</picture></p>

Read [how it works](docs/how-it-works.md) for the details, or [what creates a task](docs/tasks.md) for every rule.

## Part of a suite

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/suite-dark.svg">
  <img src="docs/art/suite-light.svg" width="100%" alt="Sales sends orders to Production Demand Desk. Demand Desk, Purchasing Manager, Shipping and Receiving, and Ledger add files to one shared folder. Workflow and Operations only read them. Maintenance, Compliance and Safety, and Continuing Education and Training send their own tasks to Workflow. Central Storage Backup installs, updates and backs up every app.">
</picture></p>

Every app keeps its own records and stays in charge of them:

| App | What Workflow gets from it | What stays there |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Order references through Demand Desk, and an optional order export | Quotes, orders and prices |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | Sales, the parts each one needs and returns it has counted | Plans and finished stock |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Requests, orders, receipts and vendor names | Every request, approval, order and receipt |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | Arrivals and shipments | Packing, dispatch and dock records |
| [Ledger](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Vendor bills for shared orders, payments and optional customer names | Posting bills, invoices, credits and payments |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Its checks for records that disagree | Scheduled reports |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) | A task for each work order or low spare part that somebody sends over | Machines, work orders and spare parts |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) | A task to review a record, without names or details | Inspections, incidents and hazards |
| [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) | A task for each training that is due | Courses, assessments and certificates |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | Nothing. It backs Workflow up | Backups, the Windows installer and updates |

You can start with one or two apps and add the rest later. Workflow also works alone, for tasks you type in yourself. See [the Business Suite](docs/suite.md) for how the apps link to each other.

## Install

| You have | Do this | Guide |
| --- | --- | --- |
| Windows, and you want every app | Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**. Then open **Start > Business Suite > Workflow** | [Windows, the whole suite](docs/install.md#windows-the-whole-suite) |
| Windows, and you want only Workflow | [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip), unblock it, extract it to a folder you will keep, and double-click **Launch.cmd** | [Windows, only Workflow](docs/install.md#windows-only-workflow) |
| Linux | Install Node.js 24, download Workflow and run `node server.mjs` | [Linux](docs/install.md#linux) |

Then open [Workflow](http://127.0.0.1:4370/) on that computer and create the first manager account. Next, [connect the other apps and share it with the team](docs/setup.md). With the whole suite on Windows, one shortcut connects all the apps that share records.

> [!NOTE]
> The setup script is not signed yet, so Windows may ask whether you trust it. You can read it in Notepad, and the [install guide](docs/install.md#check-the-download) shows how to check the download.

## Uninstall

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/art/folders-dark.svg">
  <img src="docs/art/folders-light.svg" width="100%" alt="Only Workflow uses its program folder, its data folder, its shortcut and its settings. The shared business files, the backups, the backup and update tasks, and Node.js and Python belong to every app.">
</picture></p>

Workflow never changes the other apps’ records, so removing it loses nothing but its own accounts, tasks and notes. Follow the [uninstall guide](docs/uninstall.md). It keeps a copy in case you change your mind.

> [!IMPORTANT]
> Do not just delete the folders on a computer that runs the other apps. Their shared backup stops when a protected app disappears, and updates stop with it. The guide shows the one extra step that prevents this.

## What Workflow does not do

- It never approves, orders, ships or pays for anything. The app that owns the record still decides.
- It never changes another app’s files or opens another app’s database.
- It cannot see customer invoices or credits, because Ledger keeps them private. Ledger can say whether a shipment still needs an invoice. Otherwise a person confirms those tasks.
- It does not know about finished stock, work on the shop floor or anything an app has not shared.
- It is not a hosted service. One computer runs it, and the team reaches it over your own network or VPN.

## Guides

| See it | Set it up | Use it | Understand it |
| --- | --- | --- | --- |
| [Tour](docs/tour.md) | [Install](docs/install.md) | [User guide](docs/user-guide.md) | [How it works](docs/how-it-works.md) |
| [Data gallery](docs/gallery.md) | [Connect and share](docs/setup.md) | [What creates a task](docs/tasks.md) | [The Business Suite](docs/suite.md) |
| [Questions and answers](docs/faq.md) | [Settings](docs/settings.md) | [Troubleshooting](docs/troubleshooting.md) | [Security and privacy](docs/security.md) |
| [History](docs/history.md) | [Backups and updates](docs/backup-and-updates.md) | [Words we use](docs/glossary.md) | [Development](docs/development.md) |
| [One page to print](docs/workflow-brief.pdf) | [Uninstall](docs/uninstall.md) | [Ask Qwen](QWEN.md), a local assistant | [Bundled Operations checks](docs/operations.md) |

The same guides are on the [documentation folder](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow/docs), which is easier to browse. Help is also inside the app. Select the question mark on any page, or double-click **Help.cmd** in the program folder when Workflow is not running.

## For developers

Node.js 24, no packages to install, one SQLite database. Run `npm run check` for the tests, which need no network and use fictional records. The [development guide](docs/development.md) covers the layout of the code, the browser and cross-app tests, and how the pictures and the wiki are made. [The suite map](BUSINESS-SUITE.md) says which repository owns what, and [AGENTS.md](AGENTS.md) has the ground rules for coding assistants.

---

Built by [Barta AI Solutions](https://bartaaisolutions.com). Get in touch there about setup or a version for your business.

Smoky Hill Cycles is a made-up company. So are the people and the records in every picture.

### Compare packing options in the sample

In **Order progress**, open **DS-2002** and expand **Compare packing options**.
Of 30 bikes, 10 have shipped and two are packed. Try 10 units in regular hours,
eight extra for $240 on another shift, or six extra for $120 with outside help.
The cheaper offer leaves two bikes unpacked. Increase the outside offer to eight
to see when it becomes the cheapest complete option.

These are hypothetical inputs for one order. Verify receipts and open work
before promising a date. No capacity is reserved and no order changes.

### Plan a shared shift

From **Order progress**, choose **Plan a shared shift**. Search filters do not
limit the snapshot. Choose one day and one packing station. Enter whole minutes
after breaks but **before downtime**. Subtract equipment downtime only through
the separate field. Open Maintenance handoffs show recorded history, which
may repeat across tasks. Enter only the overlapping minutes once.

For each confirmed line, enter finished units available to this line alone
and minutes per unit. Use zero ready units to hold it. A receipt can cover
several sales, so check the physical allocation before entering a cap.
Unknown dispatch quantities are excluded. Fully packed units still need shipping.

The default is earliest due first, then reference. Shorter jobs can use time
left over. A priority choice changes the queue. The two gaps on each line
separate units not ready from ready units without enough packing time.

For a what-if estimate, enter whole USD per unpacked unit on each short line
due by the shift date. The planner multiplies that cost by units still unpacked,
including holds. A blank cost on a short due line leaves the estimate incomplete.
This uses Demand Desk sale dates at day precision. Confirm pickup, transit and
contract terms separately. It does not model previously incurred costs, book a
loss or reserve stock. Close to discard assumptions and refresh for new records.

#### Try the sample on December 30, 2026

Use 100 minutes, no downtime and zero ready for DS-2004. Set DS-2003 to
8 ready, 10 minutes each and $30 per late unit. For DS-2002 use 18 ready,
5 minutes each and $10 per late unit.

- Earliest due first packs 8 and 4 respectively, leaving $140 estimated.
- Prioritize DS-2002 to pack 18 of those bikes and one DS-2003 bike. The estimate rises to $210.
- Keep that priority and enter 20 minutes down. The estimate reaches $260.
- Limit DS-2002 to 12 ready units. Two DS-2003 bikes now fit and the estimate becomes $240.

### Compare recovery plans

In **Order progress**, finish a shared shift and select **Compare recovery plans**.
The Decision Center keeps that queue as the no-intervention case. Enter a budget
and only confirm offers that are available together on this shift. Compare total
cost or the number of short due lines. Expand each sale for timing, remaining
units and cost. Nothing is sent, reserved or posted. Notes disappear on closing.

In sample mode choose **Decision Center demo**. For an offline fictional exercise,
run `node scripts/decision-demo.mjs` and open BARTA-Decision-Center.html.
See the [engineering guide](docs/development.md#decision-center) for the model
and its limits.

### Compare facilities

Open **Order progress → Facility twin**. The sample compares Salina, Hutchinson
and Emporia. Drag the time slider to see who is operating each machine, the
remaining material and which batches are in transit. Expand an order to trace
each batch through inventory, build, inspection and transfer.

In the fictional exercise, 32 of 38 units arrive on time with routing enabled.
Turn off confirmed arrivals to see 22. Reset and select the hypothetical E106
quality renewal to see 38. No qualification is actually issued. Download
**Sample JSON** to inspect the inputs. In regular mode, open a current planning
snapshot matching your Workflow workspace. No live roster is downloaded.

For an offline version run `node scripts/twin-demo.mjs`. The resulting
BARTA-Facility-Twin.html opens locally. See the [facility twin guide](docs/development.md#facility-twin)
for source ownership, file format, scheduling rules and tests.

### Operations Pulse

In the sample workspace open Orders → Operations Pulse. Report an outage, inspect what would miss its deadline and replay a return after one hour. Use the expandable history to save a review containing the full input snapshot, assumptions and proposals. Keep that file private. Run `node scripts/pulse-demo.mjs` for the offline exercise.

For a local desk see [settings](docs/settings.md). Managers select a current, non-sample facility twin JSON with a future UTC start. The panel refreshes while visible. It compares the original plan with keeping unaffected jobs, home-site dispatch and network replanning. Check each order before acting. Results apply only to the jobs in the snapshot and never update operational records.

Try **Supplier +3 days** and **Delay + outage** in the sample. Compare the original plan with the network proposal and expand the history to export a review. See [settings](docs/settings.md) for manager-entered supplier notices checked against verified Purchasing lines. No supplier is contacted.

### Rolling forecast and intervention briefing

Open Orders → Operations Pulse and try **Supplier +3 days**. Business Risk Radar shows the first uncovered component draw, qualifications, machine blocks and customer deadlines. Select a forecast window and check coverage. For a delayed lot enter a verified lead in minutes, including approvals and handling, and an optional USD freight quote. Leave unknowns blank. The illustrative demo uses 480 minutes, $300 freight and $125 per exposed unit. No order is issued. Compare the fixed schedule with the network alternatives before acting.

Use **Keep comparison point** before changing the scenario. Save forecast exports the current forecast. Save review JSON also includes the source and assumptions. Store these privately. The panel retains up to 20 refresh times in memory. Closing it discards the history. Print briefing uses the browser print dialog. Ask BARTA offers preset questions answered from the displayed calculations.

The separate 90-day demo lets you move the day slider, change a delivery delay and restore on-time delivery. Orange cells mark backlog. This training ledger does not extend real schedule coverage. Real future twin snapshots cover at most seven days.

### Recovery Lab

In sample Orders → Operations Pulse choose **Delay + outage**, expand **Recovery Lab** and choose **Find Recovery Plans**. Compare keeping assignments with rescheduling and combinations of freight, a partial lot, an alternate supplier, a dedicated truck and a qualified relief shift. Change the budget from $650 to $140, try protecting an order or remove the Hutchinson inspector. Review the trade-offs and the material and staffing timeline. Use `node scripts/recovery-demo.mjs` for a standalone offline exercise. Saved scenario JSON restores fictional settings. The private review export includes the proposed schedule, quotes, assumptions and responsibilities. No action is executed.

With a current non-sample Pulse snapshot the lab limits proposals to the available schedules and one selected delayed lot. Enter the incremental lane rate, contribution and freight evidence yourself. Only use zero for a verified zero incremental cost. Missing prices exclude the affected actions. No fictional lane, vendor, inspector or inventory is added to a real snapshot. Recheck the proposal when the clock or source changes. Quotes and timing assumptions require human review. Protect every exported file.

Strategic investment sensitivity is a separate exercise using annual estimates, not an extrapolation of simulated savings.

## Executive Command Center

Open Workflow as a manager and select **Executive Command Center** or open `/executive`. The demo includes a guided eight-step exercise. Generate the self-contained fictional version with `node scripts/executive-demo.mjs` and open `BARTA-Executive-Command.html` in a modern browser. No account or server is needed for that file.

- Start at Baseline, advance through Staff absence, then compare service under Hold and Redispatch. The absence also changes the original schedule. Compare shows all four scenarios and a separate editable Recovery Lab proposal.
- Open Evidence and ask “Who owns PO-4002?” Follow direct links through the material requirement and demand signal to the shipment. The local lookup answers only a single exact ID. It sends no questions to a model.
- On a configured site, the desk reads available publishers and currently listed open work. It never synchronizes the task list. Check Workflow for newly arrived work. To add facility projections, enable the existing Pulse integration and attach a matching future plan. Refreshing or hiding the page clears the plan. Refresh before acting. Dates and quantities are snapshots, not a monitoring service.
- Team filters change presentation only. The server restricts the data to managers. Print only to a private destination. All decisions, payments, assignments and notices remain with their source teams. The directory shows ownership, not connection health.

See the [integration audit](docs/research/executive-audit.md) and [design notes](docs/research/executive-design.md). Run `npm test` and `npm run test:layouts` with browser prerequisites to check hosted and standalone behavior. Reverting the change removes the page and links without a database migration.

## Phase 7F · Decision execution and accountability

Open **Executive Command Center → Execution**. Use **New decision** or **Prepare decision for review** on a completed Recovery search. Confirm the evidence, target, cost, spending ceiling, task owners and UTC deadlines. Generated deadlines are editable review placeholders. A second active manager must approve. Each coordinator submits evidence and another manager verifies it before dependent work can start. Record outcome evidence and any known actuals before closing.

In the demo, switch between Alex, Robin and Sam using **Demo manager**. Try the **Replay** tab for the 15-stage example and adjust the budget and outcome assumptions. Build the offline exercise with `node scripts/executive-demo.mjs BARTA-Decision-Execution.html`. Offline changes disappear on reload. Configured sites use authenticated manager accounts and the Workflow database.

Read the [execution guide and limitations](docs/research/execution.md) before a pilot. Approval coordinates internal review tasks only. Payments, shipments, purchases, production edits, staffing changes and messages stay in the responsible systems.

## Phase 7G · Preventive planning

In Executive Command Center select **4 Staff absence → Prevention** to trace the compounded disruption, compare decision times and draft a response for review. **30-day lab** compares three simulated response policies. Generate the offline version with `node scripts/executive-demo.mjs BARTA-Prevention.html`.

Configured managers can attach a matching future snapshot, enter whole-dollar quotes and lead minutes, freeze a redispatch forecast and report observed on-time units after the deadline. Review [forecast scope and scoring](docs/research/prevention.md) before recording any data.
See the [supplier shortage watch](docs/research/shortage-watch.md) for historical delivery stress and paired scoring. Generate the fictional offline exercise with `node scripts/executive-demo.mjs BARTA-Shortage-Watch.html --watch`.
[Delivery evidence and forecast learning](docs/research/outcome-learning.md) explains the manager review queue and offline replay.
[Decision effectiveness and job reconciliation](docs/research/decision-value.md) covers explicit recovery allocations, financial replay and the offline lab.
[Enterprise readiness and evidence checks](docs/research/readiness.md) explains review holds, simulation and release gates.

## Phase 7H · History

Open Executive Command Center → History. In the fictional year select **First correction**, then compare **As known then** with **As corrected today**. Inspect the dispatch evidence, follow its forecast and order references, and change the reliability window. Generate the offline exercise with `node scripts/executive-demo.mjs BARTA-History.html`.

On a configured site, only managers can preview and accept local Workflow history. Inspect [scope, data contracts, corrections and rollback](docs/research/history.md) first. Imports never revise original forecasts or write to source applications.

## Phase 7I · Integration

Open Executive Command Center → Integration. In the demo, disconnect a simulated facility, introduce a duplicate or conflict, and restore the network. Use `node scripts/executive-demo.mjs BARTA-Integration.html` to create a standalone fictional year.

On a configured site, managers can review local publisher revisions, stage a bounded batch, pause and resume, and compare dispatch counts with a separate customer receivables review file. Read the [integration guide](docs/research/integration.md) before testing. Live synchronization is never started automatically.
