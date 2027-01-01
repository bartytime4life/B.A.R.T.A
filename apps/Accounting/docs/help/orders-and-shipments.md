# Orders and shipments from the other apps

Ledger works on its own. If your business also uses Purchasing Manager or Shipping & Receiving, Ledger can enter bills from orders and invoices from shipments, so nobody types them twice.

This needs the online edition, with the apps on one computer and a folder they share. Whoever set up your computer connects the folder first. Then an owner turns each one on under **Settings**.

## Bills from orders

![Four purchase orders. Two have arrived and are ready to bill, and two are awaiting delivery](../images/app/orders.webp)

Under **Settings → Purchasing Manager**, choose **Read orders**. Then **Bills → Orders** lists every order sent to a vendor, with what was ordered, received and billed.

| Status | Meaning |
| --- | --- |
| **To bill** | Something arrived that isn't on a bill yet |
| **Awaiting delivery** | Nothing has arrived that needs a bill |
| **Billed early** | The bill came before the goods |
| **Billed** | Everything is on a bill |

1. Choose **Enter bill**. The form starts with what arrived.
2. Check it against the vendor's bill. Add delivery or other charges, and choose the accounts. Ledger notes when a quantity or price differs from the order.
3. Post it.

Ledger refuses to bill more than was ordered. If you pay a bill before its goods arrive, such as a deposit, tick **Pay before delivery**.

## Invoices from shipments

![Three shipments. Two are ready to invoice, and one has a return to credit](../images/app/shipments.webp)

Under **Settings → Shipping & Receiving**, choose **Share customers and read shipments**. Then **Invoices → Shipments** lists what left, and how much of it is on an invoice.

| Status | Meaning |
| --- | --- |
| **To invoice** | Nothing on it is invoiced yet |
| **Partly invoiced** | Some of it is |
| **Invoiced** | All of it is |
| **To credit** | The customer sent something back after you invoiced it |
| **Returned** | Everything came back before it was invoiced |
| **Closed** | Someone decided it needs no invoice or credit |
| **Check returns** | A return doesn't fit the shipment. Correct it in Shipping & Receiving |
| **Cancelled** | The shipment was cancelled after it was invoiced. Void the invoice |

1. Choose **Create invoice**. The form starts with what isn't invoiced yet, at the prices agreed in the sale, and with the customer's own order number when the sale has one.
2. Check each price, choose the account and sales tax, and post it.

When something comes back, choose **Credit return**. Ledger fills in what was returned at the original price. For samples and free replacements, choose **No invoice needed** and give a reason.

A shipment with no invoice after five days shows how long ago it left.

## Cost of goods sold

When goods ship, what they cost should move out of your stock account and into cost of goods sold. Otherwise profit looks too high until someone enters a journal by hand.

1. On **Invoices → Shipments**, choose **Cost of goods sold**.
2. Pick the last day to include under **Shipments through**. Ledger lists each shipment line that no entry covers yet, with its units and cost.
3. Check **Cost goes to** and **Stock comes out of**, and the **Date of the entry**.
4. Choose **Post entry**. Nothing is posted until you do.

What to know:

- The cost of a unit is the standard cost Production Demand Desk holds for the product when it shares the sale: what its parts cost, or the price you set for a product you buy to sell again. It is not what the last delivery actually cost.
- Labor is not in that cost. Wages reach the books when you post a payroll, and the stock account only holds what you bought, so adding labor here would count the work twice. Ask your accountant if you want labor moved into cost of goods sold.
- Units that came back undamaged, and shipments cancelled later, show with a minus and move their cost back, at the cost they were posted at even if the standard cost has changed since. Damaged returns stay in cost of goods sold.
- A shipment that left after the last day you chose is not on the list. It waits for a later day.
- A line the desk shared no cost for is listed as left out. Nothing is guessed.
- Each shipment line is covered once. Run it as often as you like, such as at month end. If you reverse the entry under **Journal**, its lines show here again.
- Ledger warns you when the entry would take the stock account below zero. That usually means purchases were posted to another account.

Standard cost at shipment is one of several accepted methods. Ask your accountant whether it suits your business before you rely on these figures for taxes.

## What the other apps can see

- Purchasing Manager sees which orders are billed and paid.
- The shared folder holds the name, address, payment terms and status of every customer, and budgets you chose to share. Anyone who can open the folder can read them.
- Emails, phone numbers and customer balances are never shared.

**Stop sharing** or **Stop reading orders** ends new updates. What was already shared stays in the folder.
