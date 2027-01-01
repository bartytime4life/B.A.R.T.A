# Make payday

See whether there is enough for the next payroll, and what could close the gap when there isn't.

![Make payday with a gap to close. Two moves are ticked, and the bar shows how much of the gap they cover](../images/app/make-payday.webp)

## Check a payday

1. Open **Make payday**.
2. Check the **Payday**, and enter the whole cost of the payroll under **Payroll and its taxes**. If you post payrolls from the Payroll app, Ledger fills in both. To get the real figures with nothing to type, [post the approved payroll](journal.md#post-a-payday-from-payroll) from Payroll's file before its payday: Ledger then shows that payday and what it costs. Otherwise it suggests both from the last payrolls, and you change them to match this one.
3. Read the line at the top. It says whether that day is covered, and by how much.
4. Tick the moves you would make, or choose **Take the fewest moves**. **Open** shows the invoice, bill, order or shipment behind a move.
5. Choose **Copy the jobs** to send the work to other people. The list leaves out your balance and the payroll.

Nothing here changes your books. Ledger forgets what you typed and ticked when you close or reload the page.

## What it counts

| Line | What is in it |
| --- | --- |
| **In the bank and cash accounts today** | Your cash accounts, counting entries dated through today |
| **Due in from customers who pay on time** | Invoices due by payday, from customers whose usual habit gets the money here by then. A customer needs at least three paid invoices to have a habit |
| **Bills due by payday** | What is left on those bills, and on any already late |
| **Orders to pay for by payday** | Orders to vendors that you haven't been billed for, when the delivery date plus their terms falls by payday |

Cards, loans, sales tax and anything you haven't entered aren't counted.

## The moves

| Move | When it appears |
| --- | --- |
| Send a packed order | Shipping & Receiving has it packed, and the customer's terms bring the money in by payday |
| Invoice a shipment | It left without a full invoice, and the same is true of the terms |
| Call a customer | An invoice is late, or due by payday from someone who usually pays late |
| Ask a vendor to wait | A bill falls due between today and payday. Ledger doesn't suggest it for a bill that is already late |
| Ask for an order later | It hasn't arrived, and it would have to be paid for by payday. Check in Demand Desk first that no promised build needs it |

An invoice more than 60 days late is listed last, and **Take the fewest moves** leaves it out. It also uses your own money before it asks a vendor for a favor, when either would do.

Packed orders and shipments that can't count for this payday are in a list of their own, with the reason: the money would come too late, the price or terms are missing, or the sale changed and Shipping & Receiving won't let the order leave. They are still worth doing today.

> [!IMPORTANT]
> A ticked move is a plan, not money. Customers and vendors still have to do their part, so check your bank before you pay anyone.

## With the other apps

Without them, the page works from your invoices, bills and cash. Orders need [Purchasing Manager connected](orders-and-shipments.md), and packed orders and shipments need Shipping & Receiving. The page says which one it can't see.
