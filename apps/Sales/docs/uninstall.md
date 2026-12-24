# Uninstall Sales

Sales has no uninstall button. Its default order database lives outside the program folder. **Locate the actual database and verify a backup before deleting files.** If you chose a custom data path inside the program folder, removing the program would remove your orders too.

<img src="images/uninstall-paths.png" alt="Three paths: only tried the demo, Sales on its own, and Sales in the suite. The steps are written out below." width="860">

| Your situation | Go to |
| --- | --- |
| You only opened the demo | [Remove the demo](#remove-the-demo) |
| Sales is the only suite app on the PC | [Remove Sales on its own](#remove-sales-on-its-own) |
| Other suite apps are staying | [Retire Sales and keep the suite](#retire-sales-and-keep-the-suite) |
| Everything is going | [Remove the whole suite](#remove-the-whole-suite) |
| Sales runs on Linux | [Remove Sales on Linux](#remove-sales-on-linux) |

## Before you remove a real workspace

Use the host account and the same settings that start Sales. On Windows this read-only check locates the expected file for the current shell. Check any launch script overrides separately.

```powershell
$files = if ($env:SALES_HOME) { Join-Path $env:SALES_HOME 'sales.sqlite' }
  else { "$HOME\.sales\sales.sqlite", "$HOME\.*-sales\sales.sqlite" }
Get-Item -Path $files -ErrorAction SilentlyContinue |
  Select-Object FullName, Length, LastWriteTime
```

An [older folder](backup.md) has a longer name that ends in `-sales`. Where this guide says `.sales`, use the folder you found.

On Linux check the service account and its environment file. If you cannot locate the expected database, pause here. Keep the shared site, private data folder and Central archives separate from any program files you plan to remove.

1. **Settle open orders.** Under **Orders**, look for **Sending**, **Retry needed** and **Check records**. Finish them, or note them for whoever takes over. Orders already sent keep going in Demand Desk.
2. **Save a readable copy.** Choose **All orders** and the export button to download a CSV. Print or save as PDF any quote or order you need to keep. The CSV is a report and cannot be loaded back in.
3. **Make a last backup** and [check that it opens](backup.md#check-that-a-backup-works).

## Stop Sales

Save open work and wait for sends and backups to finish. Press Ctrl+C in the Sales server window. Closing a browser tab leaves the server running.

After an automatic update, Sales can be running without a window. If [http://127.0.0.1:4360/](http://127.0.0.1:4360/) still opens, find it in PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 4360 -State Listen |
  ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" } |
  Select-Object ProcessId, CommandLine
```

Confirm the process belongs to this Sales installation. Other suite apps also use `server.mjs`. If you cannot identify it, leave it running and ask the host operator. For a confirmed background instance, enter its actual process ID and review the prompt:

```powershell
Stop-Process -Id (Read-Host 'Sales process ID') -Confirm
```

Use your own port if you changed `SALES_PORT`.

## Remove the demo

1. Close the demo window.
2. Delete the folder you extracted.
3. If no other suite app is on the PC, delete `%LOCALAPPDATA%\CentralStorage\Node` if it exists. This is the private Node.js the demo may have downloaded.

Demo orders disappear when the server stops. Any downloaded ZIP, exported CSV or printed PDF remains wherever you saved it. If you used **Install.cmd** or **Launch.cmd**, check for backup setup and follow the applicable Windows section instead.

## Remove Sales on its own

Use this only when no other suite app is on the PC.

1. Do the [three checks above](#before-you-remove-a-real-workspace) and [stop Sales](#stop-sales).
2. Close the Central Storage Backup window. Then remove its scheduled task:

   ```powershell
   Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
   ```

   Windows asks you to confirm. You can also delete it in **Task Scheduler**.
3. Delete the Sales folder.
4. Delete the `Business-Central-storage-Backup` folder beside it.
5. If nothing else depends on them, remove only the private runtime folders you identified during [installation](install.md#what-gets-put-on-the-pc). Leave system Node.js and Python in place.
   - `%LOCALAPPDATA%\CentralStorage\Node`
   - `%LOCALAPPDATA%\Business Central Storage Backup\Runtime`
6. [Clean up settings and access](#clean-up-settings-and-access).
7. [Decide about your data](#decide-about-your-data).

Do not run **Launch.cmd** or **Install.cmd** again after step 2. Either one sets the backup up again.

## Retire Sales and keep the suite

> [!IMPORTANT]
> Leave the Sales folder and `.sales` in place. Central Storage Backup treats a missing app as lost data. If either one disappears, the next backup fails for **all** apps, and automatic updates wait for a successful backup.

1. Do the [three checks above](#before-you-remove-a-real-workspace).
2. Disconnect Sales. Remove `SALES_DESK_ID` from the Sales settings. If nothing else sends orders to Demand Desk, remove `DESK_POS_TOKEN` as well and restart Desk. Clear `WORKFLOW_SALES_URL`, `PURCHASING_SALES_URL` and `WORKFLOW_SALES_CSV` where you set them, then restart those apps.
3. [Stop Sales](#stop-sales).
4. Delete the **Sales** shortcut from **Start > Business Suite**. Running the suite installer again puts it back.
5. If you used private HTTPS, remove the Sales block from your Caddyfile, reload Caddy and remove the internal DNS name.

The old orders stay backed up with everything else. The updater keeps the unused files current, which is harmless.

<details>
<summary><b>If you must delete the Sales folder as well</b></summary>

This gives up the suite's check that Sales has not gone missing, so do it deliberately.

1. Complete the steps above, and keep a verified backup that includes Sales.
2. Delete the Sales folder. Keep `.sales` for now.
3. Open `%USERPROFILE%\Central Storage Backups`. If `apps.json` contains a `Sales` entry, save a copy of the file and remove that entry.
4. Rename `status.json` in the same folder to `status-before-sales-removal.json`. This starts a new baseline without Sales.
5. Open Central Storage Backup and choose **Back up now**. Confirm that it finishes and lists the apps you still use.

From then on, the update status shows Sales as **deferred** because its folder has moved. The other apps continue to update. Running the suite installer again reinstalls Sales.

If you later delete `.sales`, repeat steps 4 and 5.
</details>

## Remove the whole suite

> [!WARNING]
> Some suite apps can keep business data **inside their program folder**. Do not delete `%LOCALAPPDATA%\Programs\Business Suite` until you have found and saved the data for every app. You may be required to keep records such as invoices for a number of years.

1. Make a full backup in Central Storage Backup, [check it](backup.md#check-that-a-backup-works) and copy it to another disk.
2. Export what you need from each app. Follow each app's own guide for data stored in custom locations.
3. Stop every app. Quit **Demand Desk** from its tray icon. Press Win+R, open `shell:startup` and delete **Production Demand Desk Monitor**.
4. Remove both scheduled tasks. Check the list first, then confirm each removal:

   ```powershell
   Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -Match '^(Central Storage Backup|Business Suite Updates)'
   Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -Match '^(Central Storage Backup|Business Suite Updates)' |
     Unregister-ScheduledTask
   ```

5. Delete the **Business Suite** folder from the Start menu.
6. Delete the program folders, now that their data is saved. New installs are in `%LOCALAPPDATA%\Programs\Business Suite`. Older ones may be elsewhere.
7. Delete `%LOCALAPPDATA%\CentralStorage`, `%LOCALAPPDATA%\Business Central Storage Backup` and `%LOCALAPPDATA%\ProductionDemandDesk`.
8. [Clean up settings and access](#clean-up-settings-and-access), then [decide about your data](#decide-about-your-data).

## Remove Sales on Linux

1. Do the [three checks above](#before-you-remove-a-real-workspace).
2. Stop Sales with Ctrl+C. If you made a systemd service:

   ```sh
   sudo systemctl disable --now sales
   sudo rm /etc/systemd/system/sales.service /etc/sales.env
   sudo systemctl daemon-reload
   ```

3. Delete the program folder, such as `/opt/sales`.
4. [Clean up settings and access](#clean-up-settings-and-access), then [decide about your data](#decide-about-your-data). On Linux the database is in `~/.sales` for the account that ran Sales.

## Clean up settings and access

- **Windows settings.** Search Start for **Edit environment variables for your account** and delete the variables that start with `SALES_`. Leave the variables of other apps alone. Delete `DESK_POS_TOKEN` only if nothing else uses it.
- **Private HTTPS.** Remove the Sales block and DNS name. If Caddy served only these apps, also remove its firewall rule and the root certificate you installed on team devices.
- **Browsers.** Clear the site data for the Sales address in each browser. It can hold unsaved drafts.
- **Google Drive.** If you connected draft sync, drafts are also in **Business Suite Drafts** in that Drive.

## Verify removal

Check that the old Sales address no longer shows the order book and the Sales process has stopped. Confirm that any retired shortcuts, service or proxy routes are gone. If other suite apps remain, run **Back up now** and confirm the new archive covers every retained app. Preserve the previous verified archive until those checks pass.

## Decide about your data

| Folder | Holds | Before you delete it |
| --- | --- | --- |
| `%USERPROFILE%\.sales`, or your `SALES_HOME` | Every quote, order, history entry and account | Check how long you must keep business records |
| `%USERPROFILE%\Central Storage Backups` | Backup archives of every suite app, and drafts | Keep it if any suite app remains |
| Your shared site folder, such as `C:\SiteData` | Records of the other apps, not of Sales | Keep it unless the whole suite is gone |

**If you might come back**, keep the complete data home and its matching site records in a safe, private place. Reinstall Sales, restore the original settings and folders before first start, and [check your recovered records](backup.md#restore-for-real).

**If you are sure**, delete the folder. This cannot be undone. Backup archives and cloud copies also contain the orders, so delete those too if the data must be gone.
