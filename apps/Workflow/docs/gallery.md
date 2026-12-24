# Data gallery

What Workflow knows, in pictures. The numbers come from the built-in sample, a made-up bicycle maker called Smoky Hill Cycles, on December 22, 2026. The company is fictional. The rules that turn its records into tasks are the real ones, so you can [open the same screens yourself](../README.md#try-it-in-two-minutes).

**On this page:** [The charts](#the-charts) · [How it works](#how-it-works) · [The app itself](#the-app-itself) · [How these pictures are made](#how-these-pictures-are-made)

## The charts

### Who has to do what, and when

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/morning-dark.svg">
  <img src="art/morning-light.svg" width="100%" alt="A calendar with one square for each of 22 tasks, in rows by duty. Five are late, seven are due within a week, four are due later and six have no date. The payables clerk has the most, with nine.">
</picture></p>

**Read it like this.** Each row is a duty and each square is one task. The letters say what kind of record is behind it. Everything in the red area should have happened already.

**What to notice.** The buyer has two old problems, and both hold up other people. The payables clerk has the longest list, but most of it is not urgent. A manager sees in one look who needs help today.

<details>
<summary>The numbers</summary>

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

### Where $984 went

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/bill-dark.svg">
  <img src="art/bill-light.svg" width="100%" alt="48 wheels were ordered at $87 each and 36 arrived, worth $3,132. The vendor billed 42 wheels at $98, which is $4,116. Six wheels that never arrived add $522 and the higher price adds $462.">
</picture></p>

**Read it like this.** Start with what arrived at the agreed price and add what is different, until you reach the amount on the bill.

**What to notice.** There are two separate problems in one bill: six wheels that never arrived and a price that nobody agreed to. The order and the receipt are in Purchasing and the bill is in Ledger, so neither app sees both.

<details>
<summary>The numbers</summary>

| Step | Wheels | Price each | Amount |
| --- | ---: | ---: | ---: |
| Arrived, at the agreed price | 36 | $87 | $3,132 |
| Billed but not received | 6 | $87 | + $522 |
| Billed above the agreed price | 42 | $11 more | + $462 |
| **What the bill says** | **42** | **$98** | **$4,116** |

</details>

### One sale and everything it depends on

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/trace-dark.svg">
  <img src="art/trace-light.svg" width="100%" alt="Sale DS-2002 for 30 bikes: 10 shipped, 2 packed and 18 left. Lines join ten records in four apps to the seven open tasks that depend on them.">
</picture></p>

**Read it like this.** The bar at the top is the order: one block for each bike. On the left are its records and on the right the open tasks. A line shows which record a task depends on.

**What to notice.** Almost every record leads to a next step. The late wheels touch the buyer, the planner and the payables clerk at the same time.

The full tables are in [the tour](tour.md#order-progress).

## How it works

### The path of an order

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/journey-dark.svg">
  <img src="art/journey-light.svg" width="100%" alt="An order travels from Sales to Demand Desk to Shipping. If parts are missing it takes a second line through a purchase request, an order, a dock arrival, a receipt, a vendor bill and a payment. Workflow raises a task for the right person at each stop.">
</picture></p>

At every stop somebody has to do something. Those are the tasks. [What creates a task](tasks.md) lists them all.

### The life of a task

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/life-dark.svg">
  <img src="art/life-light.svg" width="100%" alt="A record changes, a task appears, someone takes it, the work is done in the app that owns the record, and the task finishes itself. A task can also be blocked, impossible to check for now, waiting for a person to confirm it, or come back after someone closed it.">
</picture></p>

Nobody ticks it off. The records do. [How it works](how-it-works.md) explains each step.

### Every app, one list

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/suite-dark.svg">
  <img src="art/suite-light.svg" width="100%" alt="Sales sends orders to Production Demand Desk. Demand Desk, Purchasing Manager, Shipping and Receiving, and Ledger add files to one shared folder. Workflow and Operations only read them. Maintenance, Compliance and Safety, and Continuing Education and Training send their own tasks to Workflow. Central Storage Backup installs, updates and backs up every app.">
</picture></p>

Four apps add files to the shared folder, and two only read them. Three more send their tasks straight to Workflow. [The Business Suite](suite.md) explains each connection.

### Your own network, and no way in from outside

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/network-dark.svg">
  <img src="art/network-light.svg" width="100%" alt="Office computers and phones reach Workflow through a private web address on your own network. Workflow and the other apps run on one computer. Demand Desk and Operations only open on that computer. The public internet has no way in.">
</picture></p>

How to set this up is in [connect and share](setup.md#share-it-with-the-team).

### What belongs to Workflow, and what belongs to everyone

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/folders-dark.svg">
  <img src="art/folders-light.svg" width="100%" alt="Only Workflow uses its program folder, its data folder, its shortcut and its settings. The shared business files, the backups, the backup and update tasks, and Node.js and Python belong to every app.">
</picture></p>

Good to know before you [install](install.md) or [uninstall](uninstall.md) it.

## The app itself

<table>
<tr>
<td width="50%" valign="top"><a href="tour.md#my-work"><img src="screens/my-work.webp" alt="My work, with Sam’s tasks and what Sam can take next."></a><br>
<b>My work.</b> What is yours, and what is waiting for someone like you</td>
<td width="50%" valign="top"><a href="tour.md#all-work"><img src="screens/all-work.webp" alt="All work, with 22 tasks and filters."></a><br>
<b>All work.</b> Everything, with filters and export</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="tour.md#all-work"><img src="screens/calendar.webp" alt="The calendar with a row for each duty and a square for each task."></a><br>
<b>Calendar by duty.</b> The whole team’s week, late work first</td>
<td width="50%" valign="top"><a href="tour.md#all-work"><img src="screens/calendar-person.webp" alt="The calendar with a row for each person, and one for tasks nobody has taken."></a><br>
<b>Calendar by person.</b> Who has what, and what nobody has</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="tour.md#one-task"><img src="screens/task.webp" alt="An open task with its records and history."></a><br>
<b>One task.</b> What is wrong, what to do and who did what</td>
<td width="50%" valign="top"><a href="tour.md#order-progress"><img src="screens/orders.webp" alt="Order progress with four sales."></a><br>
<b>Order progress.</b> Every sale from parts to shipment</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="tour.md#connections"><img src="screens/connections.webp" alt="Connections with a card for each app."></a><br>
<b>Connections.</b> Is every app still sharing?</td>
<td width="50%" valign="top"><a href="tour.md#team"><img src="screens/team.webp" alt="Team with people, access and duties."></a><br>
<b>Team.</b> Who looks after what</td>
</tr>
</table>

<p align="center"><img src="screens/phones.webp" width="100%" alt="Three phones showing My work, an open task and Order progress."></p>

<p align="center"><a href="tour.md#a-helper-for-text"><img src="screens/ask-qwen.webp" width="440" alt="The Ask Qwen window with a short excerpt, a question and the button Ask locally."></a><br>
<b>Ask Qwen.</b> An optional helper for text that runs on your own computer</p>

[The tour](tour.md) walks through each page.

## How these pictures are made

A program draws the charts from the sample records, with the same rules that fill the task list. If a rule or a record changes, the pictures change with it. Nobody types a number into them.

The colors were checked for contrast and for the common kinds of color blindness, in light and in dark mode. Every chart also has its numbers as text. [Development](development.md#pictures-and-screenshots) explains how to draw them again.

**Next:** [take the tour](tour.md), or [try the sample](../README.md#try-it-in-two-minutes).
