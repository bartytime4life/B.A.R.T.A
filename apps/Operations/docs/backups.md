# Backups and drafts

Operations keeps no records of its own. What needs protecting is the data in the other apps and the folder they share. This page shows which copy brings back what, how to check yours, and how to practice a restore before you need one.

[Which copy brings back what](#which-copy-brings-back-what) · [The daily backup](#the-daily-backup-on-windows) · [Check what is covered](#check-what-is-covered) · [Practice a restore](#practice-a-restore) · [Restore for real](#restore-for-real) · [Drafts and Google Drive](#drafts-and-google-drive) · [Linux](#backups-on-linux)

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/backup-path-dark.png">
  <img src="assets/backup-path-light.png" alt="A backup counts only after it is tested. The installed apps, the shared folder, the data of Sales and Workflow and unsaved drafts go into one ZIP. It is unpacked again, every file is compared and every database is tested. It stays on this PC, and in a second place if you turn that on." width="860">
</picture></p>

## Which copy brings back what

| You lost | Look in | You get back |
| --- | --- | --- |
| Your filters or search in Operations | The same page in the same browser | The view you had |
| Unsaved work in another app | That app, in the same browser. Then the [saved drafts](#drafts-and-google-drive) | What you were typing |
| An earlier review | The CSV or JSON you exported, or a [daily summary](reports.md#the-daily-summary) | What was found that day, without the records behind it |
| Records in another app | A backup archive, or that app's own backups | Everything up to the moment of the copy |
| The Operations program | [A new installation](install.md) | Everything. It works the review out again from the shared files |
| The whole PC | An archive on another disk or in the cloud | The apps and their data, up to that day |

An export or a summary cannot rebuild an app's records. Only a backup can.

## The daily backup on Windows

[Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) makes one ZIP of the installed suite apps and their data every day at 9 AM while you are signed in, and again when an app starts. If the PC was off at 9 AM, it runs once you are back.

An archive counts only after it has been unpacked again, every file matches its fingerprint and every database passes an integrity test. A backup that fails leaves the earlier ones alone.

| In the ZIP | What it is |
| --- | --- |
| `data\projects` | The folder of each installed app, with any data kept inside it |
| `data\site` | The shared folder, with the files and databases the apps keep there |
| `data\sales`, `data\workflow` | The data folders of Sales and Workflow |
| `data\overrides`, `data\inputs` | Databases and files that a setting keeps somewhere else |
| `data\drafts` | Unsaved work the apps have stored |
| `manifest.json` | A list of every file, with its size and fingerprint |

- **They are not encrypted.** Archives go to `%USERPROFILE%\Central Storage Backups`. Protect that folder as you would the records themselves.
- **They are never deleted for you.** Clear out old ones when the disk needs room, and keep several days.
- **They start out on the same disk as your records,** so they do not survive the loss of that disk. Turn on Dropbox, Google Drive or OneDrive under **Secondary copies** in the backup app, or copy archives to another device. All three start off.
- **The sample does not ask for a backup.** Neither does `--report`.

## Check what is covered

1. Open **Start > Business Suite > Central Storage Backup**. If you installed Operations alone, open **Launch.cmd** in the `Business-Central-storage-Backup` folder beside it.
2. The first line should read **Local backup verified**, with a recent date.
3. Look at **Databases in last verified set**. Every app that holds your records should be there.

| App | Its database in the list |
| --- | --- |
| Demand Desk | `desk.sqlite` |
| Purchasing | `purchasing.sqlite` |
| Shipping & Receiving | `shipping.sqlite` |
| Ledger, online edition | `directory.sqlite3`, and one more for each company |
| Sales | `sales.sqlite` |
| Workflow | `workflow.sqlite` |

To see the folders it reads, run this in PowerShell. It finds the backup app through its scheduled task:

```powershell
$task = (Get-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\').Actions[0]
Set-Location $task.WorkingDirectory
& $task.Execute live.py check
```

The line that starts with `site =` should name your shared folder. If there is no such line, the shared folder is not in your backups. [Name it with a `_DATA_ROOT` user variable](connect.md#3-tell-operations), because `operations-root.txt` alone does not tell the backup app.

### If you do not use Sales or Workflow

The suite installer puts all the suite apps on the PC. An app you never open doesn't stop the backup. It is listed under **No data in the shared folder yet**.

Before December 24, 2026, the backup app failed instead, with a message such as `Missing sales/sales.sqlite`. Updates wait for a good backup, so that version can't replace itself. Open the app it names once, choose **Back up now**, and let the [suite update](install.md#updates).

If you want the backup to fail whenever one of the four apps that share records has no data, turn on the stricter check:

```powershell
[Environment]::SetEnvironmentVariable('CENTRAL_OPERATIONS_SITE', '1', 'User')
```

Close Central Storage Backup, open it again and choose **Back up now**. Demand Desk, Purchasing, Shipping & Receiving and Ledger must still have their data. If Sales or Workflow is in use after all, it is backed up and checked as before.

The backup app that comes inside a single app's ZIP can be older, and may not have this setting or the newer behavior yet.

## Practice a restore

A backup you have never opened is a guess. Do this once after setup, then every few months. It does not touch your live data.

**1. Unpack the newest archive.** Carry on in the PowerShell window from [the check above](#check-what-is-covered):

```powershell
$archive = (Get-Content "$HOME\Central Storage Backups\status.json" -Raw | ConvertFrom-Json).last
& $task.Execute live.py verify $archive
& $task.Execute live.py restore $archive "$HOME\Central Recovery Trial"
```

The second line prints `Verified` and the time of the backup. The third prints `Recovered to` and the folder. It never overwrites a folder, so choose a new name each time.

**2. Open the copy in Operations.** In the Operations folder:

```powershell
$env:CENTRAL_BACKUP_ON_START = '0'
$copy = "$HOME\Central Recovery Trial\data\site"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 server.mjs --open --port 4352 --root $copy
```

**3. Compare it with the live review.**

- The label reads **Local site**, with your business name on the page.
- Each app in **Checks & feeds** reads **Verified**, with about as many records as the live site.
- A few records you know open and look right.

**4. Close the window and delete the trial folder.** It holds real business records.

This shows that the shared files came back whole. The backup app has tested the databases, and opening one means following that app's own steps below. Do not point your everyday apps at the trial folder. Two copies that both share records are hard to untangle.

<sub>The drill was run with the real backup code, with its Windows parts replaced. [What was tested](verification.md#setup-and-removal)</sub>

## Restore for real

1. Stop every app that uses the shared folder. For Demand Desk, choose **Quit** on its tray icon.
2. Unpack the archive into a new folder, as above. Never unpack over live data.
3. Put back an app's database **and its `outbox` folder from the same archive**. If they come from different days, the app can meet files it does not know and stop sharing.
4. Follow the app's own steps:

   | App | Its restore steps |
   | --- | --- |
   | Sales | [Restore for real](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/backup.md#restore-for-real) |
   | Demand Desk | [Update, recover or retire](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/handoff.md#update-recover-or-retire) |
   | Purchasing | [Back up, recover and update](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/guide/Recovery.md) |
   | Shipping & Receiving | [Backups](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving#backups) |
   | Ledger | [Online edition](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting#online-edition) |
   | Everything in one archive | [Verify and recover a live ZIP](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup#verify-and-recover-a-live-zip) |

5. Start one app at a time. After each one, look in Operations for **Verified** and the newest record you expect.
6. Work entered after the backup is gone from that app, but may still be in the others. Compare before you enter anything again.
7. Keep the old data until everything has been checked.

Operations itself needs no restore. Install it and [name the same shared folder](connect.md#3-tell-operations).

## Drafts and Google Drive

A draft is something you have not saved yet. In Operations it is only your screen, filters and search text. In the other apps it can be a half-finished order or bill.

- **Where drafts are kept.** In the browser first. Suite installations also keep a copy in `%USERPROFILE%\Central Storage Backups\Drafts`, and the daily backup includes it.
- **To get one back,** open the same app and site again, in the same browser if you can. Each site has its own drafts. A draft never saves or posts itself.
- **To use drafts on a second PC,** open **Draft recovery** in the backup app on both PCs and choose **Connect Google Drive**, with the same private Drive. This needs Google Drive for desktop. It carries drafts only. Business records stay where they are.
- **To stop,** choose **Use local drafts only**. What is already in that Drive stays there until you delete it.

The **Google Drive draft sync** tab shows each app:

| Status | Meaning |
| --- | --- |
| **Verified** | Google Drive holds the same drafts as this PC |
| **Pending** | A draft or a deletion has not arrived yet. It is tried again by itself |
| **Cleared** | There are no drafts left, and Drive confirms the removals |
| **No drafts yet** | There is nothing to check |
| **Not checked** | The check could not run. The time of the last success stays |

A connected folder is not proof that a draft has arrived. Before you count on it from another PC, choose **Check now** and look for **Verified**. The check uses Demand Desk's connection to Google Drive, so connect that first.

If two PCs change the same draft, the newest one wins. They are not merged. Discarding a draft on one PC removes it from the other as well. Drafts can hold prices and names, so keep that Drive private.

The **Sync history** tab lists earlier problems and when they cleared.

## Backups on Linux

Central Storage Backup is made for Windows. On Linux, use your own tool.

- **Stop the apps first,** or use each app's own backup command. A database that is copied while in use may not open again.
- **Copy the whole shared folder in one go,** so each database matches its `outbox`.
- **Practice there too.** Restore to a new folder and open it on another port:

  ```sh
  node server.mjs --root /srv/restore-test/site-data --port 4352
  ```

**Next:** [move or uninstall](uninstall.md) or [connect your site](connect.md).
