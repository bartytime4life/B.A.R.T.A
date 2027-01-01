# Follow a customer's order

From the first quote to the paid invoice. Each step is done once, by the person who knows.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/images/graphics/order-journey-dark.svg">
  <img alt="One customer order through the suite. Nine steps: quote in Sales, plan in Demand Desk, buy in Purchasing, count in at Shipping, post the receipt in Purchasing, build in Demand Desk, ship from Shipping, invoice in Accounting, and help in Product Support." src="../docs/images/graphics/order-journey-light.svg" width="100%">
</picture>

| Step | Do this | Done when |
| --- | --- | --- |
| **1. [Sales](Sales.md)**<br>Sales | **New quote**, **Confirm order**, then **Send to Desk** | Demand Desk lists the sale |
| **2. [Demand Desk](Production-Demand-Desk.md)**<br>Planner | Check **Overview** for late jobs and missing parts | The plan shows a finish week |
| **3. [Purchasing](Purchasing-Manager.md)**<br>Buyer | **Needed by production → Create requisition**, get approval, place the order | The order is issued |
| **4. [Shipping](Shipping-and-Receiving.md)**<br>Dock | **Expected → Record arrival** when parts come | It has an AV number |
| **5. Purchasing**<br>Buyer | **Receiving → Arrivals to post → Record receipt** | The parts are in stock |
| **6. Demand Desk**<br>Planner | **Inventory → Record a build** | Finished units are in stock. Purchasing lists the build under **Inventory → Used by the Demand Desk**: **Take out of stock** takes all its parts out |
| **7. Shipping**<br>Dock | **To ship → Ship** | It has an SH number |
| **8. [Accounting](Accounting.md)**<br>Bookkeeper | **Invoices → Shipments → Create invoice** | The shipment says **Invoiced** |
| **9. [Product Support](Product-Support.md)**<br>Support | **New case** if the customer has a question later | The case is solved |

If the parts are already in stock, skip steps 3 to 5.

## When a customer calls

Open the order in **Sales**. It shows what left, what came back and which part it waits for.

<img src="../docs/images/screens/sales-order.webp" width="100%" alt="SO-1008, a sample order for ten bikes: four were sent and six are left">

## When something is late

Open **Workflow → Order progress**. It shows which step is behind and how many tasks are open.

<img src="../docs/images/screens/workflow-orders.webp" width="100%" alt="Order progress in Workflow, from the sale to the last shipment">
