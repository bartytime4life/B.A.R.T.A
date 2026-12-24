# Is it right for you?

For the person who decides. What Purchasing Manager does, who it suits, how to try it without risk and how to tell after two weeks whether it helped. For a short version to pass on, take the [one-page brief](brief.pdf).

## The problem it solves

A truck brings 24 of the 40 brackets you ordered. Production needs to know what it can build. The buyer has to chase the other 16. Finance wonders why the bill says 40. In many small companies the answers are spread over a spreadsheet, an inbox and somebody's memory.

Purchasing Manager keeps one record of the whole path: who asked, who approved, what was ordered, what arrived, what it cost and what is still open. Everyone looks at the same order.

![A purchase moves from the need, to a request, an approval, an order, the delivery and the bill](images/purchase-flow.png)

## Who it suits

| A good fit | Look for something else |
| --- | --- |
| One person or a small team that buys goods, parts or services | Hundreds of users, or several companies in one system |
| You want approvals and spending limits that really hold | You need single sign-on, two-step sign-in or a certified security audit |
| You want your records on your own computer | You want a provider to host and run it for you |
| You make things, and one missing part can stop the line | You are looking for a bookkeeping program. In this suite, that is [Ledger](help/connect-the-suite.md#ledger) |
| You have a Windows PC that can stay on during working hours | You only have phones or tablets |

## See it for yourself in ten minutes

The [sample company](help/install.md#try-the-sample-company-first) is a made-up bike maker with nine people and a year of purchasing behind it. Nothing you do there is kept, so click on everything.

1. **Riley Brooks, who runs purchasing.** Start on **Overview**. What is late, what is short and what waits for a decision is on one page. Open the first line under **Needs attention**.
2. **Sam Okoye, who approves.** Open **Approvals**, look at an order and decide. If you wrote or submitted the order yourself, the button isn't even there.
3. **Jo Park, at the dock.** Open **Receiving** and book in only part of a delivery. The rest stays on the list.
4. **Casey Quinn, in finance.** Look at **Budgets** and **Invoices**. A bill for goods that haven't arrived waits.
5. **Avery Stone, a supplier.** This is all that a supplier sees: its own orders, and nothing else.

Change seats with the **Sample company** button at the top.

In a hurry? The [interactive walkthrough](Tour.html) shows one purchase on a single page, without installing anything. On GitHub, choose **Download raw file** and open it in your browser.

## Try it with your own work in two weeks

Pick one team and one kind of purchase. Keep your present way running beside it for the first week.

| When | What to do |
| --- | --- |
| **Day 1** | [Install it](help/install.md), load your suppliers and items [from a spreadsheet](help/getting-started.md#3-bring-in-your-lists) and add one person who approves. |
| **Week 1** | Enter every purchase of that team as it happens, beside the old way. |
| **Week 2** | Use only the app. Hold one short weekly review with [these questions](help/risk.md#half-an-hour-a-week). |
| **Last day** | Compare the figures below and decide. If the answer is no, [everything can be removed](help/uninstall.md), and you keep your records. |

### Follow one purchase closely

Take a real one that is likely to arrive in parts. With 40 brackets at $25 each it looks like this:

| Step | What you do | What you should see |
| --- | --- | --- |
| Order | Write an order for 40 brackets. | A draft of $1,000. Nothing is committed yet. |
| Approve | A second person approves it, then you issue it. | Each step with a name and a time. |
| Receive | Record the 24 that came. | **Partial**. Goods for $600 are here, $400 is still open. |
| Inspect | If the item needs checking, accept it under **Quality**. | Until then the brackets count as yours, but nobody can plan with them. |
| Follow up | Ask the supplier about the other 16. | The order stays on the list until they come or you close it short. |
| Bill | With Ledger connected, enter a bill for all 40. | **Awaiting delivery**. Ledger holds the payment until the rest is here. |

### Measure it

Write these down before you start, then again at the end, for the same team and the same kind of purchase:

| Measure | How to work it out | What it tells you |
| --- | --- | --- |
| Time to approve | The middle value of the time from submitting to the last approval | Where requests get stuck |
| Deliveries in parts | Orders that came in parts, out of all orders with a delivery | Which suppliers to talk to |
| Overdue without an owner | Late orders at the end of the week that nobody is looking after | Whether problems are seen in time |
| Time to answer "where is it?" | Ask three people about the same order | Whether everyone looks at the same record |

Agree beforehand how to count cancelled and resubmitted ones. We don't promise a figure, because every company starts from somewhere else.

## What it takes

| | |
| --- | --- |
| **A computer** | One PC with Windows 10 or 11. The app itself also runs on a Mac or on Linux, without the installer. |
| **Other devices** | Any current browser. Opening the app to them takes about an hour with someone technical. |
| **Setting up** | About 15 minutes for the installer, and another half an hour to connect the suite. |
| **People** | One person can do everything. In a team, you need at least one more who approves. |
| **Internet** | For the installation and for updates. The daily work runs without it. |
| **Money** | No subscription, license key or charge per person is built in. The price and terms are between you and whoever supplies it to you. |

## What stays yours

- **Your records** are in one file on your own PC. Every list can be saved as a spreadsheet, and the file itself is a standard SQLite database that other tools can open.
- **The way out** is written down. [Uninstall](help/uninstall.md) says what to delete and what to keep.
- **The code** is open to read. Your own IT people can check every claim in these pages.

## What to know before you say yes

- It is built for one team on one server.
- The screens are in English. The connected suite works in US dollars. On its own, the app offers 15 currencies and handles orders in others at the rate you enter.
- It doesn't email orders. You send them yourself, or the supplier sees them in the [portal](help/supplier-portal.md).
- Stock is counted in whole units.
- Text on the app's own pages has the contrast that the accessibility guideline WCAG asks for at level AA, and the charts can be read with the keyboard. The app as a whole has not had an accessibility audit.
- There is no two-step sign-in, and it has not had an outside security audit. [Security and privacy](help/security.md) lists what is protected and how.
- The installer isn't signed yet, so Windows asks before it runs. There is no uninstall button yet either, so removing it takes about ten minutes by hand.

---

**Planning a pilot?** Bring one example order, one delivery that went wrong and the names of the teams involved. [Talk to Barta AI Solutions LLC](https://bartaaisolutions.com/#contact) about fitting it to your site. Use made-up data for a first conversation.
