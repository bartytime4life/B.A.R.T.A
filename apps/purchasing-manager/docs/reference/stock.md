# Stock in detail

Every rule behind items, automatic requests, stock value, locations, counts and tracking. For the everyday steps, start with [Stock, counts and value](../help/inventory.md).

## Items and automatic replenishment

Open **Inventory** to add a SKU or load a production plan to create one item per material ID. Each SKU tracks whole units by warehouse and bin. Demand Desk items use the unit `ea`. Other inventory items may use custom units. **Remove item** deletes a SKU added by mistake, as long as it is not in the current plan and has no movements, counts, requests or orders beyond its opening stock.

1. A Buyer, Planner or Admin selects an item and chooses **Edit rules**. Set the supplier, unit cost, safety stock, reorder point, target, lot multiple and lead time in weeks. Keep the point at or above safety stock and the target above the point. Automatic mode requires a positive cost. New items start in manual mode.
2. A Receiver or Admin uses **Record movement** to issue stock, add stock from outside purchasing, or submit a single count for review. The exportable ledger records each posted movement, operator, timestamp and resulting balance. Use **Receiving** for PO deliveries to update both stock and incoming supply.
3. Select an inventory SKU on each tracked request or order line. Leave untracked lines unassigned. Eligible Demand Desk links from the previous version carry forward automatically.
4. **Automatic** mode evaluates rules when you save them, post movements, import a plan or change purchasing records. It creates a requisition in Approvals. Buyers still convert approved requests into orders, submit them for independent approval and mark them issued. No supplier messages or payments are sent.

Inventory position includes available stock, incoming quantities for eligible bins and external scheduled receipts from the base plan. At or below the reorder point, replenishment restores the target. For production items the app also calculates the base forecast's net requirement across the loaded weeks. It uses the larger requirement, rounds up to the lot multiple and schedules for the first forecast shortage or today plus lead time. Post actual consumption as stock issues and keep the plan current.

Outstanding requests, drafts and open orders for the SKU block duplicate automatic requests. Review increased demand manually while a document is pending. Rejection or cancellation pauses automation for affected SKUs until re-enabled. Suggestions above the order maximum are held for review. Simulated forecast increases and delays never drive automatic requests.

## Valuation

**Valuation** compares perpetual weighted average and FIFO for all physical units, including unavailable, expired and held units. Both methods pool each SKU across warehouses. Open a SKU to inspect its remaining FIFO layers and signed cost ledger. Export the ledger for one item or all items. The ledger groups movements by SKU, newest first. Each balance is the value immediately after the movement. Demand Desk shows the same totals for planned materials under **Live inventory → Inventory valuation**.

1. Verify the workspace currency before posting stock. Values use two decimal places in one currency. The app blocks changes that would relabel existing costs.
2. Review starting values before receiving or issuing goods. On upgrade, the current estimated SKU price times physical quantity establishes an opening estimate. Historical costs are not reconstructed. New Demand Desk materials start at zero cost. Finance or Admin can use **Valuation → SKU → Confirm opening cost** once before later value-changing activity. Enter the documented unit cost and a reference. Editing the planning price does not revalue existing stock.
3. In **Receiving**, enter total landed charges allocated to each inventory line for just this delivery. For example, receiving 3 units at 10 each with 6 allocated freight adds 36 to both books. Enter only incremental costs outside the PO price. Allocate shared freight or duty across lines before entry. Charges do not modify the PO, invoice match or payable. Retain supporting documents separately.
4. Manual additions and approved count gains use the estimated price. Issues, disposals and approved losses consume the oldest financial layers for FIFO and a proportional share of pooled value for weighted average. The last unit clears residual cents. Bin transfers and assigning trace identities leave both values unchanged. FIFO financial layers are independent of physical FEFO or FIFO picks.
5. Check **Zero cost** and **Includes estimates** before relying on totals. These flags remain while a pooled average could include those inputs. Count reports retain their original estimated variance. Use the count reference in the cost ledger for the two posted valuations.

Receipt charges create purchasing journals. The valuation reports themselves do not allocate manufacturing overhead or calculate impairment or write-downs.

## Warehouses and bins

Existing balances, historical stock moves and tracked document lines without a location are assigned to `MAIN/GENERAL` on upgrade. Opening stock from new Demand Desk materials also starts there. Run `npm run backup` before upgrading a live installation. Use transfers to distribute existing balances without adding stock twice.

1. An Admin or Planner opens **Warehouses → Add warehouse**. Each warehouse starts with an available GENERAL bin. Choose **Add bin** to add storage locations, including hold bins for inspection. Codes are unique within the warehouse. Filter by warehouse or status, search by SKU and export the filtered list.
2. Open **Inventory → item → Edit rules** to set the default receiving bin and planning warehouse. The default pools available bins across all warehouses. Choose one warehouse to restrict a material's supply to that site. Its default bin must be available there. A SKU has one planning rule and one production demand stream.
3. Requests and orders carry a planned receiving bin per tracked line. The receiver can choose another actual bin for each delivery. For split deliveries, record partial receipts into their respective bins. The unreceived quantity remains scheduled at the planned bin.
4. A Receiver or Admin uses **Inventory → item → Transfer** to move units between bins or warehouses. Posting is immediate. Both movements share a transfer reference and commit together. There is no in-transit stage. An approved count of zero clears the selected balance.

Demand Desk shows physical totals, available supply, held units and bin-level incoming quantities. Hold bins retain physical stock and its value while excluding it from planning. Transfer stock into an available bin to release it. Stock cannot be issued from a hold bin. Orders going to an excluded location are omitted from production supply. External receipts in the base plan have no bin and are treated as available to the selected planning warehouse.

