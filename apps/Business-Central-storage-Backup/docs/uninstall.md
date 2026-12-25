# Remove an app, or everything

There is no uninstall button, and nothing in the Windows list of installed apps.

![Deleting a folder makes the backup fail for every app. Retiring an app is recommended. Removing it completely takes a few steps.](images/removal.png)

| You want to | Go to |
| --- | --- |
| Stop using one app | [Retire one app](#retire-one-app) |
| Get rid of its files too | [Remove one app completely](#remove-one-app-completely) |
| Stop backups for a while | [Pause](backups.md#change-the-time-or-pause) |
| Remove Central but keep the apps | [Remove only Central](#remove-only-central) |
| Remove all of it | [Remove the whole suite](#remove-the-whole-suite) |

> [!WARNING]
> Some apps keep their records **inside their program folder**. Never delete a folder until you know [where the records are](suite.md#where-each-app-keeps-its-records) and have a copy.

## Retire one app

1. Finish or hand over open work. Export what you want to read later.
2. Stop the app, and delete its shortcut from **Start > Business Suite**.
3. Leave its folders where they are.

Its records stay in every backup, and the updater keeps the unused program current. Running the suite installer again brings the shortcut back.

## Remove one app completely

If the app has [its own guide](suite.md#where-each-app-keeps-its-records), follow that. It knows about links from other apps. These steps are the general version, and the ones to use for Compliance & Safety, Continuing Education & Training, Payroll, Employee Portal, and Product Support.

1. In Central, choose **Back up now** and wait for **Local backup verified**. Close Central.
2. Stop the app.
3. Make a folder such as `Removed app` in your user folder. **Move** these into it:
   - The app's program folder from `%LOCALAPPDATA%\Programs\Business Suite`.
   - Its records, if they are elsewhere.
   - `status.json` from `Central Storage Backups`. This is the list of what was protected last time.
   - For three apps, its registration from the same folder: `safety.json`, `training-home.json` or `maintenance.json`.
4. If `Central Storage Backups` has an `apps.json` with a line for the app, keep a copy of the file and remove that line. Keep the rest valid: names and paths in quotes, with a comma between lines and none after the last.
5. Delete the app's own settings under **Edit environment variables for your account**, then sign out and in.
6. Open Central and choose **Back up now**. Look for **Local backup verified**, and check that **Projects** lists every app you kept.
7. Keep `Removed app` until you are sure.

The update status will call the app **deferred**. The others keep updating.

## Remove only Central

Think twice: without it there are no daily backups and no updates.

1. Set the user variable `CENTRAL_BACKUP_ON_START` to `0`. Otherwise the next app you start installs Central again. Sign out and in.
2. Close Central and remove both tasks, as in step 5 [below](#remove-the-whole-suite).
3. Delete `Central-storage-backup` in `%LOCALAPPDATA%\Programs\Business Suite`, or `Business-Central-storage-Backup` beside your apps.

Keep `Central Storage Backups`. It holds your old copies and drafts. Leave the private Node.js and Python, because the apps use them.

## Remove the whole suite

1. Choose **Back up now**, wait for **Local backup verified**, and copy that ZIP to another disk.
2. [Recover it to a new folder](recovery.md#recover-to-a-new-folder) to be sure that it opens.
3. Export what you want to read without the apps, such as invoices and orders.
4. Stop everything. In the `Production-demand-desk` folder, run **uninstall.cmd**, which also removes its tray icon and startup entry. Close the windows of the other apps. Restart the PC to stop any that run without a window.
5. Remove the two scheduled tasks. The first command shows them and the second asks before removing each one:

   ```powershell
   $tasks = Get-ScheduledTask -TaskPath '\' |
     Where-Object TaskName -Match '^(Central Storage Backup|Business Suite Updates)'
   $tasks
   $tasks | Unregister-ScheduledTask
   ```

   Don't start an app after this. It would set the backup up again.
6. Copy the records you must keep to a safe place, using [the table](suite.md#where-each-app-keeps-its-records).
7. Delete the programs: `Business Suite` in `%LOCALAPPDATA%\Programs`, and the **Business Suite** folder in the Start menu.
8. Delete `CentralStorage`, `Business Central Storage Backup` and `ProductionDemandDesk` in `%LOCALAPPDATA%`.
9. Delete the settings under **Edit environment variables for your account**. They start with `SALES_`, `DESK_`, `PURCHASING_`, `SHIPPING_`, `LEDGER_`, `OPERATIONS_`, `WORKFLOW_`, `CMMS_`, `SAFETY_`, `TRAINING_`, `PAYROLL_`, `PORTAL_`, `WF_` or `CENTRAL_`.

### What is left, and when to delete it

| What | Where |
| --- | --- |
| Records outside the programs | `.sales` (or an older folder ending in `-sales`), `.workflow`, `.maintenance-desk` and `Business Suite Data` in your user folder |
| Records that apps shared | Your shared folder, such as `C:\SiteData` |
| Backups and drafts | `Central Storage Backups` in your user folder |
| The Demand Desk's sign-in to a cloud drive, if you connected one | `rclone` in `%APPDATA%`. Keep it if you use rclone for something else. |
| Cloud copies | `Central Storage Backups` and `Business Suite Drafts` in Dropbox, Google Drive or OneDrive |

You may have to keep business records for years. When you are sure, delete these too. It can't be undone.

## How this was tested

What a missing folder does to the backup, and how to clear it, was reproduced with Central's own archive code and made-up data on Linux, for Maintenance, Compliance & Safety, and Training. The Windows steps for the whole suite were run on 24 December 2026 by [a script](../suite/walkthrough) on a clean Windows Server 2025 machine with an ordinary user account, signing out instead of restarting. Nobody has gone through them by hand on a Windows 10 or 11 PC yet. Keep the ZIP from step 1.
