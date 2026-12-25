# Demo and pilot plan

<p align="center"><a href="Operations-brief.pdf"><img src="assets/crates.png" alt="The dock counted 36. The bill says 42. Three stacks of crates for sample order PO-4002 show 48 wheels ordered, 36 received and 42 billed. The top crate on the billed stack is red: 6 wheels nobody received." width="860"></a></p>

Show Operations to your team in five minutes with made-up records. Then try it on a copy of your own. Neither one changes anything in your apps.

[The two-page brief](#the-two-page-brief) · [Before you start](#before-you-start) · [The five-minute demo](#the-five-minute-demo) · [Questions people ask](#questions-people-ask) · [Try it on your own orders](#try-it-on-your-own-orders) · [Decide](#decide)

## The two-page brief

<a href="Operations-brief.pdf"><img src="assets/brief.png" alt="The two pages of the brief. The first follows one bill for 42 wheels when 36 arrived and works out the $984 to question. The second shows the shift overview, what Operations catches, what it takes and what is good to know." width="860"></a>

**[Open the brief](Operations-brief.pdf)** (PDF, two letter pages) to print it or send it ahead of a meeting. It follows one bill, then shows the review, what it needs and where it stops. All of it is sample data.

## Before you start

1. [Start the sample](install.md#try-the-sample) on any Windows or Linux PC, with **Demo.cmd** or `node server.mjs --demo`. The label at the top right reads **Sample data**.
2. Does that PC already run Operations with your own records? Give the sample its own address with `node server.mjs --demo --port 4351`, and close every window with real records before you share your screen.
3. For a room without internet, or a PC where you may not install anything, [make the single-file samples](tour.md#a-second-sample-a-sale-cut-after-packing) beforehand and bring them along.

## The five-minute demo

| Minute | Do this | Then ask |
| --- | --- | --- |
| **1. What needs a look?** | Stay on **Overview**. Point at the six items in the review queue, then set the role filter to **Payables clerk**. | Where would you look for these today? |
| **2. One bill** | Open **Bill needs a three-way review** and read the first lines aloud. 42 billed, 48 ordered and 36 received, at $98.00 against $87.00. | The bill is $60 less than the order. Would we have paid it? |
| **3. What changed** | Select the linked order line, then **MR-1002**. The need rose from 48 to 60 the day after the order went out. | Who would have told the buyer? |
| **4. What can leave** | Open **Outbound** and search for **DS-2002**. 30 sold, 10 shipped, 2 packed and 18 remaining. | What would you tell the customer right now? |
| **5. How sure are we?** | Open **Checks & feeds**. All four apps are verified. One check reads **Unavailable** and says why. | What would you still check by hand? |

Stop on that last question. It shows where people are needed, which is a better ending than a perfect screen.

**With a dock team,** open the second sample, `Operations-Pickup-Review.html`, and search **Outbound** for **SH-8003**. The sale was cut after packing, and one packed bike should not go.

**With more time,** follow the [two-minute review](tour.md#try-it-yourself-a-two-minute-review). It adds returns, a cancelled shipment and a voided payment.

## Questions people ask

**Is $984 what we would save?**
No. It is the amount to question. A later delivery, a credit or an agreed price could explain all of it. Someone still has to ask.

**Does it stop the payment?**
No. It points the bill out. It cannot approve, block or change anything in Ledger.

**Do we need all the apps?**
Two can be enough. Purchasing and Ledger together run 9 of the checks. [What each combination gives you](suite.md#start-with-the-apps-you-have)

**Who can see it?**
Only someone at that PC. There is no sign-in and no access from other devices. [Security and privacy](security.md)

**What if the list is empty?**
Look at **Checks & feeds** first. A short list is good news only if the records were there to check.

More answers are in [questions before you choose](faq.md).

## Try it on your own orders

A small trial answers two questions. Are the facts right, and does the list help? Your apps need to be [sharing their records](connect.md) already, and you need two or three people who know the orders.

1. **Pick one question.** For example, which bills should we have questioned last month?
2. **Choose 10 to 20 finished orders** that you know well. Include a few that went wrong, and tell the people who handled them.
3. **Work on a copy.** Copy `site.json` and the whole `outbox` folder to another local folder and [open that copy](connect.md#try-it-on-a-copy-first). It holds real business records, so keep it on that PC.
4. **Look up each order both ways.** Find its delivery, its bill and its latest change in the apps, as you do today. Then find them in Operations. Take turns with which way goes first, so neither has a head start.
5. **Go through the review queue together.** For each item, agree on whether it is real, who owns it and what happens next.
6. **Write down what it could not see.** Note the checks that could not run, the feeds that were late and the records with no link.

| Write down | How to count it |
| --- | --- |
| **Time to find the records** | Minutes for each order, both ways. Compare the middle values |
| **Agreement with the apps** | Orders where every number, quantity and price matches, out of the orders checked |
| **Real items** | Items your team confirms, out of the items reviewed |
| **Clear next step** | Items with a named owner and a next step, out of the items reviewed |
| **Blind spots** | Checks that could not run, late or missing feeds, and records with no link |

Write the counts, not only a percentage. "8 of 10 orders" tells you more than "80%".

## Decide

| Go ahead when | Wait or stop when |
| --- | --- |
| Every order agrees with the apps, or you can explain the difference | A difference is left that nobody can explain |
| The queue held things your team wanted to know | An app you rely on cannot share its records yet |
| Someone will look at it every working day | Nobody has time to act on the list |

A trial this small cannot tell you what you would save in a year. It can tell you whether the facts are right and whether your people would use them.

Afterwards, delete the copy. Nothing else was changed. To go live, [connect your site](connect.md). For help with a trial, contact [Barta AI Solutions](https://bartaaisolutions.com).

**Next:** [install Operations](install.md) or [take the full tour](tour.md).
