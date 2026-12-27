# Backups and recovery

On Windows, Central Storage Backup copies the register every day at 9 AM while you are signed in, and each time the app starts. Elsewhere, [make copies yourself](#make-an-extra-copy).

> [!IMPORTANT]
> Backups hold everything, including employee names, injuries and accounts, and are not encrypted. Before you enter real data, check who can open the backup folder and any Google Drive folder it copies to.

## Check that backups work

1. Open **Start > Business Suite > Central Storage Backup** and choose **Back up now**.
2. Look for **Local backup verified** with today's date.
3. Under **Databases in last verified set**, find `safety.sqlite`.

The ZIPs are in `Central Storage Backups` in your user folder. They are never deleted automatically and don't help if the disk fails. [Keep a second copy](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/backups.md#keep-a-second-copy).

## Make an extra copy

1. [Stop the app](uninstall.md#stop-the-app).
2. Copy the whole `Business Suite Data/Safety` folder from your user folder to a protected disk.
3. Start the app again.

CSV exports are for reading. They leave out internal details, so they can't replace the database.

## Practice a recovery

Do this once before you need it. It doesn't touch your live register.

1. Restore a backup ZIP into a new folder, using [Central's recovery steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/recovery.md). Your database is at `data\safety\safety.sqlite`.
2. Start a second copy on another port, pointed at the recovered folder. In PowerShell, from the program folder:

   ```powershell
   $env:CENTRAL_BACKUP_ON_START = '0'
   $env:SAFETY_HOME = 'C:\RecoveryTrial\data\safety'
   $env:SAFETY_PORT = '4412'
   $env:WF_URL = ''
   .\Launch.cmd
   ```

3. Compare the number of records, a closed record with its notes, and the injury log.
4. Close it, and close that PowerShell window so the settings don't linger.

> [!WARNING]
> Don't skip `CENTRAL_BACKUP_ON_START = '0'`. It lets the practice copy use another folder and keeps it out of your backups.

## Recover for real

1. Stop the app.
2. Rename the live `Safety` folder. Don't delete it.
3. Put the recovered folder in its place, under the original name.
4. Start the app, sign in with an account from that backup, and check the newest records and the activity log. Enter again anything recorded after the backup.
5. If you use Workflow, compare its tasks with the register before sending more.

## Unsaved forms

[Drafts](user-guide.md#unsaved-work) are separate from records and are included in the daily ZIP. In Central Storage Backup you can also mirror them to your own Google Drive folder. Anyone with access to that folder can read them.
