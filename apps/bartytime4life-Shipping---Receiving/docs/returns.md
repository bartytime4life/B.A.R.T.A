# Returns

Goods come back from customers, and go back to vendors. Both start from the record you already have, so quantities, prices and stock stay right.

![Two flows. A customer return is recorded at the dock, the desk decides on a refund or a replacement, and Accounting credits it. A return to a vendor is packed and picked up at the dock, and Purchasing Manager takes it out of stock.](images/goods-back.png)

## A customer sends goods back

1. Open **Shipments** and find the one the goods came from.
2. Choose **Customer returned goods**.
3. Enter how many came back, and how many of those are damaged. A note about the reason helps the next person.
4. Choose **Save return**. It gets an arrival number such as AV-0010.

![Customer return for SH-0005: 1 of 6 River 27 bikes came back, and it's damaged. The note says the fork was scratched in transit.](images/screen-customer-return.png)

Two things are left, and both apps will be asking for them:

| Where | What someone decides |
| --- | --- |
| **Production Demand Desk**, under **Sales & POS** | Is it **refunded**, or is it still owed? Good units go back into stock. Units still owed appear under **To ship** again |
| **Accounting**, under **Invoices → Shipments** | If the units were invoiced, **Credit return** fills in the credit at the price on the invoice |

The return shows **Waiting for Production Demand Desk** until the first of those is done.

You can only take back what was sent. If a customer returns something that never left through this app, handle it in the desk and in Accounting.

## You send goods back to a vendor

1. Open **Arrivals** and find the delivery the goods came in on.
2. Choose **Return to vendor**.
3. Enter the vendor's address, and how many go back. If the item has serial numbers, tick the ones in the box.
4. Tick **Packed, but not picked up yet** if the carrier still has to come, and choose **Save shipment**. It gets a shipment number.

![Return to vendor for AV-0008: 24 brake sets can go back and 1 arrived damaged. One is going back to Prairie Drivetrain, with a note that the vendor sends a new one.](images/screen-vendor-return.png)

After it leaves, **Purchasing Manager** lists it under **Receiving → Vendor returns**. Choose **Take out of stock** there, and enter only the units that had been put **into** stock:

- Three went back, and all three were in stock. Enter **3**.
- Three went back, and two of them were never stocked because they came in damaged. Enter **1**.
- None of them were ever in stock. Enter **0**.

The order keeps its received quantity, so if you want replacements, order them again.

If you use Workflow, it also asks someone to check that the stock is right and that the vendor's credit has come in.

### Good to know

- Post or link the arrival's receipt in Purchasing Manager first. Until then it can't tell what was in stock.
- The date can't be before the goods arrived.
- Lines without an item ID can't be returned here. Handle those in Purchasing Manager.

## Fix a mistake

**A customer return is wrong.** Open **Arrivals**, choose **Cancel this arrival** and give a reason. The desk undoes what it did. If Accounting already credited it, correct that there.

**A return to a vendor is wrong.** Open **Shipments** and choose **Cancel this shipment**. If the units were already taken out of stock, Purchasing Manager offers to put them back.

Cancel in the opposite order to the way things happened: the return first, and then the shipment or arrival it came from.

## Who can do this

| Task | Admin, Receiver and shipper | Receiver | Shipper |
| --- | --- | --- | --- |
| Record a customer return | Yes | Yes | No |
| Send goods back to a vendor | Yes | No | Yes |

---

Next: [What the checks mean](checks.md) · [Ship goods](shipping.md)
