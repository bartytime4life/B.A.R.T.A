# Stock, counts and value

Know what you have, where it is, what it is worth and when to buy more.

![Inventory shows each item's stock against its reorder point and target](../images/inventory.png)

## Items

Choose **Add item**, or **Import list** to load many from a spreadsheet. Each item has your own code, the **SKU**, which can use letters, numbers, hyphens and underscores.

The bar beside each item shows its stock, what is on its way and the mark where it should be reordered. Open an item to see how its stock went up and down over the last 13 weeks, its bins, its movements, what is planned and what is waiting.

![An item with its stock and open orders against the reorder point, and what was on hand each week](../images/item.png)

**Used by the Demand Desk** appears above the items when the Production Demand Desk has recorded a build that used parts kept here, or shipped a product that is bought to sell again and kept here. Open one and choose **Take out of stock**: all its parts leave together, each from its usual bin first. If one part is short, nothing is taken, so correct that item first. **Already taken out** clears a build whose parts someone issued by hand. Either way, the desk stops asking.

**Record movement** changes stock by hand:

| Movement | When to use it |
| --- | --- |
| Issue | Units were used or sold. |
| Add | Units came from somewhere other than a purchase order. |
| Count | You counted and it differs. Someone has to approve the difference. |
| Identify | Give lot or serial numbers to units you already have. Only for tracked items. |
| Dispose | Scrap a particular lot or serial number. Only for tracked items. For other items, use **Issue** and say why. |

Deliveries for an order belong under [Receiving](receiving-and-quality.md), so that the order knows about them.

## Reorder automatically

Open an item and choose **Edit rules**.

| Field | What it means |
| --- | --- |
| Reorder point | Buy more when stock plus what is on order falls to this. |
| Target stock | Buy enough to reach this. |
| Safety stock | Never plan to go below this. |
| Order multiple | Sold in packs? Quantities are rounded up to this. |
| Lead time in weeks | How long the supplier takes. |
| Replenishment | **Manual** only suggests. **Automatic** creates the request for you. |

An automatic request still needs approval, and a buyer still turns it into an order. Nothing is ever ordered or sent by itself. The app does not ask twice while a request or an order for that item is open.

If you load a [production plan](planning.md), the app also looks ahead and asks in time for what production will need.

> [!NOTE]
> New and imported items start on **Manual**. Turn on **Automatic** once the reorder point and lead time are right.

## Warehouses and bins

You start with one place, `MAIN/GENERAL`. Under **Warehouses**, choose **Add warehouse** for each site and **Add bin** for each shelf or area.

![Warehouses and their bins, with what is in each one](../images/warehouses.png)

- A bin marked **Hold** keeps stock out of planning, for example while a question is open. Move it out to release it.
- **Transfer** moves stock between bins or sites at once.
- Each item has a default receiving bin. It can also be tied to one site for planning.

## Lots, serial numbers and barcodes

Turn on tracking per item under **Edit rules**: by lot, by serial number, or both. The choice locks once the first one is recorded.

![Traceability follows a lot from the supplier's delivery into the finished product](../images/traceability.png)

- **Receiving** asks for the lot, the serial numbers and an optional use-through date.
- **Issue** picks the oldest delivery first (FIFO) or whatever expires first (FEFO), as you set it.
- Give each production run a **work order** number when you issue parts, and use the same number when you add the finished goods. **Traceability** can then answer both questions: what went into this product, and where did this lot end up?
- **Place hold** blocks a lot everywhere at once.
- Expired stock drops out of planning by itself. Stock that expires within 30 days is marked.

**Scan barcode** works with a keyboard scanner, the camera or a photo.

## Counts

Choose **Counts → New count**. A **cycle count** covers one item, bin or site and can remind you to repeat it. A **physical audit** covers everything.

1. Pause movements in that area while you count.
2. Enter what you find, including zeros. **Save progress** lets you stop and carry on.
3. Give a reason for any difference and choose **Submit count**.
4. Someone else approves the difference. Only then does the stock change.

A count without differences closes by itself. If stock in that area moved in the meantime, the app refuses the count, because it no longer describes what is there. Choose **Count again**.

## What the stock is worth

**Valuation** shows the value by weighted average and by FIFO, side by side. **Where the money is** ranks the items that tie up the most.

![Valuation with the items that hold the most money, and the weighted average and FIFO value of each](../images/valuation.png)

- Deliveries come in at the order price plus the freight and duty you entered.
- Items you started with use your estimated cost. Finance can enter the documented cost once with **Confirm opening cost**.
- **Zero cost** and **Includes estimates** mark figures to check before you rely on the total.
- Changing an item's estimated price does not change the value of what you already have.

The exact rules are in [Stock in detail](../reference/stock.md).
