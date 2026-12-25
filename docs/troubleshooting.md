# Troubleshooting

Find the message or the symptom. Nothing on this page changes your records, because Operations only reads them.

[It does not start](#it-does-not-start) · [The page](#the-page) · [A source app](#a-source-app) · [Numbers and items](#numbers-and-items) · [Setup on Windows](#setup-on-windows) · [Backups](#backups) · [Updates](#updates) · [Daily summary](#daily-summary) · [Get help](#get-help)

## Try these first

1. Select **Refresh**. A file can be mid-write while Operations reads it.
2. Look at the top right. **Sample data** means no site is connected. **Local site** means your own records.
3. Open **Checks & feeds** and select any app that is not **Verified**. The reason is shown there.
4. Read the window that Operations runs in. Problems are printed there in words.

## It does not start

| Message | What to do |
| --- | --- |
| The browser cannot reach the page | Operations is not running. Open it from **Start > Business Suite** or with **Launch.cmd**, and keep its window open |
| `listen EADDRINUSE: address already in use 127.0.0.1:4350` | Another copy is already running, perhaps the sample or one without a window. Try [the page](http://127.0.0.1:4350/) first. To replace that copy, [stop it](uninstall.md#stop-operations). To run both, add `--port 4352` |
| `Unknown option '--x'` | Run `node server.mjs --help` for the list |
| `Invalid port.` | Use a number from 1 to 65535 in `--port` or `OPERATIONS_PORT` |
| `Empty data root. Use --demo for sample data.` | `operations-root.txt`, `OPERATIONS_DATA_ROOT` or `--root` is there but blank. Fill it in or remove it |
| `Choose either --demo or --root.` | Use one of the two |
| `Choose a real data root before using --watch.` | Daily summaries need a real site. [Name its folder](connect.md#3-tell-operations) |
| `Use --demo or configure an Operations data root.` | `--report` needs a site, or `--demo` for the sample |
| `site.json — …` | The site folder cannot be used. See the next table |

### When the site folder is refused

Operations stops instead of showing sample data as if it were yours. The words after `site.json —` say why.

| Reason | What to do |
| --- | --- |
| Choose an absolute data root. | Give the full path, such as `C:\SiteData`, without quotation marks |
| The data root must be an existing directory, not a link. | Check the spelling. Name the real folder, not a shortcut or link |
| Missing file, link or non-regular file. | The folder has no `site.json`. Check that you named the right folder, the one that also holds `outbox` |
| Choose a local data root outside synced folders. | Part of the path is Dropbox, OneDrive or Google Drive. [Move the site](alignment/data-root.md#moving-an-existing-installation-into-a-data-root) to a normal folder |
| Invalid JSON. | A comma, bracket or quotation mark is wrong. Compare the file with the [example](alignment/site.example.json) |
| Expected a 0.2.x site definition. | `spec` is missing or belongs to another version |
| Unsupported site currency. | Only `USD` works today |
| Invalid site ID. | Use lower-case letters, digits and single hyphens, at most 40 characters |
| Unknown site time zone. Expected UTC or an IANA time zone. | Use a name such as `America/Chicago` |

[Every rule for this file](alignment/data-root.md#sitejson) is in the contract. Do not change `site` on a site that already has records.

## The page

| You see | What to do |
| --- | --- |
| **Sample data**, but you connected a site | Close every Operations window and start it again. Settings are read only at the start. If you used `operations-root.txt`, check that it sits beside `server.mjs` and is not named `operations-root.txt.txt` |
| **Local access only.** | Use `http://127.0.0.1:4350/` with the numbers. `localhost`, other names and other computers are refused |
| **Report unavailable.** | The site folder or `site.json` went away or changed while Operations was running. Check the folder, read the terminal and select **Retry** |
| `Site changed. Restart Operations to switch sites.` in the window | `site.json` now has a different site ID. If that is intended, restart Operations |
| The page says it was updated, or looks different | Operations [updated itself](install.md#updates). Reload the page if something looks out of place |
| A list is empty | A filter or search is still set. Clear the search box and choose **All** |
| It is slow to refresh | It reads the whole history each time. [How it reads](how-it-works.md#what-to-know-about-its-limits) |

## A source app

Open **Checks & feeds** and select the app.

### No feed

The app has shared nothing with this folder. Work through these in order:

1. Is the app's `_DATA_ROOT` set to the **same folder** as Operations? [Every app's setting](connect.md#2-point-each-app-at-it)
2. Was the app restarted after that? It reads the setting only when it starts.
3. Was its first-time setup finished? Purchasing needs a workspace, Shipping an account, and Ledger an account and a company.
4. Does it need sharing turned on? Demand Desk has a switch, and Ledger needs **Read orders**.
5. Is it the right kind of workspace? Purchasing demo workspaces and the single-user edition of Ledger, on port 8765, do not share.
6. Is an older setting in the way? `PURCHASING_DB`, `DESK_DB`, `SHIPPING_DB` and `LEDGER_DATA` win over the shared folder.
7. Is there anything to share yet? A new app has no files until its first record.

**An app keeps asking you to set it up?** Then its setup was not finished, or it is looking in a different folder than before. Read any message on that screen, and check the address, the Windows account and the settings above. Do not create a second workspace or company to get past it. That would split your records.

### Rejected

One file did not pass its checks, so nothing from this app is used. The other apps still work. The reason names the file, and the line where that helps.

| Reason | Likely cause |
| --- | --- |
| Manifest changed during read. File changed during read. Unlisted JSONL batch. | The app was saving at that moment. Select **Refresh** |
| Missing manifest.json for existing batches. | The folder was copied in part, or the app stopped while saving |
| Listed batch is missing. Missing or repeated batch number. | A file was deleted, moved or restored from another day |
| Byte count mismatch. SHA-256 mismatch. Record count mismatch. | A file was edited, damaged or only partly copied |
| Expected LF line endings. | An editor or a copy tool changed the line endings |
| Wrong site, module, record type or version. | The files belong to another site, or one app writes to another app's folder |
| Missing, repeated or out-of-order revision. | Files from two different copies of the app are mixed |
| Currency differs from site. | A record is not in US dollars |

If **Refresh** does not clear it:

1. Open the source app and read its own notices.
2. Restore that app's **complete, matching set** from a [backup](backups.md#restore-for-real): its database and its `outbox` folder from the same moment.
3. If you copied the folder, copy it again with every file and each `manifest.json`.

> [!CAUTION]
> Never edit a file in `outbox` to make a check pass. The fingerprint is there so that a changed record cannot slip through.

### Verified, but records are missing

- The app may not share that kind of record. [What each app shares](suite.md#how-the-apps-are-linked)
- Ledger shares only bills for orders it read from Purchasing.
- A Sales order appears once Demand Desk has accepted a line and shared it.
- Select the app to see the time of its latest record. A verified file can be days old.

## Numbers and items

| Question | Answer |
| --- | --- |
| Why is there a dash? | The evidence is missing or two records conflict. It is not a zero. Open the line to see which |
| Why is an arrival still listed when I matched it? | A match made inside Shipping stays there. Choose **Link receipt** in Purchasing |
| Why does an office order ask for a material need? | Tick **Not for production** on the order in Purchasing |
| Why does a cancelled shipment stay in the list? | The outcome is not shared, so Operations cannot see it. [Three reminders stay on purpose](checks.md#when-an-item-goes-away) |
| Why did an item vanish? | The records agree now, or a feed went missing. Check **Checks & feeds** |
| Why are **Received** and **Posted** different? | Older receipts may not have been shared line by line. [What each figure counts](user-guide.md#an-order-line) |
| Why is **Open bill balance** lower than in Ledger? | It covers only the bills Ledger shares, which are those for shared orders |
| Why is a check **Unavailable**? | It says what it needs when you select it. R12, R13 and R17 need [Ledger's summary](checks.md#what-ledger-says-about-its-books): update Ledger, connect it, and leave it open for a minute. R14 has nothing to go on yet |
| Why is a sale's **Remaining** a dash? | The pack, the shipment or a return does not agree with the sale. The sale's own page says which |

## Setup on Windows

| Message | What to do |
| --- | --- |
| `… is not digitally signed` or `running scripts is disabled` | The ZIP was not unblocked. Delete the extracted folder, right-click the ZIP, choose **Properties**, tick **Unblock** and extract it again. A company policy can also block scripts. Ask your administrator |
| Windows protected your PC | The setup files are not code-signed. [Check your download](install.md#install-the-whole-suite-on-windows), then choose **More info** and **Run anyway** |
| `Automatic Node.js setup requires x64 or ARM64 Windows.` | This PC is 32-bit. Install Node.js 24 yourself, or use another PC |
| `Node.js download checksum mismatch. Nothing was installed.` | The download was cut short or changed on the way. Check the connection or proxy and run **Install.cmd** again |
| `Another … is busy` or `still busy` | Another setup is running. Wait for it, then run **Install.cmd** again |
| `Central Storage Backup is disabled. Its settings were left unchanged.` | Someone disabled the backup task. Enable **Central Storage Backup** in Task Scheduler, then run setup again |
| `Another Windows task has the backup task name. It was left unchanged.` | A different task uses that name. Rename or remove it in Task Scheduler |
| `Multiple backup folders found.` or `Multiple folders found for …` | Two copies of an app sit side by side. Keep the one you use and move the other elsewhere |
| `The registered backup folder is unavailable.` or `Registered folder missing at …` | A folder was moved or deleted. Put it back, or [remove it properly](uninstall.md) |
| `Incomplete backup app at …` or `Incomplete installation at …` | Files are missing in that folder. Restore it from a backup before you try again. Setup never overwrites it |
| `Setup failed for … Files already installed will be reused.` | Read the line above it, fix that item and run the installer again |
| `Check the Central Storage Backup scheduled task.` | Operations works, but could not ask for a backup. Run **Install.cmd** |

## Backups

Open **Launch.cmd** in the backup folder, or **Start > Business Suite > Central Storage Backup**. The first line shows the last result.

| Message | What to do |
| --- | --- |
| **Local backup verified** | All good. The date is beside it |
| `Failed: Missing workflow/workflow.sqlite`, or another app's database | An older backup app stops when an installed app has not been opened with the shared folder yet. [Set the folder for every app](connect.md#2-point-each-app-at-it), open the one it names and choose **Back up now**. [What changed](backups.md#if-you-do-not-use-sales-or-workflow) |
| `Failed: Configured site roots disagree` | Two `_DATA_ROOT` variables name different folders. [Give every app the same one](connect.md#2-point-each-app-at-it) |
| `Failed: Configured site.json is missing` | The folder in a `_DATA_ROOT` variable has no `site.json`. It was moved, or the path has a typing slip |
| `Failed: Multiple folders for …` | Two copies of that app sit side by side. Keep the one you use and move the other elsewhere |
| `Failed: Previously protected projects missing: ['Operations']` | The Operations folder was moved or deleted. Put it back. If you removed it on purpose, [tell the backup app](uninstall.md#retire-operations-and-keep-the-suite) |
| `Failed: Missing projects/Operations at …` | The same, for a folder in a place of its own |

A failed backup keeps every earlier archive. Automatic updates wait until a backup succeeds. [Backups and drafts](backups.md) shows how to check what is covered and how to practice a restore.

**A draft does not show up on another PC?** Open the **Google Drive draft sync** tab, choose **Check now** and look at the status of that app. [What each status means](backups.md#drafts-and-google-drive)

## Updates

Open `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt`.

| You see | What to do |
| --- | --- |
| `Waiting for first update check.` | Setup finished a moment ago. Look again in a few minutes |
| `Update deferred: …` | Usually the backup failed. Fix that first |
| `Operations: deferred - Local edit or file conflict: …` | A program file was changed on this PC. Restore the original, or keep your change and update by hand |
| `deferred` with a missing folder | The app was moved or removed. The others still update |
| The app is updated but looks the same | Close every Operations window and start it once. Versions from before automatic restarts need that one time |

To pause updates, disable **Business Suite Updates** in Task Scheduler.

## Daily summary

| You see | What to do |
| --- | --- |
| Sales or Workflow shows no result, or an old one | Operations has to be running with `--watch` after 2 AM. [Turn it on](connect.md#save-a-daily-summary), or save one now with `--watch --report` |
| `Nightly review failed. Will retry.` | The reason is on the same line. Often the `reconcile` folder cannot be written, or the disk does not support hard links. It tries again every minute |

## Get help

Before you ask, note:

- the exact message,
- what **Checks & feeds** shows for each app,
- the first line of the window Operations runs in.

Then open an [issue on GitHub](https://github.com/bartytime4life/Operations/issues). Issues are public, so leave out names, prices, file contents and screenshots of your own records. If you can, show the problem with the sample data.

Whoever looks after your PC can [print the state of each app](reports.md#use-a-report-in-a-script) without opening the page.

For setup help, contact [Barta AI Solutions](https://bartaaisolutions.com).

**Next:** [the user guide](user-guide.md) or [all the settings](settings.md).
