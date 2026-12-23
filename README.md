# Purchasing Manager for teams

Manage requisitions, quotes, approvals, purchase orders and deliveries in one shared workspace, and see the vendor bills Ledger keeps for each order. The included Production Demand Desk keeps material demand and scheduled receipts in sync.

## Run from GitHub

```sh
git clone https://github.com/bartytime4life/purchasing-manager.git
cd purchasing-manager
npm start
```

Use Node.js 24 or later. The app serves its own frontend and API. It needs a persistent disk for SQLite. GitHub Pages cannot run the server. See [Contributing](CONTRIBUTING.md) for development, tests and release checks.

## Start here

Use Node.js 24. On Windows run Launch.cmd or run `node server.mjs` in this folder. Open [Purchasing Manager](http://127.0.0.1:4320/) using the same browser profile as the earlier app. Node serves the app and manages a single shared SQLite database. The packaged runtime needs no npm install.

1. On first launch, create the initial Admin on the host PC. Choose an empty workspace, demo records, or **Import this browser’s records** if the old app saved data in this browser. Import copies the local records into the shared database and leaves the original browser storage in place. Only import data intended for the entire team. This option is available during first setup. Historical approvals and receipts are carried over as existing records without new reviewer identities.
2. If you work alone, skip this and see [Working alone](#working-alone). Otherwise, open **Settings → Add member**. Create at least one other Approver or Admin. Choose a unique login and an initial password of at least 12 characters. Share it privately. Each user can set a new password from Settings.
3. Open a separate browser profile for each simultaneous account on the same PC. Tabs in one profile share the session. Select the avatar to sign out. Sessions expire after eight hours. Administrators can change another member’s role, disable access or reset a password in Settings. These changes revoke that member’s sessions.

## Works with your other apps

Purchasing Manager works on its own. With one shared data folder it also works with these apps on the same computer. No app opens another's database.

| App | What passes between them | Usual address |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) | Sales shows the stock, requests and orders kept here. **Requisitions** names the sales order each production need is for. | http://127.0.0.1:4360 |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | The desk shares what production needs to buy. It can plan with the stock and orders kept here. | http://127.0.0.1:4387 |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | The dock sees orders to expect, and shares arrivals and goods sent back to vendors. | http://127.0.0.1:4340 |
| [Ledger](https://github.com/bartytime4life/Accounting) | Ledger enters bills from orders and receipts, and shares what is due and paid. | http://127.0.0.1:8766 |
| [Operations](https://github.com/bartytime4life/Operations) | Compares all the shared files and lists what disagrees. It changes nothing. | http://127.0.0.1:4350 |
| [Workflow](https://github.com/bartytime4life/Workflow) | Turns open requests, late orders and arrivals to post into tasks. The work itself is still done here. | http://127.0.0.1:4370 |

To connect them, follow [Shared data folder](#shared-data-folder). Then **Settings → Other apps** links to each one and says whether its files could be read. A link works only while that app is running. To use another address, set `PURCHASING_SALES_URL`, `PURCHASING_DESK_URL`, `PURCHASING_SHIPPING_URL`, `PURCHASING_LEDGER_URL`, `PURCHASING_OPERATIONS_URL` or `PURCHASING_WORKFLOW_URL` to it, without a trailing slash. With `PUBLIC_ORIGIN` set, only those addresses are linked, because other devices cannot open the usual ones.

### Orders that are not for production

Operations asks about every order line that has no production requirement, because one may have been forgotten. Mark the lines production does not use:

- Tick **Not for production** on the line when you write the request or order. An order keeps the mark from its request.
- For an item production never uses, tick **Not used in production** under **Inventory → item → Edit rules**. New lines for it, including automatic requests, start with the mark.
- For an order that already exists, open it and choose **Production use**. This works after issue too, and does not affect its approval.

The mark is shared as `not_for_production` on the line and is left off the printed order. These choices appear once the shared data folder is set up.

## Load your own data

A new workspace is empty, and **Overview** shows the first steps. The repository contains only invented sample data. What you enter is saved in `purchasing.sqlite` on your computer, and Git ignores that file, its backups and any CSV files.

1. In **Settings**, set the company name and currency.
2. In **Suppliers → Import list**, download the template, replace the example with your suppliers, save it as CSV UTF-8 and choose it. Only the name is required.
3. In **Inventory → Import list**, do the same for the items you stock. SKU, name and supplier are required. **On hand** becomes the opening stock in the bin you name, or in `MAIN/GENERAL`. Add other warehouses and bins before importing. Stock of items tracked by lot or serial must be identified before use.

The app shows what it will add and any rows to fix before it saves. A file is imported completely or not at all, up to 2,000 rows at a time. Suppliers and SKUs already here are left unchanged, so the same file can be loaded again after adding rows. Items start with automatic requests off. Turn them on for each item in **Edit rules**.

## Permissions

Every active member can view purchasing records and export reports. Roles control changes. There is one organization, one workspace currency and one shared production plan.

| Role | Permitted changes |
| --- | --- |
| Admin | Team, workspace and all workflows, subject to independent approval unless [working alone](#working-alone) |
| Requester | Submit requests and revise own rejected requests |
| Buyer | Requests, sourcing, quotes, suppliers, contracts, order drafting and issue, demand decisions and CSV import |
| Approver | Approve or reject requisitions, purchase orders and count adjustments |
| Receiver | Record receipts, movements, transfers, cycle counts and physical audits |
| Finance | Correct unpaid invoices recorded here before Ledger, and mark matched ones paid |
| Planner | Manage base plans, forecast scenarios, demand decisions and CSV import |
| Viewer | Read only |

Requisitions start in the approval queue. A buyer can download an RFQ from an approved request, compare quotes and create a PO. A PO draft requires submission and independent review before issue. The author, most recent editor and submitter cannot review their own document, including Admins. Rejected documents can be revised. Review actions appear in Activity. Vendor bills and payments are recorded in Ledger, and **Invoices** shows them. New invoices are not accepted here. Unpaid ones recorded here earlier can still be corrected and marked paid. Each one records the items amount separately from shipping, tax and other charges. An invoice can be paid once the value of the items received covers it, after paid and earlier invoices on the same order. Shipping, tax and other charges are recorded but are not checked against the approved order, and spend reports leave them out. Sending orders to vendors and actual funds transfers remain external.

The server validates writes against the current workspace revision. A form saves normally when others have changed unrelated records. If someone changed the same record, the save is refused and the form stays open with your entries so you can copy them before reopening it. While a form is open, the app defers automatic refresh, and closing it with unsaved entries asks for confirmation. The shared database is designed for one small team on one server.

If a supplier will not deliver the rest of a partly received order, a buyer can choose **Close short**. The received quantities become final, the order total and incoming supply follow them, and the original quantities stay visible. For a tracked item in automatic mode, a remaining shortage can create a new request for approval. After an order is cancelled, a buyer can open its request and choose **Reopen request** to order again.

Requesters can withdraw their own requests, and buyers can withdraw any request that has no order yet. A receiver can undo a delivery recorded by mistake from the order. Its units leave stock and the order waits for them again. Undo is refused after the stock has been used or moved, after a paid invoice covers it, or for receipts recorded before this option was added.

An invoice for goods that have not arrived shows as **Awaiting delivery**. **On hold** means it claims more than the order allows. Supplier names that differ only in capitals or spacing are treated as the same supplier.

## Approval rules and spending limits

Admins can open **Settings → Edit rules**. Both amounts use the workspace currency. A blank second-review threshold keeps one independent approval for every submission. A blank order maximum leaves the order size unrestricted.

- At or above the second-review threshold, a requisition or purchase order needs two different independent reviewers. Allow for at least three accounts including the submitter. The first approval leaves the document in the approval queue. Either reviewer can reject the document before final approval.
- The review count is set at submission. Previously submitted documents keep their existing requirement. A rejected document must be revised and submitted again.
- The per-order maximum applies when submitting, approving and issuing a purchase order. An order exactly at the maximum is allowed. Buyers can save larger drafts for revision. **Return to draft** clears reviews and requires a new submission. Existing activity records remain available.
- These controls apply to each document individually. They do not track cumulative budget usage or convert amounts when the workspace currency changes.

### Working alone

By default another person must approve everything you submit. If you are the only user, choose **Just me** when you create the workspace, or open **Settings → Edit rules** and choose **Admins can approve their own**. Admins can then approve their own requests, orders and count adjustments. You still press Approve on requests and counts. On a purchase order, **Place order** saves, submits, approves and marks it issued in one press, and Activity records each step. **Save draft** keeps the order for later. The order maximum still applies. Other roles still need another reviewer. This setting cannot be combined with a second approval. Choose **Another person** to return to independent review if others join.

## Inventory and automatic replenishment

Open **Inventory** to add a SKU or load a production plan to create one item per material ID. Each SKU tracks whole units by warehouse and bin. Demand Desk items use the unit `ea`. Other inventory items may use custom units. **Remove item** deletes a SKU added by mistake, as long as it is not in the current plan and has no movements, counts, requests or orders beyond its opening stock.

1. A Buyer, Planner or Admin selects an item and chooses **Edit rules**. Set the supplier, unit cost, safety stock, reorder point, target, lot multiple and lead time in weeks. Keep the point at or above safety stock and the target above the point. Automatic mode requires a positive cost. New items start in manual mode.
2. A Receiver or Admin uses **Record movement** to issue stock, add stock from outside purchasing, or submit a single count for review. The exportable ledger records each posted movement, operator, timestamp and resulting balance. Use **Receiving** for PO deliveries to update both stock and incoming supply.
3. Select an inventory SKU on each tracked request or order line. Leave untracked lines unassigned. Eligible Demand Desk links from the previous version carry forward automatically.
4. **Automatic** mode evaluates rules when you save them, post movements, import a plan or change purchasing records. It creates a requisition in Approvals. Buyers still convert approved requests into orders, submit them for independent approval and mark them issued. No supplier messages or payments are sent.

Inventory position includes available stock, incoming quantities for eligible bins and external scheduled receipts from the base plan. At or below the reorder point, replenishment restores the target. For production items the app also calculates the base forecast's net requirement across the loaded weeks. It uses the larger requirement, rounds up to the lot multiple and schedules for the first forecast shortage or today plus lead time. Post actual consumption as stock issues and keep the plan current.

Outstanding requests, drafts and open orders for the SKU block duplicate automatic requests. Review increased demand manually while a document is pending. Rejection or cancellation pauses automation for affected SKUs until re-enabled. Suggestions above the order maximum are held for review. Simulated forecast increases and delays never drive automatic requests.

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

## Live Production Demand Desk

Open Demand Desk from the sidebar. The bundled version works on the shared server. The separate [Production Demand Desk](http://127.0.0.1:3000/) checkout on this PC also has the connector installed. Run `node server.mjs` in that checkout after restarting the PC if using the separate version. Sign in at 127.0.0.1 on port 4320 first and open or reload port 3000 using that same hostname and browser profile. The separate app retains its original offline mode without a session. Standalone edits made before connecting do not merge automatically.

To connect another copy of the original project, stop its server and run `node connect-desk.mjs "path-to-production-demand-desk"` from this folder. This installs two client scripts and updates the checkout’s HTML and static server. Restart both applications. The standard separate connector uses local ports 3000 and 4320. Remote teams should use the bundled /desk/ route on the team host.

- An Admin or Planner loads a base plan or demo. The first import initializes stock and rules for new SKUs. Later imports reuse live balances and rules by material ID, even across plan changes. Reserve each SKU for the same material. Exclude purchasing-managed receipts from the base plan.
- **Demand Desk → Remove plan** in Purchasing Manager takes the plan and its demand out of the workspace. Inventory items, requests and orders stay. Use it with **Remove item** to clear the demo.
- The clients check for updates about every 1.3 seconds while active. Decisions are shared in both directions by material ID, supplier and need week. A CSV import is available for offline records. Live demand takes precedence.
- Issued SKU lines add remaining supply to their expected week. Cancellation removes it. Partial and full deliveries move received units into stock. Live inventory shows outstanding document references and suggested quantities alongside the production outlook.
- Review excluded orders outside the plan horizon or beyond planning limits. Review revised demand against any existing requests. Use an original base plan for imports to avoid double counting.

## Access from other devices

The default listener is restricted to this PC. Complete local administrator setup first. Use one server and one database. Do not place the live SQLite file on a shared network drive.

For HTTPS on a private network, stop the previous server and configure these environment variables with your actual server address and certificate files. The example uses PowerShell.

```powershell
$env:PUBLIC_ORIGIN = "https://purchasing.example.com:8443"
$env:TEAM_IP = "192.168.1.10"
$env:TLS_CERT = "C:\certs\fullchain.pem"
$env:TLS_KEY = "C:\certs\private-key.pem"
node server.mjs
```

Use a certificate trusted by team devices for the configured hostname and restrict network access to authorized devices. For an existing HTTPS reverse proxy on this PC, set just PUBLIC_ORIGIN to the exact HTTPS origin without a trailing slash and proxy to 127.0.0.1:4320. Keep the browser Origin header intact. No external address or firewall rule is provisioned by the installer.

## Backups and testing

The default database is purchasing.sqlite beside server.mjs. PURCHASING_DB can specify an alternate path. While the server runs, it keeps a checked copy for each day in a `backups` folder beside the database. Today's copy is refreshed about once an hour after changes, and the newest 14 days are kept. An Admin can see the latest copy, or any failure, in **Settings**. Set PURCHASING_BACKUPS to another folder, such as a synced or external drive, so that a disk failure does not take the copies too. Copies there also carry a short code for the computer and database they came from, so several installations can share the folder. Run `node backup.mjs` for an extra snapshot at any time, such as before an upgrade. Those are never removed automatically. Neither kind contains active sessions. Protect backups as they contain account password hashes and business records. To restore, stop the server, preserve the current database and its sidecar files, and start with PURCHASING_DB set to a working copy of the snapshot. Settings → Export records exports purchasing data only.

### Shared data folder

To keep Purchasing Manager's data beside Ledger's and the Production Demand Desk's, set PURCHASING_DATA_ROOT to one folder that all the apps use. The database then lives at `purchasing/purchasing.sqlite` inside it and the daily copies in `snapshots/purchasing`. PURCHASING_DB and PURCHASING_BACKUPS still win when set, and without PURCHASING_DATA_ROOT nothing changes.

The folder must be on the computer's own disk. The server refuses to start if it is inside a Dropbox, OneDrive or Google Drive folder, because syncing a live database can damage it. It also refuses to start empty when a database is still beside server.mjs: stop the server, run `npm run backup`, move purchasing.sqlite into the `purchasing` folder, then start again. An optional `site.json` in the folder names the site, currency and time zone, and the server refuses a `site.json` that breaks the shared rules. See [docs/alignment/data-root.md](docs/alignment/data-root.md).

### Shared files

With PURCHASING_DATA_ROOT set and a `site.json` in that folder, each saved change also publishes the changed records to `outbox/purchasing` for the other apps to read, in the format of [docs/alignment/outbox.md](docs/alignment/outbox.md): suppliers, items, stock by bin, requests, orders and receipts. Files are only added, never changed, and `manifest.json` lists them with their checksums. The first start publishes everything already recorded. The app never reads this folder back as data, and demo workspaces publish nothing. An Admin can see the latest files, or why something was not shared, in **Settings**. A problem there never blocks a save, and the app retries every minute. Restart after editing `site.json`.

A few records need care when read elsewhere:

- Suppliers are matched by number, such as VEN-0001, never by name. Each supplier gets a number automatically.
- An order that is approved but not issued is shared as `pending_approval`, because the shared list has no separate word for it. Its `approvers` are filled in.
- Shared quantities are whole numbers and amounts are whole cents. An order or receipt with a quantity such as 2.5 is left out, or stays as last shared, and Settings lists it. Use a smaller unit to share it.
- Receipts from before undo was available have no line details and are left out. Receipts recorded before this version have no `received_by`.
- `mr` names the material requirement a line was [requested for](#requests-from-the-production-demand-desk), and is empty on other lines.
- Receipt lines give the bin as warehouse and bin together, such as `MAIN/GENERAL`.
- Delivery dates follow the computer's clock, so set it to the site's time zone.

The database keeps a copy of every published file, so a missing file is written again. If you restore an older database, restore `outbox/purchasing` from the same time. Otherwise the app finds files it does not know, stops sharing and says so in Settings, and overwrites nothing. To start sharing again from the restored records, stop the server and rename `outbox/purchasing`, then start it. The app writes a fresh set, and the other modules must import it from the beginning.

### Requests from the Production Demand Desk

When the Production Demand Desk publishes to the same shared data folder, **Requisitions** lists what production needs to buy, with the sales order or forecast it is for, the date it is needed, the date to order by and how much is still to be requested. The app reads `outbox/desk` every 15 seconds and never writes to it.

1. Give each purchased item the same item ID in both apps. An item that is not in Inventory is listed, but cannot be requested until it is added.
2. In the desk, choose **Purchasing → Use Purchasing Manager**, so it subtracts the stock and issued orders kept here. Without it, the list warns that the figures leave out this app's stock.
3. Open a row and choose **Create requisition** to check it first, or **Request all**, which makes one request for each supplier and date. Quantities are rounded up to the item's order multiple. The usual approvals still apply.

The same need is not requested twice. Requests and orders awaiting approval or issue are subtracted from what is still to request, including automatic replenishment for the same item. An issued order counts here until the desk has planned with it. Rejecting or withdrawing a request puts the need back on the list.

If a file is missing or was altered, the list keeps the last figures it could trust and says why. Demo workspaces do not show it.

### Bills from Ledger

Vendor bills and payments are recorded only in Ledger, so nothing is entered twice. **Invoices** lists the bills Ledger has for this app's orders with the amount, due date and status, and each order shows its own bills. The app reads `outbox/ledger` every 15 seconds and never writes to it.

1. Give both apps the same PURCHASING_DATA_ROOT folder with a `site.json` in it.
2. In Ledger, choose **Settings → Purchasing Manager → Read orders**.
3. In Ledger, enter each bill from its order under **Bills → Orders**. Correct, pay or void it there too.

**Awaiting delivery** means Ledger is holding payment until the goods are received here. **On hold** means Ledger could not check the order. An order with a bill in Ledger can't be cancelled until the bill is voided there. Undoing a delivery that Ledger has already paid for shows the paid bills and asks you to confirm. It does not change the bill or the payment.

Invoices recorded here earlier stay below that list. Finish those here and don't enter them in Ledger as well. Orders without a bill in Ledger work as before.

If a file is missing or was altered, the list keeps the last bills it could trust and says why. Demo workspaces do not show bills from Ledger.

### Arrivals from Shipping & Receiving

When Shipping & Receiving publishes to the same shared data folder, **Receiving** lists what reached the dock and has no receipt yet. The app reads `outbox/shipping` every 15 seconds and never writes to it.

1. Open the arrival. **Review receipts** means an existing receipt may already cover this delivery. Check the paperwork and any match in Shipping & Receiving. A match made there may be visible only there.
2. If the goods are already in the records, a Receiver or Admin can select the matching receipt and choose **Link receipt**, even on a fully received order. Purchasing shares the arrival number on a new revision of that receipt. Its original date, receiver and stock movements stay the same.
3. For new goods, choose **Receive a separate delivery** if a possible match was shown. Check the quantities, lots, serials and bins. The suggested quantity excludes damaged units. Confirm that this is a different delivery and choose **Record receipt** to add stock.

Purchasing suggests active, unlinked receipts on the same order dated on or after the arrival. The item and quantity kept must agree on each order line. For example, three wheels with one damaged can match a receipt for two. Lot numbers must agree and any serials kept must be among those that arrived. If the trace records cannot distinguish two lines for the same tracked SKU, check the order manually. Never receive goods again just to clear a row.

To correct a link added later, open the order, choose **Unlink** beside the receipt and enter a reason. This leaves the receipt and stock intact. Activity records the link and its removal. **Undo** reverses a delivery and removes stock. If the shared files fail validation, the last list remains visible and posting or linking from it pauses until the files are usable again.

An arrival can be posted once. Its number is shared on the receipt, so Shipping & Receiving marks it posted. Undoing the receipt puts the arrival back on the list. To correct an arrival, cancel it there and record it again. Deliveries can still be received without one.

If a file is missing or was altered, the list keeps the last arrivals it could trust and says why. Demo workspaces do not show it.

### Returns to vendors

Shipping & Receiving records goods that go back to a vendor. **Receiving → Vendor returns** lists each one that left. For an order in Purchasing, match the arrival to its receipt before deducting stock. If the goods were already recorded, use **Link receipt** to avoid receiving them twice. You can still enter zero for goods never stocked.

1. Open a row. Check the receipt, quantities and bins. Enter only the quantity that went into stock. If three wheels went back and two were damaged and never stocked, enter **1**. Enter **0** if none were stocked.
2. Press **Take out of stock**. For a linked arrival, Purchasing checks the order line, quantity remaining on the receipt, and any lot or serial numbers. If a shipment mixes stocked and unstocked serial numbers, correct only the stocked serials under **Inventory** and enter **0** for that line.

Each shipment is settled once. If Shipping cancels it, open the row again and choose **Put back in stock** to restore the same units, or **Already corrected** if you restored them by hand. An active stock deduction prevents undoing or unlinking that receipt. If Purchasing cannot verify the shipment files, the last list stays visible for review and stock changes for returns pause until the files are fixed.

The order keeps its received quantity, so order any replacement again. Record the vendor's credit on its bill in Ledger.

Run `node verify.mjs` for role, workflow, database restart and backup tests. With Chrome installed, `npm ci` and `npm test` also run two-session browser tests on port 4397 using an isolated in-memory database. The optional TEST_DESK environment variable selects a connected checkout for the browser test and requires ports 3000 and 4320 to be free. Lucide and Inter license files are included in assets.

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. The local server requests one backup even when team HTTPS access is enabled.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
