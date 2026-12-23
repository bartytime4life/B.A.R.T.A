# Receiving, inspection and returns

**First question** — Has someone already entered this delivery? Check the purchase order, packing slip, date, quantities and tracking identifiers before adding stock.

| Situation | Action | Inventory effect |
| --- | --- | --- |
| New shipment with no dock record | Open the issued order → **Receive items** | Adds the quantity recorded |
| Dock arrival already received manually | **Receiving → Review receipts → Link receipt** | Keeps stock unchanged |
| Another delivery looks similar | Verify paperwork, then **Receive a separate delivery** | Adds stock once for the new delivery |
| Wrong link added later | **Unlink** with a reason | Leaves the original receipt intact |
| Mistaken receipt | **Undo** if eligible | Removes recorded units and reopens demand on the order |
| Supplier will never ship the balance | **Close short** on a partial order | Reduces the open commitment while retaining the original quantity |

![A partial delivery of 24 out of 40 brackets on PO-1001](../media/partial.png)

The example shows **24 received** on receipt GR-1002. Use **Receive items** when the remaining 16 arrive. Use **Close short** only if the supplier confirms they will never arrive.

## Post a dock arrival

1. In **Receiving**, open the arrival from Shipping & Receiving. Compare PO and line details. Suggested quantities exclude damage. Three wheels arriving with one damaged may match a receipt for two.
2. If an existing receipt covers those goods, link it. A matching receipt must be active, unlinked, on the same order and dated on or after arrival. Check lots and serials individually.
3. For a new receipt, confirm quantities, destination bins, lot, serial and expiry where applicable. Choose **Record receipt**. Verify the receipt number and outstanding balance. Check that Shipping marks it posted after sharing.
4. If shared files fail validation, resolve the warning before posting. Do not receive a shipment again just to clear the list.

## Release inspected stock

**Inventory → Edit rules → Incoming inspection** can require inspection. A receiver may also choose to inspect an optional line. Physical receipt puts the units into a protected quality bin. Production cannot count them as available yet.

In **Quality**, check the accepted quantity and findings before submitting the final decision. Accepted stock moves to its destination, subject to hold and expiry rules. Rejected stock stays isolated. The buyer records the vendor authorization, the receiver records dispatch and Finance follows up on the credit. [Inspection and corrective actions](../../REFERENCE.md#incoming-quality-and-vendor-returns).

## Return goods without deducting twice

For outbound shipments shared by Shipping & Receiving, open **Receiving → Vendor returns**. Match the receipt first. If three units went back but only one ever entered stock, record one. Use zero if nothing entered stock. Verify the serials, location and prior movements before **Take out of stock**. If a quality dispatch already removed those units, reconcile that movement before making another deduction.

Undo can be blocked by later use, stock movement, a linked return, a paid local invoice or missing historical line detail. A warning about a paid Ledger bill needs Finance review. Undo does not reverse that payment. Keep the order, arrival, receipt and return IDs together for investigation.

[Counts and audits](../../REFERENCE.md#cycle-counts-and-physical-audits) · [Traceability](../../REFERENCE.md#lots-serials-and-product-traceability) · [Suite handoffs](Suite.md)
