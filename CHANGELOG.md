# What changed

The newest first. The suite updates itself, so you don't need to do anything for these. [How updates work](docs/updates.md)

## December 23, 2026

### Try it, and find your way

- **A sample dock.** Double-click `Demo.cmd` to open the app with a made-up bike maker's two weeks of deliveries and shipments. Nothing you do there is kept. [Try it](README.md#try-it-in-two-minutes)
- **Help inside the app.** Every page has a **Help** link, and it works without the internet.
- **Bars show where every unit is.** Each order shows what's received, waiting and expected. Each sale shows what's fulfilled, packed and still to ship.
- **New guides** for installing, updating, backing up, uninstalling and every daily task, with pictures. They're in [docs](docs/README.md) and in the [wiki](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/wiki).
- **Two pages to print.** A [dock card](docs/dock-card.pdf) to hang by the door, and a [brief](docs/brief.pdf) to pass on.
- **Your records in a spreadsheet.** A small script turns the shared files into two spreadsheets. [Your data](docs/your-data.md)

### Nothing half-typed is lost

- **Forms survive.** If the browser, the PC or the app restarts while you're filling something in, it comes back as you left it.
- **Copies of unsaved forms** are kept in Central Storage Backup. If you connect Google Drive there, another PC can pick them up.
- **Updates wait for a quiet moment.** The app restarts when no save is under way, and brings back what you were typing.

### Simpler setup

- **Node.js and Python come by themselves.** If the PC doesn't have them, setup fetches them from their makers and checks them first.

## December 22, 2026

The first version, and most of what the app does today.

### Receive

- See open orders from Purchasing Manager, and record what arrived: quantities, damage, lots and serial numbers.
- Purchasing Manager posts the receipt from what you counted, and the arrival shows it.

### Ship

- See sales from the Production Demand Desk, pack them in as many boxes as needed, and mark them as shipped and delivered.
- The desk takes the units out of stock, and Accounting offers the invoice.
- Before pickup, the app looks at the sale and the address again. If either changed after packing, the box stays.
- Ship to a buyer that Accounting doesn't have yet.

### Returns

- Record what customers send back, and what you send back to vendors.
- Goods can't go back before they arrived, and a serial number can't be used twice.

### Checks

- Find deliveries nobody posted, receipts that don't match the count, and sales that shipped too much. Close one with a reason, and it comes back if the numbers change.

### UPS and FedEx

- Send a packed shipment to UPS WorldShip or FedEx Ship Manager, and get the tracking number back. It's optional.

### The suite

- Sales, Operations and Workflow can follow arrivals and shipments.
- Central Storage Backup is installed with the app and makes a full backup each day.
