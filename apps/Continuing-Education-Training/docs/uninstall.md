# Stop using or uninstall Training

Training has no uninstall button and isn't in the Windows list of installed apps.

![Three situations. With only the sample, delete the folder. If other suite apps stay, leave both folders. If everything goes, save records first.](images/removal.png)

| Your situation | Go to |
| --- | --- |
| Stop for today | [Stop Training](#stop-training) |
| You only tried the sample | [Remove the sample](#remove-the-sample) |
| Other suite apps are staying | [Retire it](#retire-it-and-keep-the-suite) |
| It is the only suite app | [Remove it on its own](#remove-it-on-its-own) |
| Everything is going | [Remove the whole suite](#remove-the-whole-suite) |
| Linux or macOS | [Remove it there](#linux-and-macos) |

## Save your records first

> [!IMPORTANT]
> Some training records have to be kept for years, depending on the subject and your state. Check before you delete anything.

1. Choose **CSV** on **History**, **Assignments**, **People** and **Matrix**.
2. Print the transcripts you may need, or save them as PDF.
3. Stop Training and copy the `Business Suite Data\Training` folder from your user folder to a protected disk. With that copy you can come back later exactly where you stopped.

## Stop Training

Close its black window. After an automatic update it can run without one. This finds it and asks before stopping it. The name it shows should be **node**.

```powershell
$running = Get-NetTCPConnection -LocalPort 4400 -State Listen -ErrorAction SilentlyContinue
if ($running) { Stop-Process -Id ($running.OwningProcess | Select-Object -Unique) -Confirm }
else { 'Training is not running.' }
```

If you set `TRAINING_PORT`, use that number.

## Remove the sample

Close it, then delete the folder you extracted and the ZIP. If you only ever ran **Demo.cmd**, nothing else was saved.

## Retire it and keep the suite

> [!IMPORTANT]
> Leave the program folder and the `Business Suite Data\Training` folder where they are. The shared backup treats a missing app as lost data. It would stop for **every** app, and updates wait for a good backup.

1. [Save your records](#save-your-records-first) and [stop Training](#stop-training).
2. Delete the **Continuing Education & Training** shortcut in **Start > Business Suite**.
3. In Workflow, turn off the account you made for Training, if there is one, and close the training tasks that are still open.

That's all. Your old records stay in the daily backup. Running the suite installer again brings the shortcut back.

### Move the folders away as well

This tells the backup that the removal was deliberate. It moves things aside rather than deleting them.

1. In Central Storage Backup, choose **Back up now** and wait for **Local backup verified**. Close it.
2. [Stop Training](#stop-training), then run this in PowerShell:

   ```powershell
   $aside = "$env:USERPROFILE\Training removed $(Get-Date -Format yyyy-MM-dd-HHmm)"
   $store = "$env:USERPROFILE\Central Storage Backups"
   New-Item -ItemType Directory $aside | Out-Null
   Move-Item "$env:LOCALAPPDATA\Programs\Business Suite\Continuing Education & Training" "$aside\Program"
   Move-Item "$env:USERPROFILE\Business Suite Data\Training" "$aside\Data"
   foreach ($file in 'status.json', 'training-home.json') {
       if (Test-Path "$store\$file") { Move-Item "$store\$file" "$aside\$file" }
   }
   if (Test-Path "$store\apps.json") {
       Copy-Item "$store\apps.json" "$aside\apps.json"
       $list = Get-Content "$store\apps.json" -Raw -Encoding UTF8 | ConvertFrom-Json
       $list.PSObject.Properties.Remove('Continuing Education & Training')
       [IO.File]::WriteAllText("$store\apps.json", ($list | ConvertTo-Json))
   }
   ```

   Change the two `Move-Item` paths if you installed from the ZIP or set `TRAINING_HOME`.
3. Delete any variable that starts with `TRAINING_` under **Edit environment variables for your account**, then sign out of Windows and in again. Leave the `WF_` variables if Maintenance or Compliance & Safety uses them.
4. Choose **Back up now**. Look for **Local backup verified**, and check that **Projects** lists the apps you kept.
5. Keep the **Training removed** folder as long as you have to keep the records.

The update status will list Continuing Education & Training as `deferred`. The other apps keep updating.

## Remove it on its own

Only when no other suite app is on the computer.

1. [Save your records](#save-your-records-first) and [stop Training](#stop-training).
2. Close Central Storage Backup and remove its daily task. PowerShell asks you to confirm.

   ```powershell
   Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
   ```

3. Delete the program folder and the `Business-Central-storage-Backup` folder beside it.
4. Delete `CentralStorage` and `Business Central Storage Backup` in `%LOCALAPPDATA%`. They hold the private copies of Node.js and Python.
5. Delete the variables that start with `TRAINING_` and `WF_`.
6. When you no longer need the records, delete `Business Suite Data\Training` and `Central Storage Backups` in your user folder. The backup ZIPs contain training records too.

Don't run **Launch.cmd** again after step 2. It sets the backup up again.

## Remove the whole suite

Some apps keep their records inside the program folder, so the order matters. Follow [the suite's removal guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-the-whole-suite). Training's own records are in `Business Suite Data\Training` in your user folder.

## Linux and macOS

Stop it with Ctrl+C, or remove the service you made for it. Delete the folder you cloned. Your records are in `~/Business Suite Data/Training` until you delete that too.

## How this was tested

The effect of missing folders on the backup was reproduced with Central Storage Backup's own code on Linux, including the way to clear it. The Windows commands follow the installer's scripts but have not been run from start to finish on a Windows PC, so make the backup in step 1.
