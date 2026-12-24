# Receiving and quality

Book in what arrives, check what needs checking, and send bad goods back without losing track of the money.

## Book in a delivery

**Receiving** lists every order that is still waited for. Receivers and Admins can record a delivery.

![Receiving lists deliveries from the dock, goods going back to vendors and every open order](../images/receiving.png)

1. Open the order and choose **Receive items**.
2. Enter what really came. It is filled in with what is still missing, so change it if less arrived.
3. For each item choose where it goes. **Direct** puts it on the shelf, **Inspect** sends it to quarantine first.
4. Add lot or serial numbers if the item [is tracked](inventory.md#lots-serial-numbers-and-barcodes).
5. Enter freight, duty or other costs for this delivery if you want them in the stock value. Leave out freight that is already a line on the order.
6. Choose **Record receipt**.

The stock is available at once. If only part of the order came, it shows as **Partial** and stays in the list. You can record as many deliveries as it takes.

If the supplier announced the shipment in the portal, choose it under **Receive against** and the right quantities come off it.

> [!TIP]
> **Scan barcode** finds an item with a keyboard scanner, a camera or a photo of the label. Nothing is posted until you press the button.

### When the dock has already unloaded it

With [Shipping & Receiving](connect-the-suite.md#shipping--receiving) connected, arrivals recorded at the dock appear at the top of the page. Open one to see what arrived, what was damaged and what fits the order. First ask yourself whether someone has already booked in this delivery.

| What happened | What to choose | What it does to your stock |
| --- | --- | --- |
| Nobody has booked it in yet | **Record receipt** | It goes up. The suggested quantity leaves out damaged units. |
| Someone has booked it in already, without using this list | **Review receipts**, then **Link receipt** | Nothing changes. The two records are joined. |
| It looks like an earlier one, but it is another delivery | **Review receipts**, then **Receive a separate delivery** | It goes up. |
| The wrong two were joined | **Unlink**, beside the receipt on the order | Nothing changes. The arrival waits in the list again. |

Never book in a delivery a second time just to clear a row.

### Undo a mistake

Open the order and choose **Undo** beside the receipt. The units leave stock, and the order waits for them again. If Ledger has already paid a bill for these goods, the app says so and asks you to confirm.

## Inspect goods

Some items should be checked before anyone uses them. Set **Incoming inspection** to **Required** under **Inventory → item → Edit rules**, or pick **Inspect** while receiving.

![Quality shows inspections to do, goods waiting for the vendor and open corrective actions](../images/quality.png)

1. The goods go to a quarantine bin. They count as yours, but production and automatic reordering ignore them.
2. Someone with the Quality role opens the inspection under **Quality** and chooses **Record inspection**.
3. They enter how many are good and what they found. The good units go to the shelf. **This decision is final.**
4. The rest is rejected. The app opens a return to the vendor and a corrective action that is due in 14 days.

## Send goods back

A rejected delivery moves through three steps, each done by the person who knows:

| Step | Who | What they record |
| --- | --- | --- |
| **Authorize return** | Buyer | The number the supplier gave you for the return. |
| **Record shipment** | Receiver | The carrier or tracking number. The units leave stock. |
| **Confirm credit** | Finance | The supplier's credit memo. |

Replacements need a new order. The credit itself is entered on the bill in Ledger.

If the dock sends goods back through Shipping & Receiving, the shipment shows under **Receiving → Vendor returns**. Open it, enter only the units that are still in your stock and choose **Take out of stock**. Say three wheels go back and two of them were damaged on arrival and never booked in. Then enter 1. Enter 0 if none of them were in stock, or if **Record shipment** has already taken them out.

## Make sure it doesn't happen again

Each rejection opens a **corrective action** for the supplier.

1. Record the supplier's root cause and what they will change with **Record response**.
2. Quality checks that it worked, records the evidence with **Verify action** and closes it.

An open corrective action puts the supplier on **Watch** in the [scorecard](suppliers.md#scorecards).
