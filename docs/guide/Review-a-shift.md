# Review a shift

[Field guide](Home.md) / Operator help · [What the numbers mean](Metrics-and-reports.md)

**Start in Checks & feeds.** Confirm the site, examine the latest source records and note any missing inputs before trusting a total. Then open Overview. The **?** in the header opens a quick guide with the current feed count.

![Smoky Hill Cycles example overview with six findings, inbound progress, returns and four feeds](../images/overview.png)

## The first two minutes

1. **Find the issue.** In the fictional [demo](Client-demo.md), open **Bill needs a three-way review** in the queue. Read the proposed action and responsible role.
2. **Compare the line.** Select `PO-4002` line 1. Purchasing ordered 48 wheels at $87. Shipping recorded 36 and Purchasing posted 36. Ledger billed 42 at $98. Check delivery timing and authorized prices.
3. **Look back.** Open `MR-1002`. Demand changed from 48 to 60 after the order. The planner owns the additional need. Payables still needs evidence for the invoice.
4. **Hand off.** Share the affected identifiers privately. After the owner corrects and republishes the source, choose **Refresh**. Confirm the new revision and recheck coverage before closing the review.

![Order history in the fictional sample](../images/history.png)

## Choose a view

| Question | Where to look | What to confirm |
| --- | --- | --- |
| What should I look at first? | **Overview** → priority and role filters | A role is a suggested reviewer, not an approval |
| Is the receipt missing? | **Dock arrivals** → `AV-5003` | Check for a manual match in Shipping and an existing posting in Purchasing before receiving again |
| Which sale is affected? | **Outbound** → `SO-1002` → `DS-2002` → Sales order | Two lines can share a purchase or a forecast. Confirm the actual allocation |
| What changed after packing? | Second preview → `SH-8003` | Confirm the revised sale and pack before releasing goods |
| Was a cancelled departure billed? | **Outbound** → `SH-8004` | Review invoices, credits and reversals in Ledger |
| What happened to a return? | **Returns** → `SH-8005` or `SH-8006` | Check Desk acknowledgement or a vendor stock adjustment. Cancelled movements remain in Records |
| Did the original payment count twice? | **Orders** → `PAY-9001` → `PO-4001` → **Correction history** | Trace the voided $672 payment and its replacement `PAY-0001` through `VI-7001` |
| Which revision was published? | **Records** → record ID | Compare the last published version and the earlier one in the drawer |

## On a small screen

| Review the bill | Follow the sale | Inspect a return |
| --- | --- | --- |
| ![Bill discrepancy and linked order](../images/finding.png) | ![Dispatch evidence for the sale](../images/sale.png) | ![Customer return details](../images/return.png) |

These are Chrome touch simulations with sample data. The server listens only on the host computer. A phone on the same network cannot open the host’s loopback address.

**End of shift** · Save a [filtered queue](Metrics-and-reports.md) if needed. Record the owner, evidence IDs, unresolved question and next review time in your approved work system. Operations has no dismiss button or approval action.
