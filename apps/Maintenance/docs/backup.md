# Backups and recovery

On Windows, Central Storage Backup copies Maintenance every day at 9 AM while you are signed in, and each time the app starts. Elsewhere, [make copies yourself](#make-an-extra-copy).

## Check that backups work

1. Open **Start > Business Suite > Central Storage Backup** and choose **Back up now**.
2. Look for **Local backup verified** with today's date.
3. Under **Databases in last verified set**, find `desk.sqlite`. Demand Desk has a file with the same name, so to be certain, run this in the Central Storage Backup folder and look for `maintenance/desk.sqlite`:

   ```powershell
   . .\Ensure-Python.ps1
   & (Resolve-CentralPython) live.py check
   ```

The ZIPs are in `Central Storage Backups` in your user folder. They are not encrypted, are never deleted automatically, and don't help if the disk fails. [Keep a second copy](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/backups.md#keep-a-second-copy).

## Make an extra copy

```sh
npm run backup -- "E:\Plant backups"
```

This works while the app runs. Each run makes a new folder and tests the copy before it says **Verified snapshot**. Run it under the same account, and with the same `CMMS_HOME`, as the app.

Passwords and settings are not in any backup. Keep a note of them somewhere safe.

## Practice a recovery

Do this once before you need it. It doesn't touch your live records.

1. Restore a backup ZIP into a new folder, using [Central's recovery steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/recovery.md). Your database is at `data\maintenance\desk.sqlite`.
2. Start a second Maintenance on another port, pointed at the recovered folder. In PowerShell, from the Maintenance folder:

   ```powershell
   $env:CENTRAL_BACKUP_ON_START = '0'
   $env:CMMS_HOME = 'C:\RecoveryTrial\data\maintenance'
   $env:CMMS_PORT = '4390'
   .\Launch.cmd
   ```

3. Open [http://127.0.0.1:4390/](http://127.0.0.1:4390/). Check a finished order, its parts and its cost.
4. Close it, and close that PowerShell window so the settings don't linger.

> [!WARNING]
> Don't skip `CENTRAL_BACKUP_ON_START = '0'`. Without it, the practice copy asks the backup to protect the wrong folder.

A folder made by `npm run backup` works the same way as `CMMS_HOME`.

## Recover for real

1. Stop Maintenance.
2. Rename the live `.maintenance-desk` folder. Don't delete it.
3. Put the recovered folder in its place, under the original name.
4. Start the app and check the newest orders. Enter again anything recorded after the backup.
5. If you use Workflow, compare the handoffs with the tasks there before sending more.

## Unsaved forms

[Drafts](user-guide.md#unsaved-work) are separate from records. They are kept on the server computer and included in the daily ZIP. In Central Storage Backup you can also mirror them to your own Google Drive folder. That doesn't move saved records or accounts.
