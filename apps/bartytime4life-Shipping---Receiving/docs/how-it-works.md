# How it works

Shipping & Receiving is a small web server that runs on your own PC, and a page in your browser that talks to it. What you save goes into one database file. What the other apps need goes into plain files next to it.

- [What happens when you save](#what-happens-when-you-save)
- [How the apps talk](#how-the-apps-talk)
- [From waiting to posted, from packed to delivered](#from-waiting-to-posted-from-packed-to-delivered)
- [How the numbers are worked out](#how-the-numbers-are-worked-out)
- [How often things happen](#how-often-things-happen)
- [What it leaves to other apps](#what-it-leaves-to-other-apps)
- [For developers](#for-developers)

![Where everything lives on the PC: the programs in one folder, your records in another, and backups in a third.](images/on-your-pc.png)

## What happens when you save

Say you count in 12 wheels and choose **Save arrival**.

1. **It's checked.** The order is still open, the date isn't in the future, the quantity is a whole number and no more than expected, and no serial number has been used before. If anything is off, nothing is saved. The message tells you what to put right, and what you typed stays on screen.
2. **It's saved in one step.** The arrival, its number, the line in the list of changes, and the text for the other apps are all written together. If the power fails halfway, all of it is there or none of it is.
3. **It's shared.** The text becomes a new file in the shared folder.
4. **The others pick it up.** Purchasing Manager lists the arrival within about a minute, ready to post into stock.

If you press the button twice, or try again after the connection dropped, you still get one arrival.

If the shared folder can't be reached, step 2 has already happened. Your record is safe, a notice says that it isn't shared yet, and the app tries again every minute until it is.

## How the apps talk

They don't open each other's databases, and they don't call each other over the network. Each app writes files in its own folder, and the others read them.

![A change reaches the other apps in three steps. A new file is added, the list beside the files gets its size and SHA-256 fingerprint, and each app checks every file against the list before using it. If everything matches, the records appear. If not, the app keeps the last good copy and says which file to look at.](images/shared-files.png)

```text
C:\SiteData\outbox\
    purchasing\   orders, items, vendors, stock, receipts    written by Purchasing Manager
    desk\         sales, and parts needed for builds         written by the Production Demand Desk
    ledger\       customers, vendor bills, payments          written by Accounting
    shipping\     arrivals and shipments                     written by this app
```

This is everything in one real file. It says that 6 wheels arrived for order PO-1002. The app writes it on a single line, and it's split here to be easier to read:

```json
{
  "spec": "0.2.3", "site": "smoky-hill", "module": "shipping",
  "type": "arrival", "id": "AV-0001", "rev": 1,
  "at": "2026-12-23T21:26:03Z", "by": "u-1",
  "record": {
    "id": "AV-0001", "status": "recorded", "kind": "purchase",
    "purchase_order": "PO-1002", "shipment": null,
    "arrived_date": "2026-12-23", "carrier": "Prairie Freight", "tracking": null,
    "lines": [
      {
        "line": 1, "po_line": 1, "item": "TRAIL-WHEEL",
        "qty": 6, "damaged_qty": 0, "lot": null, "serials": []
      }
    ],
    "updated_at": "2026-12-23T21:26:03Z", "updated_by": "u-1"
  }
}
```

Four rules make this safe to rely on:

| Rule | Why it matters |
| --- | --- |
| **One app keeps each record.** The others only read it | Two screens can't disagree about whose number is right |
| **Files are only added.** A correction is a new file, with a higher `rev` | You can always see what was said, and when |
| **Every file has a fingerprint.** It's checked before the file is used | A damaged, edited or missing file is noticed, not believed |
| **Records match by number**, never by name | “Cedar Creek” and “Cedar Creek Cycles” can't be mixed up |

If a file fails its check, the app names it at the top of the page, keeps showing the last good records, and pauses the steps that depend on it. Everything else carries on. [Which steps pause](suite.md#when-one-is-missing)

[Who keeps which record](suite.md#who-keeps-what) · [Read the files yourself](your-data.md)

## From waiting to posted, from packed to delivered

An arrival is **waiting** until Purchasing Manager posts a receipt for it. This app doesn't decide that. It reads the receipt and shows what it finds, so if the receipt is undone, the arrival is waiting again.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Waiting: saved
    Waiting --> Posted: receipt posted
    Posted --> Waiting: receipt undone
    Waiting --> Cancelled
```

A shipment goes from **packed** to **shipped** to **delivered**. If the carrier is already at the door, you can skip the first.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Packed: saved, still here
    [*] --> Shipped: saved, leaving now
    Packed --> Shipped: picked up
    Shipped --> Delivered: got there
    Packed --> Cancelled
    Shipped --> Cancelled
```

Cancelling always asks for a reason. Nothing is ever deleted: a cancelled record keeps its number and its reason, and the number isn't used again.

## How the numbers are worked out

![Two bars. Coming in: 60 brake sets ordered, 24 received, 24 waiting to be posted, 12 still expected. Going out: 30 Trail 29 bikes sold, 12 fulfilled, 6 packed, 12 still to ship.](images/quantities.png)

**Still expected** is what was ordered, less what Purchasing Manager has received, less what the dock has counted and nobody has posted yet. So the same box isn't expected twice while its receipt is on someone's desk.

**Still to ship** is what was sold, less what the desk counts as fulfilled, less what's packed here, less what left here in the last minutes and the desk hasn't counted yet. So nobody can pack the same bike twice, even if two people try at the same moment.

A customer's return counts once the desk has decided about it. If the units are still owed, they appear under **To ship** again.

## How often things happen

| About every | The app |
| --- | --- |
| 3 seconds | Looks for new tracking numbers, if you use UPS WorldShip or FedEx Ship Manager |
| 15 seconds | Brings the open page up to date. It waits while you're typing, or have a form or a menu open |
| Minute | Tries again to share anything that couldn't be shared |
| Hour | Saves today's backup again |
| Day | Starts a new backup, and keeps the newest 14 |

You're signed out after 8 hours.

## What it leaves to other apps

Knowing where the edges are saves you looking for a button that isn't there.

| This app doesn't | Because |
| --- | --- |
| Change stock | Purchasing Manager keeps bought parts, and the desk keeps finished goods. Each changes its own stock once, from what the dock recorded |
| Make invoices, credits or payments | Accounting does, from the shipments and returns recorded here |
| Create orders or sales | They come from Purchasing Manager, the desk and Sales |
| Buy postage or compare rates | That stays in UPS WorldShip or FedEx Ship Manager, with your own account |
| Ask UPS or FedEx whether something was delivered | Someone marks it as delivered. The tracking number is a link to the carrier's page |
| Send email | Copy the tracking number from the shipment. It also shows on the order in Sales |
| Let an AI read or change records | [Ask Qwen](ask-qwen.md) sees only what someone puts in its box, and can't save anything |
| Handle fractions of a unit | Quantities are whole numbers. An order for 2.5 yards is received in Purchasing Manager itself |

## For developers

Node.js 24 with its built-in SQLite, and plain JavaScript in the browser. There are no packages at run time and there's no build step.

| File | Does |
| --- | --- |
| `server.mjs` | Answers the browser on `127.0.0.1`, and refuses anything that isn't from the app's own page |
| `store.mjs` | The database, accounts, and every change the app can make |
| `receiving.mjs`, `shipping.mjs`, `returns.mjs` | The rules for each kind of record, without any database code |
| `checks.mjs` | R15, R16 and R18 |
| `reader.mjs` | Reads and checks the other apps' files |
| `outbox.mjs` | Writes this app's files |
| `carriers.mjs` | The files for UPS WorldShip and FedEx Ship Manager |
| `dataroot.mjs`, `snapshot.mjs`, `backup.mjs` | Finding the shared folder, and backups |
| `app.mjs`, `index.html`, `style.css`, `help.html` | What people see |
| `local-qwen.cjs`, `qwen.js`, `qwen.css` | [Ask Qwen](ask-qwen.md): the box on the page, and the one call to Ollama on `127.0.0.1` |
| `demo.mjs` | The [sample dock](../README.md#try-it-in-two-minutes) |
| `suite-*.cjs`, `*-drafts.js`, `restart-client.js`, `central-backup.cjs`, `CentralStorage.zip` | Shared copies from [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) for updates, drafts and the full backup. Change them there first |

![Bar chart of the automated tests by what they cover. 16 for UPS and FedEx files, 13 for shipping, 11 for receiving, 10 for returns, 9 for the checks, 9 for reading other apps' files, 6 for addresses, 3 for the shared rules, 3 for the sample dock and 1 for Ask Qwen.](images/tests.png)

The tests run on every change, on Windows and on Linux. Browser tests also open each screen in Chrome, Edge, Firefox and Safari, at phone, tablet and desktop sizes. `test/fixtures` holds files that the other apps' own code wrote, so a change that would stop the apps understanding each other is caught here.

The exact file format, the record fields and the numbering are in the [shared rules](alignment/README.md). The reasons behind the design are in the [integration plan](integration-plan.md).

---

Next: [The suite](suite.md) · [Your data](your-data.md) · [Security and privacy](security.md)
