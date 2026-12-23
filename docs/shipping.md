# Ship goods

From a sale to a tracking number and an invoice. The dock packs and hands over. The Production Demand Desk takes the units out of stock, and Accounting invoices what left.

![Goods out, in seven steps: a sale to ship, pack it, print a label if you like, hand it over at pickup, the desk takes it out of stock, Accounting invoices it, and it's marked as delivered.](images/goods-out.png)

## Send an order

![To ship. Cedar Creek Cycles is late, with 8 bikes fulfilled, 3 packed and 7 still to ship. Riverbend Bikes has two lines due December 25. Wheatland Rentals has 5 bikes left to ship.](images/screen-to-ship.png)

1. Open **To ship**. Sales are listed with the soonest due first. Lines for the same customer, order and address are together.
2. Choose **Ship**.
3. Check the address. Correct it if it's wrong, and tell whoever keeps it so that the next one is right.
4. The quantity starts at everything that's left. Change it if you're sending less, and enter **0** for a line that stays behind.
5. Is the box waiting for the carrier? Tick **Packed, but not picked up yet**. If it's leaving right now, leave that empty and enter the carrier and tracking number.
6. Choose **Save shipment**. It gets a number such as SH-0009.

![The Ship form for Riverbend Bikes: 4 of 12 Trail 29 bikes and 2 of 8 River 27 bikes, with Packed, but not picked up yet ticked.](images/screen-ship.png)

## Hand it over

When the driver comes, find the shipment under **Shipments**, open **Mark as shipped**, add the tracking number, and confirm.

The app checks the sale once more before it lets the box go. If the order was changed, cancelled or already filled in the meantime, the shipment stays packed and the message says why. That's why packing and shipping are two steps.

![Shipments. SH-0008 is packed and can get a UPS label. SH-0007 has its label and tracking number. SH-0006 is shipped, and the desk hasn't taken it out of stock yet.](images/screen-shipments.png)

| Tag | Means | What you can do |
| --- | --- | --- |
| **Packed, waiting for pickup** | The units are held for this order. Nobody can pack them twice | Print a label, mark as shipped, or cancel |
| **Shipped** | It left. The desk takes the units out of stock within about a minute | Mark as delivered, record a return, or cancel |
| **Delivered** | It got there | Record a return |
| **Cancelled** | It was a mistake. The reason is kept | Nothing |

UPS and FedEx tracking numbers are links. They open the carrier's own page.

Under a shipped order you'll read **Taken out of stock in Production Demand Desk**. If it still says **Not taken out of stock** after a few minutes, open **Sales & POS** in the desk. It may be asking which location the goods came from.

## Send part of an order

Send what's ready, and the rest stays under **To ship**. A sale can leave in as many shipments as it takes.

You can't pack more than was sold. If the customer wants more, change the sale in the desk first. It shows here within a minute.

## Print a UPS or FedEx label

If you use UPS WorldShip or FedEx Ship Manager on the same PC, the address can go there by itself and the tracking number can come back. It's optional. [How to set it up](carriers.md)

## The customer isn't filled in

If a sale doesn't name one of Accounting's customers, the form asks who it's for.

- Choose the customer. The address is filled in if you hadn't typed one.
- If the buyer isn't in the list, choose **Not in this list**. Don't pick a similar name, because the invoice would go to the wrong company.

If the form doesn't ask, Accounting isn't sharing its customers. That's fine. The shipment goes out without one, and Accounting asks when it makes the invoice.

## When something changes while you work

| What happens | What the app does |
| --- | --- |
| The buyer or address changes while the form is open | It asks you to reload and look again before saving |
| The address changes after packing | The shipment stays packed. Confirm where it goes, cancel it, and pack it again |
| The sale is cancelled or cut after packing | The shipment stays packed. Cancel it, or have the sale corrected in the desk |
| Two people pack the last units at once | The second one is told how many are left |
| The desk's files can't be read | The last known sales stay on screen, but packing and pickup for sales pause. Returns to vendors carry on |

An address that you typed at the dock stays as you typed it, as long as the desk's own address doesn't change.

## Fix a mistake

**A packed or shipped order is wrong.** Open **Cancel this shipment**, give a reason, and pack it again. If it had left, the desk puts the units back in stock. If it was already invoiced, void that invoice in Accounting.

**It had a carrier label.** Void the label in UPS WorldShip or FedEx Ship Manager too, or you may be charged for it.

**It's delivered.** A delivered shipment can't be cancelled. If the goods come back, [record a return](returns.md#a-customer-sends-goods-back).

## Who can do this

Admins, and people with the role **Shipper** or **Receiver and shipper**. Everyone else can look. [All roles](settings.md#people)

---

Next: [Returns](returns.md) · [UPS and FedEx labels](carriers.md) · [What the checks mean](checks.md)
