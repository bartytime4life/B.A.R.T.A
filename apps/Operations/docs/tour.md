# Product tour

Every picture on this page shows Smoky Hill Cycles, the fictional bicycle maker built into Operations. [Open the same records yourself](install.md#try-the-sample) and follow along.

<p align="center"><img src="assets/walkthrough.gif" alt="A bill for 42 wheels is opened from the review queue, followed through its order, delivery and receipt, then the outbound sales and the check results are shown. Sample data." width="860"></p>

## Start with what needs attention

<p><img src="assets/screen-overview.png" alt="Shift overview. Four tiles show 5 open requirements, 3 active orders with 2 past due, 1 dock arrival and an open bill balance of $4,278. The review queue lists 6 items. Inbound progress and returns are on the right." width="860"></p>

**Overview** answers the first question of the shift. The four tiles show material still needed, purchase orders on the way, deliveries with no receipt and the balance of shared vendor bills.

The review queue below them is the working list. Each line says what is wrong, which records disagree, who usually sorts it out and how urgent it is. Filter it by priority or role to see only your own part.

## Open an item to see why

<p><img src="assets/screen-finding.png" alt="The item Bill needs a three-way review. PO-4002 has 42 billed, 48 ordered and 36 received, at $98 against $87 ordered. The next action, source records and linked order line follow." width="760"></p>

This bill comes to $60 less than the order, so the total alone looks fine. The item shows why it is not: the figures that disagree, the next thing to check and in which app, and the records behind it. **Check coverage** says how much this check could see, so you know how far to trust it.

## Follow one order through every app

<p><img src="assets/screen-order.png" alt="Order line PO-4002 for trail wheels with 48 ordered, 36 docked, 36 posted and 42 billed. Follow the order lists the sale, material requirement, request, purchase order, arrival, receipt and vendor bill." width="760"></p>

Select the order line. **Follow the order** lists everything joined to it, from the customer's sale to the vendor's bill. Select any record to open it. Links use record numbers, so a renamed item or a typing slip in a name cannot break the trail.

The [data gallery](gallery.md#one-order-through-four-apps) draws the same order as a timeline.

## See how a record changed

<p><img src="assets/screen-history.png" alt="Material requirement MR-1002. Revision 2 from December 15 asks for 60 wheels. Revision 1 from December 8 asked for 48." width="760"></p>

Every version a source app shared stays readable. Here the planner raised the need from 48 to 60 wheels on December 15, one day after the order for 48 went out. That is a separate question from the bill, and Operations lists it separately.

## Compare every purchase order line

<p><img src="assets/screen-orders.png" alt="Order tracker with six purchase order lines. Each shows ordered, docked, posted and billed. The trail wheel line shows 42 billed in orange, 6 more than received." width="860"></p>

**Orders** puts four counts side by side for each line: ordered, docked, posted to stock and billed. A bill for more than you received turns orange.

## Know what is left to ship

<p><img src="assets/screen-outbound.png" alt="Outbound sales with four sales. DS-2002 has 30 sold, 2 packed, 10 shipped and 18 remaining. DS-2004 has 36 sold, 10 shipped and 28 remaining after a return." width="860"></p>

**Outbound** works out what each sale still needs. Shipping and Demand Desk report the same departures at different times, and each one is counted once. [See how that sum works](gallery.md#what-is-left-to-ship).

## Start from the customer's order

<p><img src="assets/screen-sales-order.png" alt="Sales order SO-1002 with two lines in Demand Desk, four findings on linked records and the purchase order lines behind them." width="760"></p>

A customer calls about SO-1002. Search for it and one panel shows both lines of the order, how much of each has shipped, the purchases behind them and anything that needs a look.

## Track what comes back

<p><img src="assets/screen-returns.png" alt="Returns. One bike from a customer is awaiting Desk, two racks were sent to the vendor and two bikes from a customer are acknowledged." width="860"></p>

**Returns** follows goods from customers and goods sent back to vendors, one line at a time. **Awaiting Desk** means the goods are back at the dock and nobody has reviewed them in Demand Desk yet.

## Keep voided payments in view

<p><img src="assets/screen-payment.png" alt="Vendor bill VI-7001 with payment PAY-0001 recorded for $672 and payment PAY-9001 void for $672." width="760"></p>

A voided payment is kept in the history and left out of the totals. VI-7001 was paid, voided and paid again, and only the second payment counts.

## Find any record

<p><img src="assets/screen-records.png" alt="Records, a searchable list of every shared document with filters for record type and source app." width="860"></p>

**Records** holds every document the apps have shared. Search by number, or filter by type and source app.

## Know what was checked

<p><img src="assets/screen-checks.png" alt="Checks and feeds. All four source apps are verified. Below them each check shows whether it was checked, partial or unavailable." width="860"></p>

A short list is good news only if the evidence was there. **Checks & feeds** shows which apps' files were accepted and what each of the 23 checks could and could not see.

## Take the review with you

<p><img src="assets/screen-export.png" alt="Export review with two choices: a JSON report of all findings and checks, or a CSV of the review queue." width="760"></p>

Export the queue as a CSV file for a spreadsheet, or the whole review as JSON. The files download to this computer and go nowhere else. [What is in each one](reports.md#what-you-can-save)

## Keep it beside another app

<p><img src="assets/screen-narrow.png" alt="Three narrow windows: the overview, an open item and the outbound list, each readable at 390 pixels wide." width="860"></p>

Operations fits a narrow window, so you can correct a record in one app while the item stays open next to it.

## Get help where you are

<p><img src="assets/screen-help.png" alt="The full help page inside Operations, with a contents list, three starting steps and a table of the six screens." width="860"></p>

The **?** button opens a short guide, and **Open full help** opens every topic. Both work without internet.

## Try it yourself: a two-minute review

[Start the sample](install.md#try-the-sample), then follow these steps. They cover the questions a shift lead asks most.

1. In **Overview**, select **Bill needs a three-way review**. For PO-4002, Purchasing ordered 48 wheels at $87. The dock recorded 36, and Purchasing posted 36. Ledger shows 42 billed at $98. Check the six units and the price before deciding what to do.
2. Open the order line, then **MR-1002**. Its history shows that the planner raised the need from 48 to 60 after ordering. The extra need and the bill are separate questions.
3. Open **Dock arrivals**. AV-5003 has no shared receipt link. Check for an existing receipt in Shipping and Purchasing before recording another.
4. In **Outbound**, open **DS-2002**. Of 30 units sold, 10 have shipped and 2 are packed. Demand Desk already counts 6 of those 10. That leaves 18 to pack.
5. Search for **SH-8004** in **Outbound**. Open the sale, then the billing reminder. Shipping cancelled a departure. Check the original shipment and any credits in Ledger before shipping or billing again.
6. Open **Returns**. Search **SH-8005** to compare a two-bike return that Desk has acknowledged with one still waiting. Open **SH-8006** to trace two racks back to their original order.
7. Search for **SO-1002** in **Outbound**, **Orders** or the queue. Open DS-2002 and select the Sales order to see both of its lines, the purchases behind them and the items on linked records.
8. In **Orders**, search **PAY-9001**. Open PO-4001 and look under **Correction history** for the voided payment. Select VI-7001 to see the original $672 payment and its replacement, PAY-0001. Only one counts.
9. Open **Checks & feeds** for the inputs and limits behind each check. Then export the filtered queue as CSV, or everything as JSON.

## A second sample: a sale cut after packing

This one is a single file that opens in a browser with no server. It uses the same fictional business a little later, after a sale was reduced and a vendor return was cancelled.

1. In the Operations folder, run `node scripts/preview.mjs`. It writes two files to `dist`.
2. Open `dist/Operations-Pickup-Review.html`.
3. Search for **SH-8003**. The sale dropped from 30 to 11 bikes after 10 had left and 2 were packed, so one packed bike should not go.
4. Search for **SH-8006** to see a vendor return that was cancelled after it left. Follow the order to compare the original shipment with the cancellation.

The other file, `dist/Operations-Demo.html`, is the main sample in the same form. Both are handy for showing Operations to someone whose computer you cannot install on. [A five-minute script for showing it](demo.md#the-five-minute-demo)

**Next:** [install Operations](install.md) or [see the data in charts](gallery.md).
