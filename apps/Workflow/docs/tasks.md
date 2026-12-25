# What creates a task

Workflow reads the records of the other apps and asks one question about each: does somebody have to do something next? If so, it adds a task. When the records show that it is done, the task finishes.

Nobody types these tasks in, and nobody has to tick them off. The exceptions are marked **You confirm**. Those are about something no app shares, so a person says when they are done.

**Find your duty:** [Buyer](#buyer) · [Purchase approver](#purchase-approver) · [Receiver](#receiver) · [Planner](#planner) · [Shipper](#shipper) · [Sales / requester](#sales--requester) · [Payables clerk](#payables-clerk) · [Payment approver](#payment-approver) · [Site admin](#site-admin) · [Sent by other apps](#sent-by-other-apps)

## Buyer

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Request parts** | Demand Desk needs parts, no purchase request or order names them, and the order has to go out within 14 days | A request or order names them, or the need is covered or cancelled | The day the order has to go out |
| **Review parts coverage** | The same, but Purchasing’s history is incomplete. If a purchase line names a different item, the task appears at once | The same | The same |
| **Create purchase order** | A purchase request is approved but not ordered | The request becomes an order | The day the order has to go out |
| **Submit draft order** | A purchase order is still a draft | It is submitted or cancelled | The day the order has to go out, or its delivery date |
| **Issue approved order** | An order has every approval it needs but was not issued to the vendor | It is issued or cancelled | The day the order has to go out, or its delivery date |
| **Check order approval and issue status** | An older Purchasing Manager, which does not say how many approvals an order needs, shares an order with at least one review | It is issued, rejected or cancelled | The day the order has to go out, or its delivery date |
| **Chase late delivery** | An order is past its date and units are still missing. Undamaged goods already at the dock count as arrived | Everything arrived, the date moved, or the order was closed or cancelled | The order’s due date |
| **Review the delivery balance** | The same, but some goods arrived damaged or the receipts are incomplete | The same | The same |
| **Decide what to do with damaged goods** | Goods arrived damaged and no return to the vendor covers them | All the damaged units went back, or **you confirm** what was agreed | None |
| **Order line lacks a production link** | An open order line does not say which requirement it is for | The line is linked, or marked as not for production | None |
| **Check stock for a cancelled vendor return** | A return left the dock and was then cancelled | It stays until someone closes it | None |

The day an order has to go out comes from Demand Desk’s plan. An order that is not linked to a planned need is due by its delivery date instead. A purchase request without a planned need has no due date, because Purchasing does not share one.

Demand Desk plans many weeks ahead. Needs further away than 14 days are not on the list yet, but they already count as open parts under **Order progress**. If somebody has taken a request and its date then moves later, the task stays.

## Purchase approver

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Review purchase request** | A purchase request waits for a decision. The task says how many approvals it has if it needs more than one | It is approved, rejected or withdrawn | The day the order has to go out |
| **Review purchase order** | An order waits for its first approval | Somebody approves or rejects it. Once it has every approval, the buyer gets the next task | The day the order has to go out, or its delivery date |
| **Give the next approval** | An order has an approval but needs another one, from a different person | The same | The same |
| **Review stock count** | A finished count in Purchasing differs from the records | The count is approved or rejected | None |

## Receiver

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Match a dock arrival** | Goods arrived for an order and no receipt in Purchasing matches them | A posted receipt is linked to the arrival | Two days after they arrived |
| **Take returned goods out of stock** | Goods went back to a vendor | **You confirm** that stock is right in Purchasing | None |
| **Arrival and receipt differ** | The receipt shows more than arrived, or less than the undamaged goods | The numbers agree | None |
| **Closed order quantity differs** | A finished order shows a different quantity received than ordered or receipted | The numbers agree, or someone closes it with the reason | None |
| **Review return links** | A return does not match the shipment, item or order it names | The records agree | None |

## Planner

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Build finished goods** | Demand Desk has units left to build for a sale or a forecast, and they should be started within 14 days | The stock covers the demand, or it is cancelled | The day the build should start |
| **Find room in the production plan** | Units for a sale do not fit in Demand Desk’s plan, or engineering holds the product | Demand Desk has a place for them, or enough stock | The day the build should start, or the sale’s due date if no part of it is planned |
| **Review customer return** | A customer sent goods back and Demand Desk has not counted them | Demand Desk counts the return | The day they came back |
| **Requirement changed after ordering** | A need changed after its order went out | The quantity matches again, or someone closes it with the reason | None |

## Shipper

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Pack and ship sale** | A confirmed sale has units left to pack. It says **Parts still open** if some of its parts are not covered yet | Everything is packed, or the sale is fulfilled or cancelled | The sale’s due date |
| **Review the fulfillment decision** | The same, but goods came back or a shipment was cancelled | The same | The same |
| **Send packed shipment** | A shipment is packed and still at the dock | It is shipped or cancelled | The earliest due date in it |
| **Review packed goods before pickup** | A packed shipment no longer matches its sale, for example because the sale was reduced | The shipment and the sale agree | None |
| **Shipment exceeds demand** | More units left than were sold, after counted returns | The numbers agree | None |

## Sales / requester

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Check the delivery promise** | An order from Sales is due and not complete, has shipped only in part, or has a shipment problem | Everything has shipped, or **you confirm** what the customer was told | The order’s earliest due date |
| **Confirm the customer’s return decision** | A customer return was counted | **You confirm** whether the customer wants a replacement or a credit | None |

These come from the list that Sales keeps in the shared folder:

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Send SO-… to Demand Desk** | An order is confirmed in Sales and has not been sent | It is sent or cancelled | The order’s due date |
| **Finish sending SO-… to Demand Desk** | Sending an order was interrupted | The same | The same |

An older Sales does not keep that list. [A Sales export](setup.md#add-a-sales-export) gives you these instead:

| Task | Appears when | Finishes when |
| --- | --- | --- |
| **Check booking for SO-…** | An order is confirmed in Sales and has not been sent to Demand Desk | The order is sent and appears in Demand Desk, it is cancelled, or **you confirm** |
| **Review handoff for SO-…** | Sending an order was interrupted, or Sales flags it for review | The same |
| **Check an older Sales confirmation** | The export says confirmed, but Demand Desk already has the order | The same. A fresh export usually settles it |

## Payables clerk

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Check the receipt for an unlinked bill** | Goods were received and no bill in Ledger names that order line | A bill is linked | Ten days after they were received |
| **Review a vendor bill on hold** | Ledger marks a bill as on hold | The hold is lifted | The bill’s due date |
| **Reconcile bill and payment evidence** | The bill’s amounts, status and payments do not add up | They agree | The bill’s due date |
| **Bill needs a three-way review** | A bill differs from what was ordered and received. See [the limits](#how-much-difference-is-allowed) | The records agree | None |
| **Bill lacks a known order** | A shared bill names no order, or one that does not exist | The bill is linked | None |
| **Invoice the shipment** | A sale shipped and Ledger says there are units left to invoice. High priority after five days | Everything on it is invoiced, or somebody closed the shipment in Ledger with a reason | Five days after it shipped |
| **Verify customer billing** | A sale shipped and Ledger does not say whether it was invoiced | **You confirm** that the customer was billed, or Ledger says it is settled | Five days after it shipped |
| **Check the customer credit decision** | A customer sent goods back | **You confirm** what was decided about the credit | Five days after they came back |
| **Check the vendor’s credit** | Goods went back to a vendor | **You confirm** that the credit is in Ledger, or that a replacement is coming | None |
| **Check billing for a cancelled shipment** | A shipment left and was then cancelled | It stays until someone closes it | None |
| **Check credits for a cancelled return** | A customer return was recorded and then cancelled | It stays until someone closes it | None |

Customer invoices and credits are private to Ledger. Since December 2026 Ledger does say, for each shipment, whether it still needs an invoice. That takes **Settings → Shipping & Receiving → Share customers and read shipments** in Ledger. Without it, Workflow asks you.

These come from Ledger’s summary of its own books, which it shares after somebody chooses **Read orders** there. They can also come from a report that [Operations](operations.md) saved with extra evidence for the same day:

| Task | Appears when | Finishes when |
| --- | --- | --- |
| **Payables control differs from unpaid bills** | The payables account and the unpaid bills have different totals | They agree |
| **Stock value differs from the books** | Purchasing’s stock, at its item costs, and the inventory account differ by more than both 1% and $5 | The difference is within that limit |
| **Inventory control differs from stock valuation** | The extra evidence shows the two differ | A later report shows they agree |
| **Sale shipment has no invoice** | The same as **Invoice the shipment**, for a sale that shipped before you began to use Workflow | It is invoiced or closed in Ledger |

## Payment approver

| Task | Appears when | Finishes when | Due |
| --- | --- | --- | --- |
| **Review the vendor bill match** | A bill is matched and waits for approval | It is approved | The bill’s due date |
| **Verify the vendor bill balance** | An approved bill is not fully paid | It is paid | The bill’s due date |
| **Check recorded payments** | Payments were recorded for a bill that is not approved, or they add up to more than the bill | The records agree | None |
| **Refresh bill and payment history** | The bill and its payments show different amounts, for example after a payment was voided | The records agree | None |

## Site admin

| Task | Appears when | Finishes when |
| --- | --- | --- |
| **Outbox failed verification** | An app’s shared files are damaged or incomplete. The task names the app | The files are complete again |
| **Shipping feed unavailable**, or another app’s name | An app has not shared any files | It shares files. If you do not use that app, close the task and say so. It stays closed |
| **Check receipt coverage**, **Check shipment coverage** | An app shares some records, but not the ones needed to follow deliveries | The missing records are shared |
| **Repair the list of waiting orders** | The list that Sales keeps in the shared folder cannot be read | Sales has written it again |
| **Replace the Sales export** | The Sales export cannot be read | A correct export is in place |
| **Unknown vendor**, **Inactive item** and similar | A record names a vendor, item or account that does not exist or is no longer active | The record or the list is corrected |
| **Identifier collision**, **Currency differs**, **Unit differs** | Two apps disagree about a number, a currency or a unit | The records agree |
| **Requester and approver IDs coincide** | The same person requested a purchase and approved its payment | Someone reviews it and closes it with the reason |
| **Sole-operator mode observed** | A record was approved by one person working alone | The same |

## Sent by other apps

Maintenance, Compliance & Safety, and Training keep their records to themselves and [send a task](suite.md#tasks-from-other-apps) when there is something to do. Workflow cannot look at the records behind these tasks, so it treats them like tasks you typed in.

| Task | Comes from | For | Finishes when |
| --- | --- | --- | --- |
| **WO-0001 / Investigate coolant leak** | Maintenance, when somebody sends a work order to another department | The duty that fits the department | Somebody selects **Mark done** |
| **Review stock / BRG-22** | Maintenance, when a spare part runs low and somebody asks for a review | **Buyer** | The same |
| **Review safety record CS-0001** | Compliance & Safety, when somebody sends a record | **Site admin** | The same. The record there has to be closed separately |
| **Training #1 · Lift truck evaluation** | Training, by itself, and again 30 days before each renewal | **Site admin**, or [another duty](setup.md#let-other-apps-send-tasks) | The learner passes. Marking it done by hand does not count as a pass |

## Good to know

### Which tasks come first

Late tasks are first, then **High priority**, then the earliest due date. High priority marks trouble that gets worse with time, such as a late delivery, a bill that does not match, packed goods that should not leave, or damaged files.

### How much difference is allowed

A bill is flagged when its unit price is off by more than 1% **and** more than $5, when it bills more units than were ordered or received, or when the vendor or order line is wrong. Smaller price differences are ignored. Partial bills are fine.

### Old shipments do not flood the list

Billing, customer credit and damaged goods tasks only cover goods that moved from 30 days before you connected the apps. **Connections** shows the exact date.

### What Workflow cannot see

Some facts are not shared by any app, so no task can be based on them: what is on customer invoices, credits, finished stock on the shelf, and builds that only refill safety stock. Workflow says so instead of guessing.

### The same facts, one task

Workflow combines its own rules with [the Operations checks](operations.md). When both notice the same thing, you see one task.

**Next:** [follow a task from start to finish](user-guide.md#work-on-a-task), or see [how it works](how-it-works.md).
