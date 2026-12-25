# What changed

The newest first. The suite updates itself, so you don't need to do anything for these. [How updates work](docs/updates.md)

## Not released yet

- **A way back in for the only Admin.** Make a recovery code under **Settings**, write it down, and use it to choose a new password if you forget yours. [How it works](docs/settings.md#people)

## December 24, 2026

- **Ask Qwen.** An optional AI helper that runs on your own PC. Select some text, ask about it, and check the answer against the records. It can't change anything. [How to set it up](docs/ask-qwen.md)
- **Connect the apps.** One new entry in the Start menu makes the shared folder and points the apps at it. It used to take a text file and seven settings. [Install](docs/install.md#2-connect-the-apps)
- **Four more apps in the suite:** Maintenance, Compliance & Safety, Continuing Education & Training, and Payroll. If you already have the suite, [run the installer once more](docs/updates.md#add-an-app-thats-new-in-the-suite) to add them.
- **Updates wait for the tests.** An app whose tests fail stays at its last good version, and the others still update.
- **A setup you can read.** The suite's installer is now a short script, so you can look at it in Notepad before you run it. [Install](docs/install.md#1-run-the-installer)
- **A clearer menu on phones.** The six pages come first, and **Help** and **Sign out** sit below them.
- **Nothing hides under Ask Qwen.** On a phone its button covered part of the last item on a page. Pages now end above it, and short messages use the whole width.
- **Date fields fit on iPads and iPhones.** Safari drew them wider than their column, so on an iPad they ran into the next field.
- **Half-filled forms are kept with only this app too**, not only with the whole suite.
- **A newer backup program comes with the app.** It doesn't stop at an app that nobody has opened yet, finds the records of Sales in their new folder, and lets apps clear out their own old copies.
- **Tested on Windows too.** Every change now runs the app's own tests on one of GitHub's Windows machines, as well as on Linux.
- **Something to try before you install.** [Count a delivery](docs/dock-count.html) is one small example that works offline. The [demo kit](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip) has one for each app.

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
