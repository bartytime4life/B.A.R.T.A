# Backups and recovery

On Windows, Central Storage Backup copies Training every day at 9 AM while you are signed in, and each time the app starts. Elsewhere, [make copies yourself](#make-an-extra-copy).

## Check that backups work

1. Open **Start > Business Suite > Central Storage Backup** and choose **Back up now**.
2. Look for **Local backup verified** with today's date.
3. Under **Databases in last verified set**, find `training.sqlite`.

A manager can also look under **Account > Central Storage Backup** in Training for the latest result.

The ZIPs are in `Central Storage Backups` in your user folder. They are not encrypted, are never deleted automatically, and don't help if the disk fails. [Keep a second copy](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/backups.md#keep-a-second-copy).

## Make an extra copy

1. [Stop Training](uninstall.md#stop-training).
2. Copy the whole `Business Suite Data/Training` folder from your user folder to a protected disk.
3. Start Training again.

## Practice a recovery

Do this once before you need it. It doesn't touch your live records.

1. Restore a backup ZIP into a new folder, using [Central's recovery steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/recovery.md). Your database is at `data\training\training.sqlite`.
2. Start a second Training on another port, pointed at the recovered folder. In PowerShell, from the Training folder:

   ```powershell
   $env:CENTRAL_BACKUP_ON_START = '0'
   $env:TRAINING_HOME = 'C:\RecoveryTrial\data\training'
   $env:TRAINING_PORT = '4402'
   foreach ($name in 'TRAINING_ORIGIN','WF_URL','WF_SITE','WF_LOGIN','WF_PASSWORD') { Remove-Item "env:$name" -ErrorAction SilentlyContinue }
   .\Launch.cmd
   ```

3. Sign in with your usual account. Compare a transcript, its hours and a renewal date.
4. Close it, and close that PowerShell window so the settings don't linger.

> [!WARNING]
> Don't skip the `WF_` settings. An old copy that is still connected could open tasks in Workflow again for work that is finished.

## Recover for real

1. Stop Training.
2. Rename the live `Training` data folder. Don't delete it.
3. Put the recovered folder in its place, under the original name.
4. Start without the `WF_` settings and check the newest results. Enter again anything recorded after the backup.
5. Compare with the tasks in Workflow, then put the `WF_` settings back and restart.

Accounts come back as they were on the day of the backup, with the passwords of that day.

## Unsaved forms

[Drafts](user-guide.md#unsaved-work) are separate from records and are included in the daily ZIP. In Central Storage Backup you can also mirror them to your own Google Drive folder. Anyone with access to that folder can read them.
