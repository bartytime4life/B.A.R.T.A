# A tour of Workflow

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/facts-dark.svg">
  <img src="art/facts-light.svg" width="100%" alt="Six business apps read and none of them changed. Five minutes between checks. One file holds every account, task and note. No cloud accounts, packages or trackers.">
</picture></p>

Every picture here shows the built-in sample, a made-up bicycle maker called Smoky Hill Cycles on December 22, 2026. The company and the people are fictional. The pages and the rules are real, and you can open them yourself with [the two-minute sample](../README.md#try-it-in-two-minutes).

To show it to somebody who is not at a computer, print the [one-page summary](workflow-brief.pdf).

## One task in 40 seconds

<p><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="screens/my-work.webp">
  <img src="screens/walkthrough.webp" width="100%" alt="A short silent film of Workflow. Sam takes the task for a late delivery and writes a note. At noon the wheels arrive and are booked in with Purchasing. The task finishes by itself, the order shows what comes next, and a calendar shows the whole week.">
</picture></p>

| Time | What happens |
| --- | --- |
| 8:40 | Twelve wheels are four days late, and nobody is on it. Sam takes the task. |
| 8:55 | The vendor promises the wheels for noon. Sam writes that down, so everyone knows. |
| 12:10 | The wheels arrive. Lee books them in with Purchasing, as always. |
| 12:14 | Workflow reads the new receipt and finishes the task. Nobody ticks a box. |
| 12:15 | The order shows what comes next for the customer. |
| 12:16 | The calendar shows the whole week, for everyone. |

Would you rather click through it? [Follow the missing wheels](late-delivery.html) tells the same story step by step. On GitHub, choose **Download raw file**, then open the saved file in your browser. It needs no installation and no internet. The [customer demo kit](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip) has it too, together with an example of every other app in the suite.

## The morning problem

It is 8:40 on a Tuesday. Thirty trail bikes are due next week. Twelve wheels are four days late. Eight frames have been at the dock since Friday, and nobody has booked them in. A vendor has billed for 42 wheels and sent 36.

Each of these facts is in an app somewhere. Nobody has all of them. This is what Workflow makes of them:

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/morning-dark.svg">
  <img src="art/morning-light.svg" width="100%" alt="A calendar with one square for each of 22 tasks, in rows by duty. Five are late, seven are due within a week, four are due later and six have no date. The payables clerk has the most, with nine.">
</picture></p>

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

Nobody had to call a meeting or keep a spreadsheet to get this list.

## My work

![The My work page with six numbered marks. The list below explains each one.](screens/my-work-guide.webp)

This is what Sam sees first. Sam buys parts and helps out at the dock.

1. **Team counts.** What is late, what is due this week and what nobody has taken. Select one to see the list.
2. **Help, Refresh and New task.** Refresh checks the other apps right away. New task adds a job that no app knows about.
3. **Assigned to me.** What Sam has taken or been given, late ones first.
4. **Labels.** How late it is, which record it is about, whose duty it is and whether it is blocked.
5. **Ready for someone with your duties.** Jobs for a buyer or receiver that nobody has yet.
6. **Take.** One click, and the team knows Sam is on it.

## One task

![An open task called Chase late delivery. It is four days late and blocked. It shows what to do, the reason it is blocked, the linked records, and a history with two notes from Sam.](screens/task.webp)

A task explains itself. It says what is wrong, what to check first, which records are behind it and where to do the work. Notes and hand-overs stay with it, so the next person does not start from zero.

Here Sam has called the vendor and marked the task **Blocked**, with the reason in plain sight.

## All work

![The All work page with 22 open tasks, filter buttons for late, due soon, nobody yet, blocked, problems, unavailable and finished, a duty menu, a search box, a switch between list and calendar and an Export CSV button.](screens/all-work.webp)

A manager’s view. Filter by what is late, what is blocked or what nobody has. Narrow it to one duty, or search for a vendor, a person or a record number. **Export CSV** saves exactly what is on the screen for a meeting or a spreadsheet.

Select **Calendar**, and the same tasks line up by day. Every square is one task. Point at it to read what it is, or select it to open it.

![The same 22 tasks as a calendar, with one row for each duty. Five red squares are late, seven orange ones are due within a week, four green ones later and six gray ones have no date. A small card describes the task for sale DS-2002.](screens/calendar.webp)

Select **Person** to see who has what, and what nobody has taken:

![The calendar with one row for each person. Nobody has taken 16 of the 22 tasks. One of the two tasks that Sam has carries a dark ring, because it is blocked.](screens/calendar-person.webp)

## Order progress

![The Order progress page. Four sales, each with bars for parts requested, parts ordered, parts received and units shipped, and a status label.](screens/orders.webp)

Every sale from Demand Desk, with four bars from “parts requested” to “shipped”. Select one to see the whole story:

![Sale DS-2002 for 30 trail bikes. 10 have shipped, 2 are packed and 18 are left to pack. Below that are the tasks that come next.](screens/order.webp)

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/trace-dark.svg">
  <img src="art/trace-light.svg" width="100%" alt="Sale DS-2002 for 30 bikes: 10 shipped, 2 packed and 18 left. Lines join ten records in four apps to the seven open tasks that depend on them.">
</picture></p>

<details>
<summary>The ten records and seven tasks as tables</summary>

| Record | What it is | App |
| --- | --- | --- |
| DS-2002 | The sale, 30 × TRAIL-29 | Demand Desk |
| MR-1002 | Parts needed, 60 × WHEEL-29 | Demand Desk |
| PR-3002 | Purchase request, 48 × WHEEL-29 | Purchasing |
| PO-4002 | Purchase order, 48 × WHEEL-29 | Purchasing |
| AV-5002 | Arrival, 36 × WHEEL-29 | Shipping |
| GR-6002 | Receipt, 36 × WHEEL-29 | Purchasing |
| VI-7002 | Vendor bill | Ledger |
| SH-8001 | Delivered, 6 × TRAIL-29 | Shipping |
| SH-8002 | Shipped, 4 × TRAIL-29 | Shipping |
| SH-8003 | Packed, 2 × TRAIL-29 | Shipping |

| Next step | For | When |
| --- | --- | --- |
| Chase late delivery (PO-4002) | Buyer | 4 days late |
| Requirement changed after ordering (MR-1002) | Planner | No date |
| Bill needs a three-way review (PO-4002) | Payables clerk | High priority |
| Verify customer billing (SH-8001) | Payables clerk | Due Dec 26 |
| Verify customer billing (SH-8002) | Payables clerk | Due Dec 27 |
| Send packed shipment (SH-8003) | Shipper | Due Dec 30 |
| Pack and ship sale (DS-2002) | Shipper | Due Dec 30 |

</details>

When a customer asks “where is my order?”, the answer is one page, not four phone calls.

## Problems worth money

Workflow runs the same checks as [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) on every record the apps share. When two apps disagree, the disagreement becomes a task.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/bill-dark.svg">
  <img src="art/bill-light.svg" width="100%" alt="48 wheels were ordered at $87 each and 36 arrived, worth $3,132. The vendor billed 42 wheels at $98, which is $4,116. Six wheels that never arrived add $522 and the higher price adds $462.">
</picture></p>

<details>
<summary>The same numbers as a table</summary>

| Step | Wheels | Price each | Amount |
| --- | ---: | ---: | ---: |
| Arrived, at the agreed price | 36 | $87 | $3,132 |
| Billed but not received | 6 | $87 | + $522 |
| Billed above the agreed price | 42 | $11 more | + $462 |
| **What the bill says** | **42** | **$98** | **$4,116** |

</details>

Workflow does not decide who is right. It makes sure somebody looks, with the numbers in front of them.

## Connections

![The Connections page with a card for each of the six other apps. Most say Files verified. Sales says No files, because the sample has no order export.](screens/connections.webp)

Shows whether every app is still sharing. If one stops, its tasks stay on the list and say **Cannot be checked now**. You are never shown an empty list because something broke.

## Team

![The Team page with six people, their access and their duties.](screens/team.webp)

Managers add people, choose what each one may do and pick their duties. Duties decide what lands on someone’s **My work** page. They give no rights in the other apps, so nobody can approve a purchase just because Workflow shows them the task.

## More than orders

Machines break, inspections come due and certificates run out. Maintenance, Compliance & Safety, and Continuing Education & Training can [send their tasks here](suite.md#tasks-from-other-apps) too. They then stand in the same list as the late wheels, so nobody has to look in four places.

## A helper for text

The button at the bottom right opens [Ask Qwen](user-guide.md#ask-qwen), an optional assistant. It turns a long note into a checklist or drafts a message to a vendor. It runs on your own computer, sees only the text you give it and changes nothing.

## On a phone

<p align="center"><img src="screens/phones.webp" width="100%" alt="Three phones showing My work, an open task and Order progress."></p>

The receiver at the dock and the shipper with a pallet jack get the same list in their pocket. The team needs [a private address on your network](setup.md#share-it-with-the-team) for this. There is no app to install.

## What it takes

| You need | Details |
| --- | --- |
| One computer | Windows or Linux, switched on while people work |
| A browser | Any current one, on a computer or a phone |
| The other apps | As many or as few as you use. Workflow also works alone for tasks you type in |
| An internet connection | Only to download it. After that it works without one |

**Next:** [install it](install.md), or read [questions and answers](faq.md).
