# Requests and orders

How to ask for goods, turn the request into an order, follow it until it arrives and put mistakes right.

## Ask for goods

Open **Requisitions** and choose **New requisition**. Requesters, Buyers and Admins can do this.

1. Name a supplier if you know one. It can stay blank.
2. Set **Needed by** to the date you need the goods.
3. Add a line for each item. Choose an **Inventory SKU** to fill in the name, unit and price, or leave it as *Untracked item or service* and type your own.
4. Choose **Submit request**. It goes to **Approvals**.

Your request keeps its number, such as PR-1042, all the way through. Open it at any time to see who approved it and which order came from it.

You can edit a request after it was rejected, and withdraw one that you no longer need as long as nothing has been ordered.

### What production needs

If the [Production Demand Desk](connect-the-suite.md#production-demand-desk) shares its files with this app, a list called **Needed by production** appears at the top of the page. It shows each part, the sales order or forecast it is for, when it is needed and how much is still to be requested.

- Open a row and choose **Create requisition** to check it first.
- Choose **Request all** to make one request for each supplier and date.

Quantities are rounded up to the item's order multiple. The same need is never requested twice.

## Order goods

Orders start in one of three ways:

- From an approved request: open it and choose **Create purchase order**.
- From a [competitive quote](sourcing-and-contracts.md): the award writes the draft.
- From scratch: **Purchase orders → New purchase order**.

![A new purchase order with its supplier, delivery date and lines](../images/new-order.png)

| Field | What it does |
| --- | --- |
| Supplier | Start typing to find a saved one. A supplier that is [on hold](suppliers.md#qualify-new-suppliers) can't be ordered from. |
| Contract | Links the order to an agreement and counts it against the ceiling. |
| Supplier currency | Shown once [exchange rates](../reference/money.md#exchange-rates) are set up. You enter prices in the supplier's currency, and the rate is fixed when you save. |
| Expected delivery | Drives the overdue list, the scorecard and the stock forecast. |
| Cost center | Shown once you use [budgets](budgets-and-reports.md#budgets). |
| Planned receiving bin | Where the goods should go. The receiver can choose another. |
| Project, Notes / terms | Free text. Both are printed on the order. |

**Save draft** keeps it for later. **Submit for approval** sends it to the reviewers. If you approve your own work, **Place order** saves, submits, approves and issues it in one press, and each step is still recorded.

> [!NOTE]
> The app does not email the order. Use the printer button to print it or save a PDF, or give the supplier access to the [supplier portal](supplier-portal.md).

## Follow an order

Open an order to see how far it has come.

![An order with its progress, lines, reviews and deliveries](../images/order.png)

1. **Mark issued** once you have sent it.
2. **Mark in transit** when the supplier says that it has left. This is optional.
3. **Receive items** as deliveries come in. See [Receiving and quality](receiving-and-quality.md).

On **Receiving**, the filter **Overdue** shows what should have arrived already. **Overview** and **Control tower** bring the same orders to you.

## Put something right

| What happened | What to do |
| --- | --- |
| The draft is wrong | **Edit** it. |
| It was submitted too early | **Return to draft**. This clears its approvals. |
| It is no longer needed | **Cancel order**, as long as nothing was received and it has no bill. |
| The supplier can't send the rest | **Close short** on a partly received order. What has arrived becomes final and the total drops to match. This can't be undone. |
| The order was cancelled but you still need the goods | Open the request behind it and choose **Reopen request**. |
| A delivery was recorded by mistake | Open the order and choose **Undo** beside the receipt. The units leave stock and the order waits for them again. |
| A request was made in error | **Withdraw request**. The person who asked can do this, and so can a Buyer. |

> [!TIP]
> Undo works while the goods are untouched. If some were used, moved or counted since, correct the stock under **Inventory** instead.

## Lines that production does not use

Office supplies and tools are not part of a production plan. Tick **Not for production** on a line, or on the item itself, so that the Demand Desk leaves it out of its supply. To change it later, open the order and choose **Production use**.

## Bills

Vendor bills are recorded and paid in **Ledger**. Once the two apps share a folder, **Invoices** lists every bill for your orders, and each order shows its own. A chart shows how much falls due each week, so that you can keep the money ready.

![Invoices lists the bills Ledger holds, with what is unpaid, overdue and due soon, and what to pay each week](../images/bills.png)

| Status | What it means |
| --- | --- |
| Draft | Still being entered in Ledger. |
| Awaiting delivery | Ledger holds the payment until the goods are received here. |
| On hold | Ledger could not check the bill against the order. Look at it there. |
| To pay | Checked, and waiting to be paid. |
| Partly paid, Paid | How much of it has been paid. |
| Credited, Void | Settled by a credit, or cancelled in Ledger. |

An order with a bill can't be cancelled until the bill is voided in Ledger. Set this up under [Connect the suite](connect-the-suite.md#ledger).
