# A tour in pictures

A day at the dock of Smoky Hill Cycles, a bike maker we made up. Every screen is the real app, and every name and number is invented. Want to click instead of look? [Open the same dock yourself](../README.md#try-it-in-two-minutes).

- [Goods in](#goods-in)
- [Goods out](#goods-out)
- [Something comes back](#something-comes-back)
- [Does it add up?](#does-it-add-up)
- [In your pocket](#in-your-pocket)
- [Ask about it](#ask-about-it)
- [The other apps](#the-other-apps)

## Goods in

### What's on its way

The soonest first, and a late one says so. Green is in stock, amber was counted and waits for its receipt, gray is still coming.

![Expected. PO-4002 from Flint Hills Wheel Works is late with 12 of 48 trail wheels to come. PO-4004 from Cimarron Rubber is due December 24. PO-4003 from Tallgrass Fabrication has 8 frames waiting to be posted. PO-4005 from Prairie Drivetrain has 24 brake sets received, 24 waiting and 12 still expected.](images/screen-expected.png)

### A box is on the dock

Count, enter, save. The form asks for a lot or serial numbers only if the item has them.

![Record arrival for PO-4004: 60 cargo tires, 2 of them damaged, and 24 bottles of sealant from lot CR-1187, brought by Central Plains Freight.](images/screen-arrival.png)

### Has anyone posted it?

Each arrival shows who counted it, and which receipt put it into stock.

![Arrivals. AV-0008, 24 brake sets with 1 damaged, is waiting to be posted. AV-0007 is a customer return waiting for the desk, and AV-0006 is one the desk has counted. AV-0005 is posted as GR-6004, with its 4 serial numbers.](images/screen-arrivals.png)

<p align="center"><img src="images/receive.gif" width="640" alt="Animation on a phone: open the order, enter that 12 wheels arrived, save, and a few seconds later the arrival is posted as GR-6005."></p>

[How to receive goods](receiving.md)

## Goods out

### What has to go out

Sales arrive here by themselves, with the address and what's left to send.

![To ship. Cedar Creek Cycles is late, with 8 bikes fulfilled, 3 packed and 7 still to ship. Riverbend Bikes has two lines due December 25. Wheatland Rentals has 5 bikes left to ship.](images/screen-to-ship.png)

### Pack it

Send all of it, or only what's ready. The rest stays on the list.

![The Ship form for Riverbend Bikes: 4 of 12 Trail 29 bikes and 2 of 8 River 27 bikes, with Packed, but not picked up yet ticked.](images/screen-ship.png)

### Hand it over

Packed boxes wait here for the driver. The label can come from UPS WorldShip or FedEx Ship Manager, and the tracking number opens the carrier's page.

![Shipments. SH-0008 is packed and can get a UPS label. SH-0007 has its label and tracking number. SH-0006 is shipped, and the desk hasn't taken it out of stock yet.](images/screen-shipments.png)

<p align="center"><img src="images/ship.gif" width="640" alt="Animation on a phone: open the sale, pack 4 of the 7 bikes, add the UPS tracking number at pickup, and the bikes are taken out of stock."></p>

[How to ship goods](shipping.md)

## Something comes back

One button on the shipment records what a customer returned. One button on the arrival sends goods back to a vendor.

![Customer return for SH-0005: 1 of 6 River 27 bikes came back, and it's damaged. The note says the fork was scratched in transit.](images/screen-customer-return.png)

![Return to vendor for AV-0008: 24 brake sets can go back and 1 arrived damaged. One is going back to Prairie Drivetrain, with a note that the vendor sends a new one.](images/screen-vendor-return.png)

[How returns work](returns.md)

## Does it add up?

22 arrived and 24 were posted. The app noticed, and says where.

![Checks. AV-0004 and GR-6003 disagree, 22 arrived and 24 posted. AV-0003 arrived 5 days ago and isn't posted. A third one was closed with a reason, because the customer kept the extra bike.](images/screen-checks.png)

[What each check looks for](checks.md)

## In your pocket

The same screens fit a phone, so the count happens where the boxes are.

![Three phone screens: orders that are due, a delivery being counted in with serial numbers, and a packed shipment being marked as shipped.](images/phones.png)

Stuck? **Help** is on every page.

![The Help page in the app, with short steps for goods that arrive and goods that leave.](images/screen-help.png)

## Ask about it

Not sure what a difference means? Select it and choose **Ask Qwen**. It's an optional AI helper that runs on your own PC. It sees only what's in the box, and it can't change a record.

![The Ask Qwen box over the Checks page. The excerpt says that AV-0004 and GR-6003 disagree, 22 arrived and 24 posted. The question is: What could explain this difference, and what do I check first?](images/screen-ask-qwen.png)

[How to set it up](ask-qwen.md)

## The other apps

The dock shares a folder with six other apps. These pictures come from one real run through all seven on December 23, 2026: an order for four bikes, from the quote to the invoice.

![One order in nine steps. Sales takes SO-1001 for 4 bikes. The desk plans it and asks for 6 wheels. Purchasing orders them on PO-1002. The dock counts them in as AV-0001. Purchasing posts receipt GR-1003. The desk builds 4 bikes. The dock ships them as SH-0001. The desk counts 4 of 4. Accounting invoices $4,600.00 on INV-1001.](images/order-journey.png)

**Sales** takes the order.

![Sales orders. Three orders worth $15,990.00. SO-1001 for Riverbend Bikes is fulfilled. Two more were sent to the desk.](images/suite-sales.png)

**Production Demand Desk** plans the build and works out which parts are missing.

![Overview in the Production Demand Desk: two products, booked sales of $15,990.00, open orders for each bike, and a production schedule with nothing late.](images/suite-desk.png)

**Purchasing Manager** orders the wheels, and posts what the dock counted.

![Receiving in Purchasing Manager. Under Arrivals to post, AV-0001 for order PO-1002 from Flint Hills Wheel Works with 6 trail wheels is waiting, with Post receipt as the next step.](images/suite-purchasing.png)

**Accounting** fills in the invoice as soon as the bikes have left. Someone checks it and posts it.

![An invoice for shipment SH-0001 in Accounting, filled in for Riverbend Bikes: 4 Trail 29 at $1,150.00, total $4,600.00.](images/suite-accounting.png)

**Operations** sees every order from above, and compares what the apps say.

![Outbound sales in Operations. DS-0001: 4 sold, 4 shipped, 0 remaining. DS-0002: 6 sold, 3 packed, 3 remaining. DS-0003: 5 sold, 5 remaining.](images/suite-operations.png)

**Workflow** tells people what to do next.

![All work in Workflow, five open tasks: match a dock arrival, verify customer billing, pack and ship a sale, send a packed shipment, and pack and ship another sale whose parts are still open.](images/suite-workflow.png)

Four more come with the suite: Maintenance, Compliance & Safety, Continuing Education & Training, and Payroll. [What they're for](suite.md#four-more-in-the-suite)

---

Convinced? [Install it](install.md). Not yet? [Questions and answers](faq.md), or [the sample dock](../README.md#try-it-in-two-minutes).
