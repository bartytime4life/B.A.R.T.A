# Troubleshooting

Find the words you see on the screen, and what to do about them.

- [The suite's setup](#the-suites-setup)
- [Connect the apps](#connect-the-apps)
- [It won't start](#it-wont-start)
- [Signing in](#signing-in)
- [Messages at the top of the page](#messages-at-the-top-of-the-page)
- [Messages when you save](#messages-when-you-save)
- [Something is missing](#something-is-missing)
- [UPS and FedEx](#ups-and-fedex)
- [Ask Qwen](#ask-qwen)
- [Backups and updates](#backups-and-updates)
- [Stop an app that has no window](#stop-an-app-that-has-no-window)
- [Ask for help](#ask-for-help)

> [!TIP]
> Red messages on a form mean that nothing was saved and nothing you typed is lost. Put right what it says and save again.

## The suite's setup

This is about **BusinessSuiteSetup.ps1**, the [first step of the install guide](install.md#1-run-the-installer). When it stops, the reason is just above the words **Setup incomplete**. Put that right and run it again. It keeps the apps that are already in, and never replaces a folder that may hold your records.

| It says, or does | Do this |
| --- | --- |
| It opens in Notepad | That's what a double-click does. Right-click the file and choose **Run with PowerShell**. On Windows 11 that can be under **Show more options** |
| **The download is damaged** | Run it again |
| **Backup setup is disabled in this environment** | `CENTRAL_BACKUP_ON_START` is set to `0`, and the suite needs its backup. Press **Start**, type **environment**, open **Edit environment variables for your account** and delete it |
| **Incomplete installation at …** | That app's folder lacks some of its files. Put the folder back from a [backup](backup-and-restore.md), or move it aside if it holds no records |
| **Registered folder missing at …** | An app was there before and is gone. Put its folder back. If you took it off on purpose, [tell the backup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-one-app-completely) first |
| **Multiple folders found for …** | There are two copies of that app side by side. Move one somewhere else |
| **The existing backup task is disabled or belongs to a different installation** | Turn on **Central Storage Backup** in Task Scheduler, and use the Windows account that first installed the suite |
| **The existing automatic update task is disabled** | [Turn updates back on](updates.md#choose-your-own-moment) |

The backup's own guide has [a few more](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/troubleshooting.md#the-installer).

## Connect the apps

When **Connect the apps** stops, it has changed nothing. Put right what it says, and choose it again from **Start → Business Suite**.

| It says | Do this |
| --- | --- |
| **Use a full path on this PC, such as C:\SiteData** | Start with the drive letter |
| **Use a folder, not a whole drive** | Add a folder name after `C:\` |
| **Choose a folder that Dropbox, OneDrive and Google Drive don't sync** | Pick another place. On many PCs, Desktop and Documents are inside OneDrive |
| **Use a folder on this PC's own disk** | A network drive won't do. The databases need a disk in this PC |
| **The apps already use …** | They're connected to that folder already. Choose the same one, or [move the records](install.md#move-to-another-pc) first |
| **The apps already use different folders** | Give every `…_DATA_ROOT` setting [the same folder](install.md#tell-the-apps-where-it-is), then try again |
| **These apps already have records** | It lists each file and where it goes. Close the apps, make a backup, move the files, then try again |
| **Enter a time zone such as America/Chicago** | Write it like that, with the capitals and the slash |
| **A desk ID has only small letters, digits, hyphens and underscores** | Copy the ID that's shown after the desk's name in the Production Demand Desk |

## It won't start

**The browser says it can't reach the page.** The app isn't running. Choose **Start → Business Suite → Shipping & Receiving**, wait a few seconds and reload. The address is <http://127.0.0.1:4340>, starting with `http` and not `https`.

**The black window shows an error.** Look for the line that starts with `Error:`.

| It says | Do this |
| --- | --- |
| **address already in use** | The app is already running, so just open the page. After an update it runs [without a window](#stop-an-app-that-has-no-window). If it's another program, close that one, or [choose another port](settings.md#settings-in-windows) |
| **The data root must be a full path** | Set `SHIPPING_DATA_ROOT` to the whole path, such as `C:\SiteData` |
| **is inside a synced folder** | Move the shared folder out of Dropbox, OneDrive or Google Drive. On many PCs, Desktop and Documents are inside OneDrive. Then correct the setting for every app |
| **site.json is not valid** | The rest of the line says which value is wrong. Compare it with [the example](install.md#make-the-folder) |
| **Existing data was found at … and none at …** | You have records from before the shared folder. Move that file to the place it names, then start again. [How to move](alignment/data-root.md#moving-an-existing-installation-into-a-data-root) |
| **PUBLIC_ORIGIN must be an https address** | Write it like `https://dock.example.internal`, without a slash at the end |
| **Node.js download checksum mismatch**, or it can't be downloaded | Check the internet connection and start again. If your company blocks downloads, install Node.js 24 from [nodejs.org](https://nodejs.org) yourself |

After you change a setting in Windows, close the app and start it again. If it still sees the old value, sign out of Windows and back in.

## Signing in

| It says | Do this |
| --- | --- |
| **The login or password is not right** | Check Caps Lock. An Admin can give you a new password under **Settings → People** |
| **Too many tries. Wait a minute** | Wait a full minute, then try once, slowly |
| **Create the first account on this computer, before setting PUBLIC_ORIGIN** | Start the app without that setting, create the account at <http://127.0.0.1:4340>, then set it again |
| **Unknown address** | You opened the app under a name it doesn't know. Use the address in `PUBLIC_ORIGIN`, or `127.0.0.1` on the PC itself |
| **This request didn't come from the app** | Reload the page and sign in again. If it keeps happening on a phone, the address in the browser isn't the one in `PUBLIC_ORIGIN` |

If the only Admin has forgotten their password, choose **Forgot your password?** on the sign-in page and enter their recovery code. Without a code there's no way to reset it from inside the app. [Ask for help](#ask-for-help) before you try anything with the files.

## Messages at the top of the page

A yellow box means that the app can work, but something around it can't.

| It says | What it means and what to do |
| --- | --- |
| **Set SHIPPING_DATA_ROOT to the folder Purchasing Manager uses, then restart** | The app doesn't know the shared folder yet. Choose [Connect the apps](install.md#2-connect-the-apps), or [set it by hand](install.md#tell-the-apps-where-it-is). Then close the app and start it again |
| **Add site.json to the shared folder, then restart** | The folder is there, but not the file that names your business. Notepad may have called it `site.json.txt`. [Make it](install.md#make-the-folder) |
| **Purchasing Manager hasn't shared any files yet** | Open Purchasing Manager and check that `PURCHASING_DATA_ROOT` is the same folder. It shares by itself once that's set |
| **Production Demand Desk hasn't shared any files yet** | In the desk, open **Settings → Export files** and choose **Turn on** |
| **Accounting hasn't shared any files yet** | In Accounting, open **Settings → Shipping & Receiving** and share customers. If you don't use it, you can ignore this |
| **Your records are saved, but not shared** | The app can't write to the shared folder. Is the drive full, or the folder open in another program? It tries again every minute, and nothing is lost |
| **… was not written from this database** | The database and the shared files come from different times, usually after a backup was put back. Nothing was overwritten. [Put it right](backup-and-restore.md#put-a-backup-back) |
| **Records were already shared as site …, and site.json now says …** | Someone changed `site` in `site.json`. Change it back |
| **…'s manifest.json was refused: it belongs to another site** | Two businesses are sharing one folder, or `site.json` was changed. Each business needs its own folder |
| **… can't read its format** | The other app is newer or older than this one. [Update both](updates.md) |
| **… was refused: its contents changed after it was written** | Someone or something edited a shared file, or the disk damaged it. See below |
| **… was refused: it is missing**, or **file … is missing before it** | A shared file was deleted or moved. See below |
| **… was ignored because manifest.json doesn't list it** | An extra file is in the folder. If you copied it there, move it out |
| **Can't exchange files with UPS WorldShip** or **FedEx Ship Manager** | Shipping works without it. See [UPS and FedEx](#ups-and-fedex) |

### A shared file is damaged or missing

The message starts with the file's name, such as `purchasing.receipt.000012.jsonl`. Don't edit the file, and don't touch `manifest.json`.

1. If the file is still there, move it out of its folder under `outbox`. Keep it until this is over.
2. Get the original back from the app that wrote it:

| The name starts with | How the original comes back |
| --- | --- |
| `shipping.` | By itself. This app writes it again within a minute |
| `purchasing.` | Close Purchasing Manager and start it again |
| `desk.` | In the desk, open **Settings → Export files** and choose **Publish now** |
| `ledger.` | Copy the file with the same name from the newest ZIP in `Central Storage Backups` |

3. Reload the page. The message is gone once the file is right.

If it happens again, check the disk, and ask who or what else opens that folder.

## Messages when you save

### Receiving

| It says | Do this |
| --- | --- |
| **That order isn't open for receiving** | It was closed, cancelled or received in full in the meantime. Reload, and check it in Purchasing Manager |
| **Enter the date the goods arrived. It can't be in the future** | Check the year. “Today” follows the time zone in `site.json` |
| **Enter a whole quantity** | No fractions or empty boxes. Enter 0 for a line that didn't come |
| **Damaged units … can't be more than arrived** | Damaged units are part of what arrived. If 10 came and 2 are damaged, enter 10 and 2 |
| **Enter the lot …** | This item is tracked by lot. If two lots came, record two arrivals |
| **Enter one serial number for each unit** | The message says how many it needs and how many you entered. Put a space, a comma or a new line between them |
| **Serial … is entered twice or is already on another arrival** | Read the label again. If the number really was used before, find that arrival and correct it |
| **More arrived than expected** | Count once more. If it's right, tick **More arrived than expected** and save |

### Shipping

| It says | Do this |
| --- | --- |
| **That sale has nothing left to ship** | Someone else packed it, or the sale changed. Reload |
| **Only … left to ship** | Lower the quantity. If the customer ordered more, change the sale in the desk first |
| **The customer or delivery address changed** | Reload, and read the new address before you write a label |
| **Choose the customer, or “Not in this list”** | [Which one to choose](shipping.md#the-customer-isnt-filled-in) |
| **Can't verify sales in Production Demand Desk** | Its files are missing or damaged, so packing waits. Look at the box at the top of **To ship** |
| **Sale … changed or is no longer confirmed** | Look at it in the desk before the box leaves. Cancel the shipment if the order is off |
| **Packed and fulfilled units exceed sale …** | The sale was cut after packing. Cancel a packed box, or have the sale corrected |
| **The delivery address changed or can't be verified** | Confirm where it goes, then cancel the shipment and pack it again |
| **The carrier or tracking number changed** | A label was printed or voided while the form was open. Reload and compare it with the box |
| **Withdraw the existing label before changing carriers** | Choose **Don't use …** on the shipment first, and void the label in the carrier's program |

### Returns and cancelling

| It says | Do this |
| --- | --- |
| **This arrival is posted. Undo its receipt in Purchasing Manager first** | In that order: the receipt there, then the arrival here |
| **Goods from this arrival went back to the vendor** | Cancel that shipment first |
| **Goods from this shipment came back** | Cancel that return first |
| **This shipment was delivered or is already cancelled** | A delivered shipment stays. If the goods come back, record a return |
| **Only … can still come back** or **go back** | The rest already has. Look for an earlier return |
| **Check the receipt files in Purchasing Manager** | They're missing or damaged. See the box at the top of the page |

**Reload the page and try again**, or **Something went wrong. Nothing was saved**, are rare. If the second one comes back, the black window says more.

## Something is missing

**An order isn't under Expected.** In Purchasing Manager, is it issued? Drafts and orders waiting for approval aren't shown, and neither are orders that were received in full. An order with a fraction in it, such as 2.5 yards, can't be shared. Receive it in Purchasing Manager itself.

**A sale isn't under To ship.** In the desk, is it confirmed, and does it have units left? Forecasts aren't shown. Neither are units that are already packed here.

**An order from Sales isn't under To ship.** Sales sends it to the desk first. If it says **Confirmed** in Sales, open it and choose **Send to Desk**. If it says **Retry needed**, start the desk, then choose **Retry remaining**.

**An arrival stays on Waiting to be posted.** Someone has to post its receipt in Purchasing Manager, under **Receiving → Arrivals to post**. If they already did it by hand, they can [link the receipt](receiving.md#fix-a-mistake).

**A shipment stays on Not taken out of stock.** Open **Sales & POS** in the desk. It takes the units out by itself if one location has enough. Otherwise it asks someone to choose.

**The page looks out of date.** It refreshes every 15 seconds, but not while you're typing or have something open. Reload it.

## UPS and FedEx

**The number isn't found in the carrier's program.** The shipment must be packed, and sent there with its **Label with** button. If it was, check that the program uses the folder shown under **Settings → Carrier software**.

**The tracking number doesn't come back.** Type it under **Mark as shipped** so the box can go. Then open `Shipped.csv` in that folder with Notepad. If there's no line for the shipment, the export in the carrier's program needs another look.

**Its first line must name the columns ShipmentID, TrackingNumber, Voided.** Someone saved the file from Excel or changed its first line. Close the carrier's program, delete `Shipped.csv`, and the app makes a new one.

[The whole setup, step by step](carriers.md)

## Ask Qwen

**No local answer.** Ollama isn't running on the PC, or it doesn't have the model yet. It isn't needed for anything else, so you can also leave it. [All its messages](ask-qwen.md#what-the-messages-mean)

## Backups and updates

**Settings says the last backup failed.** The message says why, and it's usually a full disk. The app tries again every minute.

**Central Storage Backup shows a problem.** See [If a backup fails](backup-and-restore.md#if-a-backup-fails). Look at this soon, because **updates wait until a full backup works**.

**An update didn't happen.** Open `status.txt` in `%LOCALAPPDATA%\Programs\Business Suite\Updates`. [What it says](updates.md#see-what-happened)

**A new version misbehaves.** [Go back to the last one](updates.md#if-a-new-version-causes-trouble), and tell us.

**“Applying update. Your work will reopen automatically.”** Leave the page open. What you typed was kept, and comes back in a few seconds. If the page stays like that for more than a few minutes, start the app from the Start menu.

**“Draft storage unavailable or full.”** The browser can't keep half-filled forms right now. Finish and save what you're doing before you close the tab.

**“Central draft backup unavailable. Keeping this browser copy and retrying.”** or **“Google Drive is unavailable. Using local drafts.”** Your half-filled form is safe in this browser. Only its second copy has to wait. Carry on, and it catches up by itself.

**“Recovered draft — the original editor or record changed.”** You left a form half-filled, and the record or the page has changed since. The box shows what you had typed. Copy what you still need, then choose **Discard recovered draft**.

## Stop an app that has no window

After an automatic update, the app runs in the background. The easiest way to stop it is to sign out of Windows.

To stop only this one, open PowerShell and run:

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4340 -State Listen).OwningProcess
```

Start it again from the Start menu. Save open forms first.

## Ask for help

[Open an issue](https://github.com/bartytime4life/B.A.R.T.A/issues). It helps to include:

- what you did, and the exact words on the screen
- the message in the black window, if there is one
- whether you use the whole suite or only this app
- the date the app was last updated. It's in `status.txt`, under `%LOCALAPPDATA%\Programs\Business Suite\Updates`

Issues are public. Leave out customer names, addresses and order numbers, and look at a screenshot twice before you add it. The [sample dock](../README.md#try-it-in-two-minutes) is a good place to show a problem without showing your records.
