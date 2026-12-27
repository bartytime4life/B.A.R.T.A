# Stop using or uninstall Maintenance

Maintenance has no uninstall button and isn't in the Windows list of installed apps.

![Three situations. With only the sample, delete the folder. If other suite apps stay, leave both folders. If everything goes, save records first.](images/removal.png)

| Your situation | Go to |
| --- | --- |
| Stop for today | [Stop Maintenance](#stop-maintenance) |
| You only tried the sample | [Remove the sample](#remove-the-sample) |
| Other suite apps are staying | [Retire Maintenance](#retire-maintenance-and-keep-the-suite) |
| Maintenance is the only suite app | [Remove it on its own](#remove-maintenance-on-its-own) |
| Everything is going | [Remove the whole suite](#remove-the-whole-suite) |
| Linux or macOS | [Remove it there](#linux-and-macos) |

## Save your records first

Choose **History > Export all orders** for a spreadsheet. Then stop the app and copy the `.maintenance-desk` folder from your user folder to another disk. With that copy you can come back later exactly where you stopped. You may have to keep maintenance and safety records for some years.

## Stop Maintenance

Close its black window. After an automatic update it can run without one. This finds it and asks before stopping it. The name it shows should be **node**.

```powershell
$running = Get-NetTCPConnection -LocalPort 4388 -State Listen -ErrorAction SilentlyContinue
if ($running) { Stop-Process -Id ($running.OwningProcess | Select-Object -Unique) -Confirm }
else { 'Maintenance is not running.' }
```

If you set `CMMS_PORT`, use that number.

## Remove the sample

Close it, then delete the folder you extracted and the ZIP. If you only ever ran **Demo.cmd**, nothing else was saved.

## Retire Maintenance and keep the suite

> [!IMPORTANT]
> Leave the Maintenance folder and the `.maintenance-desk` folder where they are. The shared backup treats a missing app as lost data. It would stop for **every** app, and updates wait for a good backup.

1. [Save your records](#save-your-records-first) and [stop the app](#stop-maintenance).
2. Delete the **Maintenance** shortcut in **Start > Business Suite**.
3. In Workflow, turn off the account you made for Maintenance, if there is one.

That's all. Your old records stay in the daily backup. Running the suite installer again brings the shortcut back.

### Delete the folders as well

This tells the backup that the removal was deliberate. It moves things aside rather than deleting them.

1. In Central Storage Backup, choose **Back up now** and wait for **Local backup verified**. Close it.
2. [Stop Maintenance](#stop-maintenance), then run this in PowerShell:

   ```powershell
   $aside = "$env:USERPROFILE\Maintenance removed $(Get-Date -Format yyyy-MM-dd-HHmm)"
   $store = "$env:USERPROFILE\Central Storage Backups"
   New-Item -ItemType Directory $aside | Out-Null
   Move-Item "$env:LOCALAPPDATA\Programs\Business Suite\Maintenance" "$aside\Program"
   Move-Item "$env:USERPROFILE\.maintenance-desk" "$aside\Data"
   foreach ($file in 'status.json', 'maintenance.json') {
       if (Test-Path "$store\$file") { Move-Item "$store\$file" "$aside\$file" }
   }
   if (Test-Path "$store\apps.json") {
       Copy-Item "$store\apps.json" "$aside\apps.json"
       $list = Get-Content "$store\apps.json" -Raw -Encoding UTF8 | ConvertFrom-Json
       $list.PSObject.Properties.Remove('Maintenance')
       [IO.File]::WriteAllText("$store\apps.json", ($list | ConvertTo-Json))
   }
   ```

   Change the two `Move-Item` paths if you installed from the ZIP or set `CMMS_HOME`.
3. Delete any variable that starts with `CMMS_` or `WF_` under **Edit environment variables for your account**, then sign out of Windows and in again.
4. Choose **Back up now**. Look for **Local backup verified**, and check that **Projects** lists the apps you kept.
5. Keep the **Maintenance removed** folder until you are sure.

The update status will list Maintenance as `deferred`. The other apps keep updating.

## Remove Maintenance on its own

Only when no other suite app is on the computer.

1. [Save your records](#save-your-records-first) and [stop the app](#stop-maintenance).
2. Close Central Storage Backup and remove its daily task. PowerShell asks you to confirm.

   ```powershell
   Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
   ```

3. Delete the Maintenance folder and the `Business-Central-storage-Backup` folder beside it.
4. Delete `CentralStorage` and `Business Central Storage Backup` in `%LOCALAPPDATA%`. They hold the private copies of Node.js and Python.
5. Delete the variables that start with `CMMS_`.
6. When you no longer need the records, delete `.maintenance-desk` and `Central Storage Backups` in your user folder.

Don't run **Launch.cmd** again after step 2. It sets the backup up again.

## Remove the whole suite

Some apps keep their records inside the program folder, so the order matters. Follow [the suite's removal guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-the-whole-suite). Maintenance's own records are in `.maintenance-desk` in your user folder.

## Linux and macOS

Stop it with Ctrl+C, or remove the service you made for it. Delete the folder you cloned. Your records are in `~/.maintenance-desk` until you delete that too.

## How this was tested

The effect of missing folders on the backup was reproduced with Central Storage Backup's own code on Linux, including the way to clear it. The Windows commands follow the installer's scripts but have not been run from start to finish on a Windows PC, so make the backup in step 1.
