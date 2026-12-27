# Backup and restore

Two kinds of backup run by themselves. Add one habit of your own: a copy that isn't on this PC.

![Four layers of backup: a copy for each day, a copy when you ask, one ZIP of every app each morning, and a copy off this PC, which is up to you.](images/backup-layers.png)

| Backup | What it covers | Where | Kept |
| --- | --- | --- | --- |
| **Daily copy** | This app's database, refreshed each hour the app is open | `snapshots\shipping` in the shared folder | The newest 14 days |
| **Extra copy** | The same, whenever you ask | The same folder, with `manual` in the name | Until you delete it |
| **Suite backup** | Every app's records, the shared folder and unsaved forms, in one ZIP | `Central Storage Backups` in your user folder | Until you delete it |
| **Off the PC** | A copy of that ZIP | A cloud folder or a drive you choose | Until you delete it |

Every copy is opened and checked before it counts as saved. None of them is encrypted, so treat them like the paper files they replace.

## See that it works

- **In this app:** an Admin opens **Settings → Backup**. It says when the last daily copy was saved, or why it failed.
- **For the whole suite:** open **Start → Business Suite → Central Storage Backup**. Look for **Local backup verified** and today's date.

Once a month, choose **Back up now** and [open the result](#open-a-backup-of-the-whole-suite). A backup you've opened is one you can count on.

## Make an extra copy

Do this before anything unusual, such as moving to another PC. Open PowerShell in this app's folder and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 backup.mjs
```

It answers with the name of the file it saved. If you have your own Node.js, `npm run backup` does the same.

## Keep a copy off the PC

A backup on the same disk is lost with the disk.

1. Open **Central Storage Backup**. Under **Secondary copies**, tick Google Drive, OneDrive or Dropbox, and choose a private folder that it syncs.
2. Choose **Save destinations**, then **Back up now**.
3. Check in the cloud service that the ZIP has finished uploading.

A USB drive works too. Copy the newest `Central-….zip` to it each week and keep it somewhere else.

The suite's ZIPs are never deleted for you, so look at the folder's size a few times a year. Keep the newest few and one for each month, and delete the rest.

## Put a backup back

This brings this app back to how it was on an earlier day. Everything recorded after that day has to be entered again, so first be sure you need it. To correct one arrival or shipment, [cancel it](receiving.md#fix-a-mistake) instead.

1. Close the app. If it has no window, see [Stop an app that has no window](troubleshooting.md#stop-an-app-that-has-no-window).
2. In the shared folder, open `shipping`. Move `shipping.sqlite` to a new folder called `before-restore`, along with `shipping.sqlite-wal` and `shipping.sqlite-shm` if they're there.
3. Open `snapshots\shipping`, copy the file with the date you want into `shipping`, and rename the copy to `shipping.sqlite`.
4. Move the whole `outbox\shipping` folder to `before-restore` as well. The app makes a new one that matches the backup.
5. Start the app and sign in. Check the newest arrival and shipment.
6. Enter what's missing again, **in the same order as the first time**, so that each arrival and shipment gets its old number back. The other apps may already have used those numbers. The files in `before-restore\shipping` list them in plain text, oldest first.

Keep `before-restore` until everything agrees again on the [Checks](checks.md) page.

> [!IMPORTANT]
> Don't skip step 4. If the database is older than the shared files, the app says that a file **was not written from this database**, stops sharing, and overwrites nothing. That message means the same thing if it ever appears by itself: the database and the shared files come from different times.

## Open a backup of the whole suite

You can double-click a ZIP and copy single files out of it. To have every file checked on the way out, open PowerShell in the backup program's folder and run the lines below. It's beside this app's own folder and called `Central-storage-backup`, or `Business-Central-storage-Backup` if you installed only this app.

```powershell
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
$set = Get-ChildItem "$HOME\Central Storage Backups" -Filter 'Central-*.zip' |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
& $python live.py restore $set.FullName "$HOME\Opened backup"
```

It makes a new folder and changes nothing else.

| In the backup | Where it belongs on a PC |
| --- | --- |
| `data\site` | Where your shared folder is, such as `C:\SiteData`. This app's records are in `shipping`, and what it shared is in `outbox\shipping` |
| `data\sales` | `.sales` in your user folder, or the older folder ending in `-sales` if there is one |
| `data\workflow` | `.workflow` in your user folder |
| `data\maintenance` | `.maintenance-desk` in your user folder |
| `data\safety` | `Business Suite Data\Safety` in your user folder |
| `data\training` | `Business Suite Data\Training` in your user folder |
| `data\payroll` | `Business Suite Data\Payroll` in your user folder |

Apps you don't use have no folder in it. The other three aren't records: `data\projects` holds the programs, `data\drafts` the forms that weren't saved yet, and `data\central` the backup's own settings and a list of where everything was.

To replace a lost PC, [install the suite](install.md) on the new one. Before you open the apps, copy each folder to the place in the table. Then follow [Move to another PC](install.md#move-to-another-pc) from **Connect the apps** on.

The backup has a [recovery guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/recovery.md) of its own. It shows how to practice this, and how to look up one old value.

## If a backup fails

Open **Central Storage Backup** and read the result. Nothing is lost when one fails, and older backups stay as they were. But [updates wait](updates.md) until one succeeds.

| It says | What to do |
| --- | --- |
| **Configured site.json is missing** | Put `site.json` back in the shared folder. Your last good backup has it in `data\site` |
| **Configured site roots disagree** | The apps point at different folders. Give every `…_DATA_ROOT` setting [the same one](install.md#tell-the-apps-where-it-is) |
| **Missing** and a name | A file or folder that the backup counts on was moved or deleted. Put it back. If you took an app off on purpose, [tell the backup too](uninstall.md#remove-only-this-app) |
| **Missing site/…** or **Missing sales/…** | A backup program from before December 24, 2026 stops at an app that nobody has opened yet. Open that app once and choose **Back up now**. Then an update can bring the newer program, which doesn't mind |
| **Previously protected databases missing** | Records that were backed up before are gone. Find out why before you do anything else. There's one harmless case: every name it lists is in a `backups` folder and has a date in it. Some apps clear out their own old copies, and the backup program in suite-50 and older misses them. Then rename `status.json` in `%USERPROFILE%\Central Storage Backups` to `status-old.json` and choose **Back up now** |
| **Previously protected projects missing** | The same, for an app's program folder |
| **Previously protected Central registration or task is missing** | Someone deleted the update task or one of the backup's own lists. [Run the installer](install.md#1-run-the-installer) again, then **Back up now** |
| **Finish the interrupted suite update first** | An update stopped halfway. The next look puts that right by itself, within 15 minutes, while you're signed in to Windows |
| **Central backup lock unavailable** | Another backup is still running. Try again when it's done |
| **More than one Sales folder** | Two folders in your user folder hold orders from Sales. Add `-old` to the name of the one you no longer use, with Sales closed |
| **Multiple folders for …** | There are two copies of an app side by side. Keep one, and move the other away |

**No data in the shared folder yet** isn't a failure. It lists the apps that nobody has opened so far. The rest is backed up.

Another message? [The backup's own list](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/troubleshooting.md) has them all.
