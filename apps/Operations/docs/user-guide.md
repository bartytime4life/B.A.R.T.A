# Review a shift

This is the user guide, for anyone who works with the review: shift leads, buyers, receivers, shippers and the people who pay the bills. The same help is inside the app, under **?**.

[Start your shift](#start-your-shift) · [The six screens](#the-six-screens) · [Work through an item](#work-through-an-item) · [Read the numbers](#read-the-numbers) · [Labels](#what-the-labels-mean) · [Follow an order](#follow-an-order) · [Bills and payments](#check-a-bill-and-its-payments) · [Returns](#review-a-return) · [Export](#export-a-review) · [Hand over](#hand-over-at-the-end-of-the-shift)

## Start your shift

1. Open Operations and look at the top right. **Local site** means your own records. **Sample data** means the built-in demo.
2. Select **Refresh** if the page was already open. Operations does not refresh by itself.
3. In **Overview**, filter the queue by your role.
4. Work from the top. High items come first.
5. Glance at **Source feeds**. If an app is not **Verified**, some checks could not run.

> [!NOTE]
> Nothing you do here changes a record. Operations has no approve, edit or dismiss button.

## The six screens

| Screen | Use it to |
| --- | --- |
| **Overview** | See what needs attention, who should look and how far purchase orders have come |
| **Orders** | Compare what was ordered, docked, posted and billed on every purchase order line |
| **Outbound** | See what was sold, packed and shipped, and what is left to pack |
| **Returns** | Follow goods coming back from customers or going back to vendors |
| **Records** | Look up any shared document and compare its versions |
| **Checks & feeds** | See which files were accepted and what each check could cover |

[See them all in the product tour](tour.md).

## Work through an item

<p><img src="assets/screen-finding.png" alt="An open item with its priority, the figures that disagree, a next action, the source records, the linked order line and the check's coverage" width="760"></p>

1. **Read the sentence at the top.** It holds the figures that disagree.
2. **Read Next action.** It names the first thing to check and the app to check it in.
3. **Open the source records.** Each number, such as `PO-4002`, opens that record and its history.
4. **Look at Check coverage.** It says what this check could not see.
5. **Fix it in the app that owns the record.** Then come back and select **Refresh**.

The item leaves the list when the records agree. [Three reminders stay longer](checks.md#when-an-item-goes-away) because the proof is not shared.

The code beside the title, such as `R07`, is the check that raised the item. [The 23 checks](checks.md) explains each one.

## Read the numbers

[Metrics and reports](reports.md) has the sums behind these figures.

### An order line

| Figure | What it counts | From |
| --- | --- | --- |
| **Ordered** | Units on the purchase order line | Purchasing |
| **Docked** | Units recorded at the dock, damaged ones included | Shipping & Receiving |
| **Posted** | Units on linked receipts that have not been reversed | Purchasing |
| **Billed** | Units on active vendor bills. Orange when it is more than you received | Ledger |

These are four separate counts of the same goods. Never add them together. The line's own received total can be higher than **Posted** when older receipts were not shared line by line.

### A sale

<p><img src="assets/screen-sale.png" alt="Sale DS-2002 with 30 sold, 2 packed, 10 shipped and 18 remaining, a note that Demand Desk has yet to count 4 of the shipped units, and links to the Sales order, the shipments and the wheel order." width="760"></p>

| Figure | What it counts | From |
| --- | --- | --- |
| **Sold** | Units on the confirmed sale | Demand Desk |
| **Packed** | Units packed and still here | Shipping & Receiving |
| **Shipped** | Every unit that has left, before returns | Shipping & Receiving |
| **Remaining** | What is left to pack, with each departure taken off once | Worked out here |

**Remaining** is a planning estimate. Confirm the destination, the quantity and any replacement in Shipping & Receiving before you act. [See the sum behind it](gallery.md#what-is-left-to-ship).

### The four tiles

| Tile | What it shows |
| --- | --- |
| **Open requirements** | Material needs still open in Demand Desk, after stock and incoming orders. Do not take stock off again. |
| **Active orders** | Purchase orders that are issued, on the way or partly received |
| **Dock arrivals** | Deliveries with no shared link to a receipt |
| **Open bill balance** | Shared vendor bills, less payments and credits. Disputed bills count. Drafts, voids and bills that Ledger does not share are left out. |

### A dash is not a zero

A zero was counted. A dash means the evidence is missing, or two records conflict and a figure would mislead you.

## What the labels mean

| Label | Meaning |
| --- | --- |
| **Verified** | Every file from this app passed its checks. They can still be out of date. |
| **No feed** | This app has shared nothing with this site. |
| **Rejected** | A file failed its checks, so nothing from this app is used. The others still work. |
| **Checked** | The check had everything it needs. |
| **Partial** | The check ran, with a limit it spells out. It can still raise items. |
| **Unavailable** | A record the check needs is not shared, so it did not run. |
| **Awaiting Desk** | Goods are back at the dock, and Demand Desk has not reviewed the return. |
| **Acknowledged** | Demand Desk has counted the return. |
| **Sent to vendor** | Goods went back to the vendor against the original arrival. |
| **Check links** | The return does not match its shipment, item, sale or quantity. |
| **Limited evidence** | Judging this return needs a feed that is not available. |
| **Sample data**, **Local site** | The built-in demo, or your own shared folder. |
| **Sole-operator status** | Whether one person both requests and approves purchases. The apps do not share enough to confirm it, so it usually reads "unverified". |
| **Evidence SHA-256** | A fingerprint of everything this review read. The same records on the same date give the same fingerprint. |

## Follow an order

Type any record number into the search box in **Orders**, **Outbound**, **Returns** or **Records**. Open the row to see everything linked to it.

| Starts with | Record | Kept in |
| --- | --- | --- |
| `SO-` | Sales order | Sales |
| `DS-` | Sale or forecast | Demand Desk |
| `MR-` | Material requirement | Demand Desk |
| `PR-` | Purchase request | Purchasing |
| `PO-` | Purchase order | Purchasing |
| `AV-` | Arrival at the dock | Shipping & Receiving |
| `GR-` | Receipt into stock | Purchasing |
| `SH-` | Shipment | Shipping & Receiving |
| `VI-` | Vendor bill | Ledger |
| `PAY-` | Payment to a vendor | Ledger |

### From a customer's order

Search for the Sales number, such as `SO-1002`, then select it to see every line, the purchases behind them and anything raised on the linked records.

- **An order appears once Demand Desk has accepted and shared a line.** A quote, an unsent order or a line Desk has not accepted is visible only in Sales. If sending was interrupted, compare the number of lines.
- **One purchase can serve several sales.** The order view says when it does. Do not read the whole quantity as belonging to one customer.
- **Items are matched by linked record.** One raised on a shared purchase order may concern another sale.
- **Two orders can share a number** if Sales was restarted with a new database. They stay separate here, because the full reference differs.
- **Only numbers made by Sales are shown.** Other order references can hold free text and stay out of the review.

## Check a bill and its payments

1. In **Orders**, search for the bill, the payment or the purchase order.
2. Open the line and compare **Billed** with **Posted**.
3. Open the bill to see its payments. Each shows its full amount and whether it was voided.
4. Look under **Correction history** on the order line for voided bills and payments. They stay visible and do not count.

A payment that covers several bills appears once for each bill, with the amount that applied to it. After a refund, Ledger lowers the bill's paid amount and keeps the original payment on record. A bill of $1,000 with a $100 refunded credit shows $900 paid and $100 credited, and nothing is due. Do not take the payments off a second time.

## Review a return

Open **Returns** and search for a shipment, arrival, order, sale or item. Each row is one line of a return that is still active. Cancelled ones stay in **Records**.

| Label | What to do |
| --- | --- |
| **Awaiting Desk** | Review it in Demand Desk. Until then, the original shipment still counts in full. |
| **Acknowledged** | Desk has counted it. Someone can also confirm a return there without moving stock, so compare what was fulfilled with what was sold. Ask whether the customer wants a replacement, and check invoices and credits in Ledger before you pack one. |
| **Sent to vendor** | Check the stock adjustment in Purchasing and the vendor's credit in Ledger. The original receipt and bill keep their quantities. |
| **Check links** or **Limited evidence** | Review the source records, then refresh once the apps have shared. |

An older Shipping version may share no returns at all.

## Export a review

Select **Export review**.

- **CSV** holds the queue, one row for each item, and opens in a spreadsheet. From **Overview** it follows your search and filters. From any other screen it holds the whole queue.
- **JSON** holds every item, check and feed status.

The file downloads to this computer. It holds business information, so keep it private. Keep earlier exports if you may need to show what was found on a given day. [What each file holds](reports.md#what-you-can-save), column by column.

## Hand over at the end of the shift

Operations has no notes, no owners and no way to mark an item as done. Put these in the place your team already uses, such as [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) or a shared list:

- the record numbers, such as `PO-4002` and `VI-7002`,
- the question that is still open,
- who has it now, and when you will look again.

The next person can type any of those numbers into the search box and see the same evidence.

**Next:** [what each check means](checks.md) or [fix a problem](troubleshooting.md).
