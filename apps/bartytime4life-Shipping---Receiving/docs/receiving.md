# Receive goods

From a truck at the door to stock you can use. The dock counts, and Purchasing Manager puts the goods into stock.

![Goods in, in four steps: Purchasing Manager issues an order, the dock counts it in, Purchasing Manager posts the receipt, and the arrival shows as posted.](images/goods-in.png)

## Record a delivery

1. Open **Expected**. Orders are listed with the soonest due first, and late ones are marked. Type an order number, vendor or item to find one.
2. Choose **Record arrival**.
3. Enter what you counted on each line, even if it differs from the order. Leave a line empty if none of it came.
4. Add the carrier and tracking number if you have them, and a note if something is worth remembering.
5. Choose **Save arrival**. It gets a number such as AV-0009.

![Record arrival, for order PO-4004 from Cimarron Rubber. 60 tires arrived, 2 of them damaged, and 24 bottles of sealant from lot CR-1187.](images/screen-arrival.png)

Write the AV number on the packing slip. It's how everyone else will find this delivery.

> [!TIP]
> Is someone new at the dock? Print the [dock card](dock-card.pdf) and hang it by the door. It has these steps and the ones for shipping on one page.

## What you see on an order

![Expected. PO-4002 is late, with 36 trail wheels received and 12 still expected. PO-4003 has 8 frames waiting to be posted. PO-4005 has 24 brake sets received, 24 waiting to be posted and 12 still expected.](images/screen-expected.png)

| On the bar | Means |
| --- | --- |
| **Received** | Posted in Purchasing Manager, and in stock |
| **Waiting to be posted** | Counted at the dock. Nobody has posted the receipt yet |
| **Still expected** | Not here yet |

An order leaves the list once Purchasing Manager marks it received, closed or cancelled.

## Damaged units, lots and serial numbers

**Damaged units** are part of the quantity that arrived. If 60 came and 2 are broken, enter 60 arrived and 2 damaged. Purchasing Manager then suggests a receipt for 58, and someone there can still choose to keep the other two. To send them back, use [Return to vendor](returns.md#you-send-goods-back-to-a-vendor). If you use Workflow, it gives the buyer a task to settle it with the vendor.

**Lots.** If the item is tracked by lot, the form asks for one. If one delivery holds two lots, record two arrivals.

**Serial numbers.** If the item is tracked by serial number, enter one for each unit, on separate lines or with commas between them. A scanner that types and presses Enter works well here. The app stops you if a number is missing, entered twice or already on another arrival.

**More than expected.** Check the count first. If it's right, tick **More arrived than expected** and save.

## After you save

The arrival is on the **Arrivals** page, and its tag tells you where it stands.

![Arrivals. AV-0008, 24 brake sets with 1 damaged, is waiting to be posted. AV-0007 is a customer return waiting for the desk, and AV-0006 is one the desk has counted. AV-0005 is posted as GR-6004, with its 4 serial numbers.](images/screen-arrivals.png)

| Tag | Means | What's next |
| --- | --- | --- |
| **Waiting to be posted** | Purchasing Manager lists it under **Receiving → Arrivals to post** | Someone there checks it and posts the receipt |
| **Posted as GR-6004** | It's in stock | Nothing |
| **Waiting for Production Demand Desk** | A customer sent it back | Someone in the desk [decides what happens](returns.md#a-customer-sends-goods-back) |
| **Counted in Production Demand Desk** | The desk has dealt with the return | Nothing |
| **Cancelled** | It was a mistake. The reason is kept | Nothing |

Saving an arrival never changes stock. That's on purpose: counting boxes and accepting them into stock are often two people's jobs, and one mistake shouldn't become two.

## The delivery already has a receipt

Sometimes a receipt is posted before anyone records the arrival. Don't post another one, or the stock is counted twice.

1. In Purchasing Manager, open **Receiving** and choose the arrival.
2. Check the order, quantities and tracking number.
3. Choose **Link receipt** next to the one that matches.

Both apps then show the same match, and stock doesn't change.

If you can't link it there, choose **Posted as GR-…** on the arrival here. That match is only visible in this app. **Remove manual match** takes it off again.

## Fix a mistake

**An arrival is wrong.** Open **Arrivals**, choose **Cancel this arrival**, give a reason, and record it again. The cancelled one stays in the list with its reason, so the numbers always add up.

**It's already posted.** Undo the receipt in Purchasing Manager first. The arrival goes back to waiting, and you can cancel it.

**Goods from it went back to the vendor.** Cancel that shipment first.

If **Receipt status may be out of date** is at the top of the page, matching and cancelling are paused until Purchasing Manager's files can be read again.

## Who can do this

Admins, and people with the role **Receiver** or **Receiver and shipper**. Everyone else can look. [All roles](settings.md#people)

---

Next: [Send goods back to a vendor](returns.md#you-send-goods-back-to-a-vendor) · [What the checks mean](checks.md)
