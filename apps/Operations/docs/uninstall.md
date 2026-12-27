# Move or uninstall

Operations has no entry in the Windows list of installed apps and no uninstall button. You remove it with a few steps. **No records go with it**, because it keeps none of its own. Everything it showed you stays in the other apps.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/uninstall-paths-dark.png">
  <img alt="Three ways to remove Operations. If you only opened the sample, close it and delete the folder. If the other apps are staying, stop Operations, delete its shortcut and leave its folder where it is. If everything is going, back up first, stop every app, remove the two Windows tasks and move each app's data out before deleting folders. The steps are written out below." src="assets/uninstall-paths-light.png" width="860">
</picture></p>

| Your situation | Go to |
| --- | --- |
| You want to stop for today | [Stop Operations](#stop-operations) |
| You are changing to another PC | [Move to another computer](#move-to-another-computer) |
| It should stop showing your site | [Disconnect a site](#disconnect-a-site) |
| You only opened the sample | [Remove the sample](#remove-the-sample) |
| Operations is the only suite app on the PC | [Remove Operations on its own](#remove-operations-on-its-own) |
| Other suite apps are staying | [Retire Operations and keep the suite](#retire-operations-and-keep-the-suite) |
| Everything is going | [Remove the whole suite](#remove-the-whole-suite) |
| Operations runs on Linux | [Remove Operations on Linux](#remove-operations-on-linux) |

## Stop Operations

Close the window that shows its address, or press Ctrl+C in it.

After an automatic update, Operations can be running without a window. If [http://127.0.0.1:4350/](http://127.0.0.1:4350/) still opens, find it in PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 4350 -State Listen |
  ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" } |
  Select-Object ProcessId, CommandLine
```

Check that the command line mentions `server.mjs`. Then stop that one process, using its number:

```powershell
Stop-Process -Id 12345
```

## Move to another computer

Operations has nothing of its own to move. Its data belongs to the other apps, so the move is about them.

1. On the old PC, finish open work and [make a backup that you have tested](backups.md#practice-a-restore).
2. [Install the same apps](install.md) on the new PC.
3. Stop every app on the old PC. From here on, nobody enters anything there.
4. Restore the shared folder and each app's data on the new PC, following [each app's own steps](backups.md#restore-for-real). The [migration guide](alignment/data-root.md#moving-an-existing-installation-into-a-data-root) covers the shared folder.
5. [Point every app at the folder](connect.md#2-point-each-app-at-it), Operations included. The settings of the old PC do not come along.
6. Compare **Checks & feeds** on both PCs. The number of records for each app should match.
7. Make a backup on the new PC and look for **Local backup verified**.
8. Retire the old PC. Keep its data until the new one has proved itself.

Never let both run as the live system. If something does not add up, stop the apps on the new PC before you go back to the old one. Two databases cannot be merged by copying files, so anything entered in between has to be entered again by hand.

## Disconnect a site

This makes Operations forget your site. The site itself and the other apps stay as they are.

1. [Stop Operations](#stop-operations).
2. Undo the way you connected it. Delete `operations-root.txt` beside `server.mjs`, or take `--root` out of the command that starts it. If you set `OPERATIONS_DATA_ROOT`, [read this first](#retire-operations-and-keep-the-suite), then delete it under **Edit environment variables for your account**.
3. If Sales or Workflow uses the daily summary, tell the people who look at it. No new ones will be saved.

The next start shows the sample. That does not mean your records are gone.

## Remove the sample

1. Close its window.
2. Delete the folder you extracted, and the ZIP.
3. If no other suite app is on the PC, delete `%LOCALAPPDATA%\CentralStorage\Node` if it exists. This is the private Node.js the sample may have downloaded.

Nothing else is left. If you ever used **Launch.cmd** instead of **Demo.cmd**, follow the next section.

## Remove Operations on its own

Use this only when no other suite app is on the PC.

1. [Stop Operations](#stop-operations).
2. Close the Central Storage Backup window. Then remove its scheduled task:

   ```powershell
   Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
   ```

   Windows asks you to confirm. You can also delete it in **Task Scheduler**.
3. Delete the Operations folder.
4. Delete the `Business-Central-storage-Backup` folder beside it.
5. Delete the private runtimes, if they exist:
   - `%LOCALAPPDATA%\CentralStorage`
   - `%LOCALAPPDATA%\Business Central Storage Backup`
6. [Clean up settings](#clean-up-settings).
7. [Decide about what is left](#decide-about-what-is-left).

Do not run **Launch.cmd** or **Install.cmd** again after step 2. Either one sets the backup up again.

## Retire Operations and keep the suite

> [!IMPORTANT]
> Leave the Operations folder where it is. Central Storage Backup treats a missing app as lost data. If the folder disappears, the next backup fails for **all** apps, and automatic updates wait for a successful backup.

1. [Stop Operations](#stop-operations).
2. Delete the **Operations** shortcut from **Start > Business Suite**. Running the suite installer again puts it back.
3. If another app has a link to Operations, clear it. See [links from other apps](#clean-up-settings).

That is all. The unused folder holds only the program. The updater keeps it current, which is harmless.

Leave `OPERATIONS_DATA_ROOT` in place unless you know another app's `_DATA_ROOT` variable names the same folder. Central Storage Backup uses these variables to find the shared folder, so removing the only one takes that folder out of your backups.

<details>
<summary><b>If you must delete the folder as well</b></summary>

This switches off the suite's check that Operations has not gone missing, so do it deliberately.

1. In Central Storage Backup, choose **Back up now** and wait for **Local backup verified**.
2. [Stop Operations](#stop-operations) and delete its folder.
3. Run this in PowerShell. It sets the old backup status aside and takes Operations off the list of expected apps. It keeps a copy of both files and leaves your archives alone.

   ```powershell
   # Tell the backup app that removing Operations was deliberate.
   $store = "$env:USERPROFILE\Central Storage Backups"
   $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
   if (Test-Path "$store\status.json") { Rename-Item "$store\status.json" "status-$stamp.json" }
   $apps = "$store\apps.json"
   if (Test-Path $apps) {
       Copy-Item $apps "$store\apps-$stamp.json"
       $list = Get-Content $apps -Raw -Encoding UTF8 | ConvertFrom-Json
       $list.PSObject.Properties.Remove('Operations')
       $list | ConvertTo-Json | Set-Content $apps -Encoding UTF8
   }
   ```

4. Choose **Back up now** again. Look for **Local backup verified**. Under **Databases in last verified set**, check that the apps you still use are there.

From then on, the update status lists Operations as `deferred`, because its folder is gone. The other apps keep updating. Running the suite installer again reinstalls Operations.
</details>

## Remove the whole suite

> [!WARNING]
> Some suite apps keep business data **inside their program folder**. Do not delete `%LOCALAPPDATA%\Programs\Business Suite` until you have found and saved the data for every app. You may be required to keep records such as invoices for a number of years.

1. Make a full backup in Central Storage Backup, [check that it opens](backups.md#practice-a-restore) and copy it to another disk.
2. Export what you need from each app. Follow the removal guides for [Sales](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/uninstall.md), [Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/uninstall.md) and [Purchasing](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/guide/Uninstall.md), and look for data in the Shipping & Receiving and Ledger folders. Ledger as a Windows service has [its own steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/server-windows.md#remove-ledger).
3. Run `uninstall.cmd` in the Demand Desk folder. It stops the desk and removes its tray icon and background monitor. Then stop every other app.
4. Remove both scheduled tasks. Check the list first, then confirm each removal. Do not start an app afterwards, because that sets the daily backup up again.

   ```powershell
   $tasks = Get-ScheduledTask -TaskPath '\' |
     Where-Object TaskName -Match '^(Central Storage Backup|Business Suite Updates)'
   $tasks
   $tasks | Unregister-ScheduledTask
   ```

5. Delete the **Business Suite** folder from the Start menu.
6. Delete the program folders, now that their data is saved. New installs are in `%LOCALAPPDATA%\Programs\Business Suite`. Older ones may be elsewhere.
7. Delete `%LOCALAPPDATA%\CentralStorage`, `%LOCALAPPDATA%\Business Central Storage Backup` and `%LOCALAPPDATA%\ProductionDemandDesk`.
8. [Clean up settings](#clean-up-settings), then [decide about what is left](#decide-about-what-is-left).

These steps follow the installer's code. The effect on backups was tested with the real backup app. The full removal has not been run from start to finish on a Windows PC, so take the backup in step 1 seriously.

## Remove Operations on Linux

1. Stop it with Ctrl+C. If you made a systemd service:

   ```sh
   sudo systemctl disable --now operations
   sudo rm /etc/systemd/system/operations.service
   sudo systemctl daemon-reload
   ```

2. Delete the program folder, such as `/opt/operations`.
3. [Clean up settings](#clean-up-settings), then [decide about what is left](#decide-about-what-is-left).

## Clean up settings

- **Windows settings.** Search Start for **Edit environment variables for your account** and delete the variables that start with `OPERATIONS_`. Leave those of other apps alone. If other suite apps are staying, read the note about [`OPERATIONS_DATA_ROOT`](#retire-operations-and-keep-the-suite) first.
- **Links from other apps.** Clear `SALES_OPERATIONS_URL`, `WORKFLOW_OPERATIONS_URL` and `PURCHASING_OPERATIONS_URL` where you set them, then restart those apps.
- **Browser.** Clear the site data for `127.0.0.1:4350`. It can hold your last view and filters.
- **Google Drive.** If you connected draft sync, the same filters are also in **Business Suite Drafts** in that Drive. The other apps keep their drafts there too, so leave the folder while any of them is in use.

## Decide about what is left

| Folder | Holds | Before you delete it |
| --- | --- | --- |
| Your shared site folder, such as `C:\SiteData` | Records of the **other apps**, not of Operations | Keep it while any suite app remains |
| `reconcile` inside that folder | The daily summaries Operations saved | Sales and Workflow read the latest one. Without new ones, they show an old result. You can delete these once nothing uses them |
| `%USERPROFILE%\Central Storage Backups` | Backup archives of every suite app, and drafts | Keep it if any suite app remains, or as long as you must keep business records |
| CSV and JSON files you exported | Business details from the review | Check your Downloads folder |

**If you come back,** install Operations again and [name the same shared folder](connect.md#3-tell-operations). It works out everything from the files, so the review is complete from the first start.

**Next:** [install it again](install.md) or [ask a question](README.md#ask-a-question).
