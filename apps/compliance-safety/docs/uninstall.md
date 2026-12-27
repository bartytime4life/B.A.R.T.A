# Stop using or uninstall Compliance & Safety

It has no uninstall button and isn't in the Windows list of installed apps.

![Three situations. With only the sample, delete the folder. If other suite apps stay, leave both folders. If everything goes, save records first.](images/removal.png)

| Your situation | Go to |
| --- | --- |
| Stop for today | [Stop the app](#stop-the-app) |
| You only tried the sample | [Remove the sample](#remove-the-sample) |
| Other suite apps are staying | [Retire it](#retire-it-and-keep-the-suite) |
| It is the only suite app | [Remove it on its own](#remove-it-on-its-own) |
| Everything is going | [Remove the whole suite](#remove-the-whole-suite) |
| Linux or macOS | [Remove it there](#linux-and-macos) |

## Save your records first

> [!IMPORTANT]
> The federal rule asks you to keep injury records for five years after the year they cover, and training or exposure records can have their own periods. Check before you delete anything.

1. **Export CSV** from **Register** (choose **Reset** first) and from **Activity log**.
2. **Log CSV** from **Injury log**, once for each year.
3. Stop the app and copy the `Business Suite Data\Safety` folder from your user folder to a protected disk. With that copy you can come back later exactly where you stopped.

## Stop the app

Close its black window. After an automatic update it can run without one. This finds it and asks before stopping it. The name it shows should be **node**.

```powershell
$running = Get-NetTCPConnection -LocalPort 4410 -State Listen -ErrorAction SilentlyContinue
if ($running) { Stop-Process -Id ($running.OwningProcess | Select-Object -Unique) -Confirm }
else { 'Compliance & Safety is not running.' }
```

If you set `SAFETY_PORT`, use that number.

## Remove the sample

Close it, then delete the folder you extracted and the ZIP. If you only ever ran **Demo.cmd**, nothing else was saved.

## Retire it and keep the suite

> [!IMPORTANT]
> Leave the program folder and the `Business Suite Data\Safety` folder where they are. The shared backup treats a missing app as lost data. It would stop for **every** app, and updates wait for a good backup.

1. [Save your records](#save-your-records-first) and [stop the app](#stop-the-app).
2. Delete the **Compliance & Safety** shortcut in **Start > Business Suite**.
3. In Workflow, turn off the account you made for this app, if there is one. Close its open tasks.

That's all. Your old records stay in the daily backup. Running the suite installer again brings the shortcut back.

### Move the folders away as well

This tells the backup that the removal was deliberate. It moves things aside rather than deleting them.

1. In Central Storage Backup, choose **Back up now** and wait for **Local backup verified**. Close it.
2. [Stop the app](#stop-the-app), then run this in PowerShell:

   ```powershell
   $aside = "$env:USERPROFILE\Safety removed $(Get-Date -Format yyyy-MM-dd-HHmm)"
   $store = "$env:USERPROFILE\Central Storage Backups"
   New-Item -ItemType Directory $aside | Out-Null
   Move-Item "$env:LOCALAPPDATA\Programs\Business Suite\Compliance & Safety" "$aside\Program"
   Move-Item "$env:USERPROFILE\Business Suite Data\Safety" "$aside\Data"
   foreach ($file in 'status.json', 'safety.json') {
       if (Test-Path "$store\$file") { Move-Item "$store\$file" "$aside\$file" }
   }
   if (Test-Path "$store\apps.json") {
       Copy-Item "$store\apps.json" "$aside\apps.json"
       $list = Get-Content "$store\apps.json" -Raw -Encoding UTF8 | ConvertFrom-Json
       $list.PSObject.Properties.Remove('Compliance & Safety')
       [IO.File]::WriteAllText("$store\apps.json", ($list | ConvertTo-Json))
   }
   ```

   Change the two `Move-Item` paths if you installed from the ZIP or set `SAFETY_HOME`.
3. Delete any variable that starts with `SAFETY_` under **Edit environment variables for your account**, then sign out of Windows and in again. Leave the `WF_` variables if Maintenance or Continuing Education & Training uses them.
4. Choose **Back up now**. Look for **Local backup verified**, and check that **Projects** lists the apps you kept.
5. Keep the **Safety removed** folder as long as you have to keep the records.

The update status will list Compliance & Safety as `deferred`. The other apps keep updating.

## Remove it on its own

Only when no other suite app is on the computer.

1. [Save your records](#save-your-records-first) and [stop the app](#stop-the-app).
2. Close Central Storage Backup and remove its daily task. PowerShell asks you to confirm.

   ```powershell
   Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
   ```

3. Delete the program folder and the `Business-Central-storage-Backup` folder beside it.
4. Delete `CentralStorage` and `Business Central Storage Backup` in `%LOCALAPPDATA%`. They hold the private copies of Node.js and Python.
5. Delete the variables that start with `SAFETY_` and `WF_`.
6. When you no longer need the records, delete `Business Suite Data\Safety` and `Central Storage Backups` in your user folder. The backup ZIPs contain injury records too.

Don't run **Launch.cmd** again after step 2. It sets the backup up again.

## Remove the whole suite

Some apps keep their records inside the program folder, so the order matters. Follow [the suite's removal guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-the-whole-suite). This app's own records are in `Business Suite Data\Safety` in your user folder.

## Linux and macOS

Stop it with Ctrl+C, or remove the service you made for it. Delete the folder you cloned. Your records are in `~/Business Suite Data/Safety` until you delete that too.

## How this was tested

The effect of missing folders on the backup was reproduced with Central Storage Backup's own code on Linux, including the way to clear it. The Windows commands follow the installer's scripts but have not been run from start to finish on a Windows PC, so make the backup in step 1.
