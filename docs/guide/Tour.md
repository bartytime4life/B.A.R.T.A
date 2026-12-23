# A buyer’s walkthrough

**The question for a pilot** — Can a buyer, a receiver and a finance lead explain the same purchase without reconciling three spreadsheets?

[Download the interactive walkthrough](../Tour.html) and open the saved HTML file in a browser. It contains only the example below and synthetic demand. In GitHub’s file viewer, choose **Download raw file**. For the actual product, use [the isolated demo](../../README.md#try-it-without-connecting-a-business-database).

![Overview with fictional purchasing records](../media/overview.png)

## Start with an exception

Ask the buyer to open an overdue order on **Overview**. Have them identify the supplier, promised date and open quantity. The dashboard is the starting point. The order and its receipts explain what happened.

## Follow 40 brackets

Use an example quote of $25 per unit, before freight or tax. For a focused demonstration, use a new order in a **Just me** demo workspace. To demonstrate separation of duties instead, use a second Approver in a different browser profile.

| Step | What to demonstrate | What the client should verify |
| --- | --- | --- |
| Buy | In **Purchase orders**, create an order for 40 brackets at $25 each. Use a stocked SKU if demonstrating inventory. | The draft totals $1,000. A draft alone does not add incoming stock. |
| Authorize | Submit, review and issue, or use **Place order** as a solo Admin. | Activity identifies who took each step. |
| Receive | Open the issued order, choose **Receive items**, enter 24 and record the receipt. | The order is partial. $600 of goods arrived and $400 remains open. |
| Inspect | If inspection is enabled, open **Quality** and check the accepted quantity. | Quarantined units are physically present but unavailable for planning. |
| Follow up | Ask the supplier when the other 16 units will ship. | A partial delivery stays visible until resolved. Close short only when the balance will never arrive. |

![PO-1001 for 40 brackets showing 24 received and the Partial status](../media/partial.png)

*Example from a test site. PO-1001 still shows the original $1,000 commitment. Receipt GR-1002 records 24 units in MAIN/GENERAL.*

**Finance handoff** — In a separate, connected test site, compare the receipt against a bill for 40 in Ledger. Look for **Awaiting delivery** in Purchasing. A demo workspace cannot read a live Ledger feed.

## Show the management view

![Executive dashboard with fictional inbound exposure, delivery performance and response queues](../../executive-dashboard-demo.png)

Ask which supplier has the most value outstanding. Open the relevant case, identify its owner and agree on a deadline. Exposure is the value at risk under the displayed filters. It is neither a loss estimate nor promised savings.

## Decide whether to expand

Take a baseline before the pilot. Use the same period, team and order types for the follow-up.

| Measure | Calculation | Decision |
| --- | --- | --- |
| Approval time | Median time between submission and final approval for approved orders | Where do requests wait? |
| Partial deliveries | Orders with a partial receipt divided by orders with any receipt | Which suppliers need follow-up? |
| Unresolved issues | Count cases still open past their deadline at week end | Which queue needs another owner? |

These are suggested pilot measures. No client outcomes are assumed. Agree on how to handle cancellations, resubmissions and missing dates before comparing results.

[Install a pilot](Install.md) · [Connect a test site](Suite.md) · [Explore planning](Planning.md)

---

**Planning a pilot?** Bring one example order, one receiving exception and the names of the teams involved. [Talk to Barta AI Solutions LLC](https://bartaaisolutions.com/#contact) about fitting the workflow to your site. Use fictional data for an initial conversation.