If another warehouse has enough available units to cover the full recommendation, **Transfer available** pauses automatic purchasing for that shortage. A receiver decides whether to move those units. Smaller balances elsewhere remain visible for manual review. Outstanding purchasing documents still block duplicate automatic requests across all sites.

## Cycle counts and physical audits

1. A Receiver or Admin opens **Counts → New count**. Select a SKU, warehouse or bin for a cycle count. A repeat interval adds a due reminder on Counts after a match or approval. Choose **Count again** to take a new snapshot. A physical audit covers every SKU and bin in one warehouse or all warehouses, including hold bins and zero balances.
2. Open the count number. The creator can **Save progress** and resume. Enter each physical quantity, including zeros. Count each trace record separately. Enter 0 or 1 for each serial. Enter unexpected tracked units in the unidentified row only. After approval, identify them through **Record movement → Identify** before production can use them.
3. Submit the count. Differences need a reason. Exact matches close immediately and need no note. Open a submitted count for shortages, overages, net value and a line-by-line **Export variances** CSV. Values use the unit costs and currency captured at the start. A zero unit cost produces zero value even when quantities differ.
4. A different Approver or Admin opens **Approvals**, checks the variance and records a decision with a note. One independent review covers the entire count. Purchase document thresholds apply separately. Rejected counts retain their history. Use **Count again** to recount.
5. Coordinate a pause in movements within the scope. The app does not lock inventory. Movements during counting or review invalidate the snapshot even if reversed. Cancel a stale draft or reject a stale submission, then recount. Other locations can continue operating during a bin count.

Demand Desk lists open counts for affected plan materials. Approval posts all differences together with the count reference, recalculates eligible supply and runs replenishment. Pending and rejected differences never enter the forecast. Regular receipts, additions, issues, disposals and transfers still post immediately.

## Lots, serials and product traceability

1. In **Inventory → item → Edit rules**, choose Quantity, Lot, Serial or Lot + serial. Assign an optional item barcode and choose FIFO or FEFO. Existing SKUs start in quantity-only mode. Tracking mode locks after the first trace record. Rotation can still change.
2. Use **Record movement → Identify** for existing stock, one bin and lot at a time. This preserves the physical count. Until identified, those units are unavailable to production and automatic purchasing for the SKU is paused. Record the true lot, serials, optional barcode and use-through date. The identification date determines FIFO order for pre-existing stock.
3. Record supplier deliveries in **Receiving**. Split separate lots into partial receipts. For serial tracking, enter one unique serial per unit, separated by commas, up to 1,000 per line per receipt. Serials are unique per SKU, including depleted stock. A lot must keep the same expiration date for that SKU. Trace records retain the PO, supplier, goods receipt and bin history.
4. **Issue** picks eligible records within the chosen bin. FIFO uses the oldest receipt. FEFO uses the earliest use-through date, then receipt order, with undated stock last. Automatic picks can span records. A manually selected issue must follow the same rotation. Select a specific record for a count or disposal. Use Transfer for a bin change, including quarantined material.
5. Enter a unique work order or build ID when issuing tracked components. Record finished goods with **Add** under the same work order. The **Traceability** page connects inputs to outputs across build stages and provides history and trace exports. Build IDs and lot numbers match regardless of upper or lower case. Reusing a build ID joins all inputs and outputs on that ID. These links rely on the recorded production events. Component holds do not automatically quarantine related finished products.

**Holds and shelf life.** A Receiver, Planner or Admin can hold or release a lot from its trace record. This covers the same SKU and lot across bins, including later receipts. Without a lot, a hold applies to one serial. Hold bins, expired stock, held records and unidentified balances are excluded from production. Record disposal separately to remove physical stock.

Use-through dates include the stated day in the server's local time. The server checks for a date change at startup, on requests and once per minute. The app highlights stock expiring in the next 30 days. Demand Desk consumes eligible opening stock in rotation order at each weekly bucket's start. Only remaining units that have expired before the next bucket are removed from the forecast. Future deliveries are assumed usable until actual receipt dates and lot details are recorded.

**Barcode scanning.** Choose Scan barcode on Inventory, Receiving or Traceability. Scan into the focused box with a keyboard scanner and press Enter, choose an image file, or grant camera access on localhost or HTTPS. Labels are decoded in the browser using bundled ZXing. Matching uses complete SKU, item barcode, trace ID, lot, serial or receipt barcode values. Ambiguous matches present a selection. The Scan buttons in forms fill the chosen field. Scanning does not post a transaction or parse a composite label into multiple fields.

## Loading lists

A new workspace is empty, and **Overview** shows the first steps. The program contains only invented sample data. What you enter is saved in `purchasing.sqlite` on your computer. If you downloaded the app with Git, it ignores that file, its backups and any CSV files.

1. In **Settings**, set the company name and currency.
2. In **Suppliers → Import list**, download the template, replace the example with your suppliers, save it as CSV UTF-8 and choose it. Only the name is required.
3. In **Inventory → Import list**, do the same for the items you stock. SKU, name and supplier are required. **On hand** becomes the opening stock in the bin you name, or in `MAIN/GENERAL`. Add other warehouses and bins before importing. Stock of items tracked by lot or serial must be identified before use.

The app shows what it will add and any rows to fix before it saves. A file is imported completely or not at all, up to 2,000 rows at a time. Suppliers and SKUs already here are left unchanged, so the same file can be loaded again after adding rows. Items start with automatic requests off. Turn them on for each item in **Edit rules**.
