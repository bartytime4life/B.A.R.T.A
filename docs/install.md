# Install, back up, move and remove

## Install

1. Download this repository as a ZIP and extract it, or clone it.
2. On Windows, double-click `Launch.cmd`. It checks for Node.js 24 first and can download it for your account. Elsewhere, install Node.js 24 or newer and run `node server.mjs`.
3. Open http://127.0.0.1:4440 and create the first owner.

Records are in `Business Suite Data/Support/support.sqlite` in your user folder, not in the app folder. Product Support refuses OneDrive, Google Drive and Dropbox folders, because a synced copy can damage the database.

## Settings on the computer

| Name | Use |
| --- | --- |
| `SUPPORT_HOME` | Another folder for the records, as a full path |
| `SUPPORT_PORT` | Another port instead of 4440 |
| `SUPPORT_ORIGIN` | A private HTTPS address, such as `https://support.example.internal`, for use from other computers through your own reverse proxy. Create the first owner on the computer itself first. Keep the `Host` header as the browser sent it |

## Back up

While it runs, Product Support saves a checked copy each day in `backups` beside the records and keeps 14. That is the same disk, so also copy to another one:

```
node backup.mjs "E:\Private backups"
```

This works while the app is running. The copies hold customer details and are **not encrypted**. The suite's Central Storage Backup doesn't include Product Support yet.

## Restore or move

Stop Product Support. Move the old `support.sqlite`, and any `support.sqlite-wal` and `support.sqlite-shm` beside it, to a safe place. Copy the backup into the data folder, name it `support.sqlite` and start again.

## Update

Back up, then replace the app folder with the new version. Records stay where they are.

## Remove

Delete the app folder. The records stay in the data folder until you delete that too.
