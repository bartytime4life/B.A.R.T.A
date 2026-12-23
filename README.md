# Shipping & Receiving

Records what arrives at and leaves the dock and shares it with [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager), [Accounting](https://github.com/bartytime4life/Accounting) and [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk).

The [integration plan](docs/integration-plan.md) says how these four apps fit together. Two more use the same shared folder:

- [Sales](https://github.com/bartytime4life/Sales) takes the order and hands it to the desk. It then appears here under **To ship** with its Sales number, such as SO-1001. Sales shows the shipment, carrier and tracking number on the order.
- [Operations](https://github.com/bartytime4life/Operations) compares the records of all the apps, including arrivals, shipments and returns from here. It changes nothing.

Neither needs a setting in this app. Sales has a [guide to running them all together](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md).

## Start

On Windows, run **Launch.cmd** to start the server with automatic Node.js setup. For manual startup, use [Node.js 24 or later](https://nodejs.org).

1. Choose the folder Purchasing Manager already uses as `PURCHASING_DATA_ROOT`. If there isn't one, create a folder on this computer's own disk, outside Dropbox, OneDrive and Google Drive.
2. Put a `site.json` in it. Copy [the example](docs/alignment/site.example.json), then change the site, name and time zone.
3. Set `PURCHASING_DATA_ROOT` for Purchasing Manager and `SHIPPING_DATA_ROOT` for this app to that folder. On Windows, run this once for each name, then open a new window:

   ```powershell
   [Environment]::SetEnvironmentVariable("SHIPPING_DATA_ROOT", "C:\SiteData", "User")
   ```

4. Restart Purchasing Manager. Run `node server.mjs` here and open <http://127.0.0.1:4340>.
5. Create the first account. It is an Admin and can add people under **Settings**.

If Purchasing Manager already has records, follow [Moving an existing installation](docs/alignment/data-root.md#moving-an-existing-installation-into-a-data-root) before setting its folder.

## Receive a delivery

1. **Expected** lists the orders issued in Purchasing Manager, with what is still on its way. Choose **Record arrival**.
2. Enter what arrived. Lots and serial numbers are asked for when Purchasing Manager tracks the item that way. Record each lot as its own arrival.
3. In Purchasing Manager, open the arrival under **Receiving → Arrivals to post**, choose the bins and record the receipt. This app never changes stock.
4. The arrival shows as posted here within a minute.

If the delivery already has a receipt, check the order, quantities and tracking details in **Receiving** in Purchasing Manager. Choose **Link receipt** there when it matches. This shares the arrival number with Shipping and Operations without adding stock twice. On older installations, choosing a receipt here under **Arrivals** creates a match visible only in Shipping.

Use **Remove manual match** to correct a link you made here. In Purchasing Manager, **Unlink** corrects a link added later and leaves stock alone. **Undo** reverses a delivery. When Shipping can't verify the receipt files, it pauses matching and cancellation of purchase arrivals until it can check again.

To correct an arrival, cancel it with a reason and record it again. If its receipt is undone in Purchasing Manager, the arrival goes back to waiting.

## Ship a sale

To set up, turn on **Settings → Export files** in Production Demand Desk, with `DESK_DATA_ROOT` set to the shared folder. In Accounting, set `LEDGER_DATA_ROOT` and choose **Settings → Shipping & Receiving**. Accounting is optional. Without it, shipments have no customer list and no invoices.

1. **To ship** lists the sales with units still to send. Lines with the same customer and customer order are listed together. Choose **Ship**.
2. Check the address and quantities, then save. If the sale doesn't name one of Accounting's customers, choose who it is, or **Not in this list** when Accounting doesn't have the buyer yet. Don't pick a similar name: Sales flags the order, and the invoice would go to the wrong customer. Tick **Packed, but not picked up yet** to hold the units until the carrier comes, then choose **Mark as shipped**.
3. The desk takes the units out of stock. The shipment says so within about a minute. If it doesn't, open **Sales & POS** in the desk, which may be asking where the goods were taken from.
4. In Accounting, **Invoices → Shipments** creates the invoice.

A sale can go out in several shipments. You can't ship more than was sold, so if the customer ordered more, change the sale in the desk first.

**At pickup**, Shipping checks every packed line against the latest shared sale. If the sale has changed or there aren't enough units left, the whole shipment stays packed. Check the order in the desk, then retry or cancel and repack. If the sales files are missing or incomplete, the last readable sales may still appear, but packing and pickup for sales pause. Vendor returns remain separate.

Orders going to different addresses appear separately under **To ship**, even when the order reference is the same. Changing the customer replaces an automatically filled address. Choosing **Not in this list** clears it. Addresses from the desk and addresses you type stay in place.

If the buyer or destination changes at the desk while the form is open, reload and review the sale before saving. If the address changes after packing, the shipment stays packed. Confirm the destination, cancel and pack it again. An address entered at the dock stays valid while the desk's address is unchanged.

The available quantity includes other packed reservations and counts dispatched units once. A replacement becomes available when the desk counts both the original shipment and its return. If the desk still counts a cancelled return, wait for the corrected sale before shipping again.

To correct a shipment, cancel it with a reason. The desk puts the units back in stock. If it was invoiced, void that invoice in Accounting. A delivered shipment can't be cancelled.

## Print labels with UPS or FedEx software

This is optional and off until an Admin turns it on under **Settings → Carrier software**. Choose a packed shipment to send to UPS WorldShip or FedEx Ship Manager on this computer. Shipping checks the sale before it shares the address and again at pickup. Tracking numbers come back automatically. [Setting it up](docs/carriers.md) takes one connection for each program.

## Take goods back from a customer

1. Under **Shipments**, open the one the goods came from and choose **Customer returned goods**. Enter how many came back and how many of those are damaged.
2. In Production Demand Desk, **Sales & POS** asks whether the units are refunded or still owed. Good units go back into stock there. Units still owed appear under **To ship** again.
3. In Accounting, **Invoices → Shipments** shows what to credit if the units were already invoiced.

To correct a return, cancel its arrival with a reason. The desk undoes it.

## Return goods to a vendor

1. Under **Arrivals**, open the one the goods came in on and choose **Return to vendor**. Enter the address, the quantities or serial numbers, and save.
2. Use the day the goods left, on or after their arrival. For a packed return, enter the date at pickup. Check any repeated serial numbers on the original arrival before sending a return. Each serial can identify only one unit of the same item, even across separate order lines.
3. In Purchasing Manager, match the arrival to its receipt before deducting stock. Under **Receiving → Vendor returns**, enter only the quantity that went into stock. If three went back and two were never stocked, enter **1**. Enter **0** for a line where none were stocked.

Only lines with an item ID appear in the return form. Other lines can still be received. Handle their returns and any goods received without an arrival here directly in Purchasing Manager. The order keeps its received quantity, so order any replacement again.

## Checks

Open **Checks** to compare dock records with the latest shared files. Choose **Open** on a finding to review the arrival or shipment. Choose **Check again** after correcting the source record.

- **R15** flags purchase arrivals more than two site calendar days old without a linked posted receipt. Look for an existing receipt before posting.
- **R16** compares the posted receipts for an arrival by order, line and item. It adds split bins together and allows damaged units to be kept or left out.
- **R18** compares shipped and delivered units with each sale, subtracting customer returns the desk has recorded. Packed and cancelled shipments and vendor returns do not count.

Each finding goes away once the records agree. If they never will, close it with a reason. It opens again if the figures change. Missing or incomplete files are listed separately. Check **R17** in Accounting, which holds the invoices.

## Roles

| Role | Can do |
| --- | --- |
| Admin | Everything, including people |
| Receiver and shipper | Everything a receiver and a shipper can do |
| Receiver | Record, match and cancel arrivals and customer returns. Close checks on receipts |
| Shipper | Record, send and cancel shipments and vendor returns. Close checks on units shipped |
| Viewer | Look only |

## Shared files

Arrivals and shipments are published to `outbox/shipping` in the shared folder, in the format of [docs/alignment/outbox.md](docs/alignment/outbox.md). Notes and people's names are not shared. Shipments include the address they went to. The app only reads `outbox/purchasing`, `outbox/desk` and `outbox/ledger`. If a file there is missing or altered, it shows a warning and the records from before that file.

`docs/alignment/` here is version 0.2.3, which adds what returns need. The same version goes to the other three repositories. It only adds, so nothing they did before changes.

## Settings

| Variable | Use |
| --- | --- |
| `SHIPPING_DATA_ROOT` | The shared folder. Needed to see orders and record arrivals |
| `SHIPPING_DB`, `SHIPPING_BACKUPS` | Put the database file or backups somewhere else |
| `PORT` | Default 4340 |
| `PUBLIC_ORIGIN` | The `https://` address of a proxy on this computer, so phones can connect. Create the first account before setting it |

## Backups

A checked copy is saved each day in `snapshots/shipping` in the shared folder, refreshed hourly. The newest 14 days are kept. Run `npm run backup` for an extra copy that is never removed. Copies hold password hashes and business records, so keep them private.

To restore, stop the app, move `shipping/shipping.sqlite` and any `-wal` and `-shm` files beside it out of the way, and put the copy there as `shipping.sqlite`. Restore `outbox/shipping` from the same time. Otherwise the app finds files it doesn't know, stops sharing and says so, and overwrites nothing.

## Tests

`npm test` needs nothing installed. `npm ci` and `npm run test:browser` drive the app in Chrome. The sample files in `test/fixtures` were written by the other apps' own code and hold made-up records.

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. Keep the database and published outbox together when recovering the site.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
