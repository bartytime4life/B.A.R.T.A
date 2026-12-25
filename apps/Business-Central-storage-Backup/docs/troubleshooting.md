# Troubleshooting

Open **Start > Business Suite > Central Storage Backup**. The message is at the top of the **Backups** tab.

> [!IMPORTANT]
> While a backup fails, **no** app gets a new one, and updates wait. Your older ZIPs are safe.

## The backup failed

| Message | Why, and what to do |
| --- | --- |
| **Previously protected projects missing** | An app's folder moved or is gone. Put it back. If you removed it on purpose, [tell the backup](uninstall.md#remove-one-app-completely) |
| **Previously protected databases missing** | An app's records moved or are gone. Find out why before you do anything else. If every name listed is in a `backups` folder and has a date in it, nothing is lost: older versions of Central miss old copies that the apps have cleared out. Rename `status.json` in `Central Storage Backups` to `status-old.json` and back up again, then the next update brings the fix. After a reinstall, put back the records of every app |
| **Missing … at …** | A setting or registration names a file that isn't there. Start the app once if it is new. Otherwise put the folder back |
| **Missing site/…** or **Missing sales/sales.sqlite** | From an older Central, or with `CENTRAL_OPERATIONS_SITE` set: an app that shares the folder has no data yet. Open that app and back up again. After the next [update](updates.md), an app you have never opened no longer stops the backup |
| **Wrong or unbound site at …** | That app's records belong to another shared folder. Check its `_DATA_ROOT` setting |
| **Configured site roots disagree** | Two `_DATA_ROOT` settings name different folders. Give them the same one |
| **CMMS_HOME disagrees…**, **SAFETY_HOME differs…** or **TRAINING_HOME differs…** | The setting and the remembered folder don't match. Correct the setting, or sort out the move first |
| **Multiple folders for …** | There are two copies of an app side by side. Move one elsewhere |
| **Files changed during capture** | An app was writing a file. Back up again |
| **Busy database** or **did not answer** | Close long-running work, restart that app and back up again |
| **Central backup lock unavailable** | Another backup was running for more than two minutes. Wait, then try again |
| **Overlapping paths** | A data folder is inside another one, or inside the backup folder. Separate them. Builds up to 66 also stop this way when `Business Suite Data` in your user folder is the shared folder and Payroll, Employee Portal or Product Support is added. The next [update](updates.md) fixes that |
| **Finish the interrupted suite update first** | Wait for the next update check, or run **Business Suite Updates** in Task Scheduler |
| **No installed business apps found** | Central isn't beside the apps. [Check what it sees](../README.md#app-setup) |

## No backup at 9 AM

- Were you signed in to Windows? It runs only then.
- Is **Central Storage Backup** enabled in Task Scheduler?
- Is `CENTRAL_BACKUP_ON_START` set to `0`? That stops the backups at app start, but not the daily one.

## Second copies

| It says | What to do |
| --- | --- |
| **Failed: Sync folder unavailable** | Start the Dropbox, Google Drive or OneDrive app. The folder may have moved |
| **Verified in sync folder**, but it isn't online | The service is still uploading, or its storage is full |

## The installer

| Message | What to do |
| --- | --- |
| **Business Suite setup is already running** | Finish the other one |
| **Incomplete installation at …** | That app's folder lacks files. Restore it. Setup won't replace it, because your records may be inside |
| **Registered folder missing at …** | An app was installed there before. Put it back, or [clear its registration](uninstall.md#remove-one-app-completely) |
| **Multiple folders found for …** | Keep one copy |
| **The existing backup task is disabled or belongs to a different installation** | Enable **Central Storage Backup** in Task Scheduler, and run setup as the account that owns it |
| **The existing automatic update task is disabled** | Enable **Business Suite Updates** |
| **checksum mismatch** | The download is damaged. Try again |

## Drafts and updates

[What the draft sync words mean](drafts.md#check-that-they-arrived) · [What the update status means](updates.md#is-it-up-to-date). If no notifications arrive, look in **Settings > System > Notifications > Central Storage Backup**.

## Recovery

| Message | What to do |
| --- | --- |
| **Choose a new recovery folder** | That folder exists. Use another name |
| **Archive checksum mismatch** or **Damaged: …** | This ZIP is damaged. Use another one, or your second copy |

## Still stuck?

Run [`live.py check`](../README.md#app-setup) and [open an issue](https://github.com/bartytime4life/Business-Central-storage-Backup/issues) with the message. Issues are public, so remove names and paths that are private, and never attach a backup.
