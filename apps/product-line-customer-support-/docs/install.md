> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).

# Install, back up, move and remove

## Install

**With the Business Suite.** Run the current [Business Suite setup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/install.md) once. If its release notes don't list Product Support yet, use the steps below for now. Setup adds **Start > Business Suite > Product Support**, the daily backup and automatic updates. A copy of your own that you used before has the same records, so close it first.

**On its own:**

1. Download this repository as a ZIP and extract it, or clone it.
2. On Windows, double-click `Launch.cmd`. It checks for Node.js 24 first and can download it for your account. Elsewhere, install Node.js 24 or newer and run `node server.mjs`.
3. Open http://127.0.0.1:4440 and create the first owner.

Records are in `Business Suite Data/Support/support.sqlite` in your user folder, not in the app folder. Product Support refuses OneDrive, Google Drive and Dropbox folders, because a synced copy can damage the database.

## Settings on the computer

| Name | Use |
| --- | --- |
| `SUPPORT_HOME` | Another folder for the records, as a full path |
| `SUITE_QWEN_MODEL` | The local model for [Ask AI](assistant.md), or `off` |
| `SUPPORT_PORT` | Another port instead of 4440 |
| `SUPPORT_DATA_ROOT` | The suite's shared folder. See [Connect the other apps](connect.md) |
| `SUPPORT_ORIGIN` | A private HTTPS address, such as `https://support.example.internal`, for use from other computers through your own reverse proxy. Create the first owner on the computer itself first. Keep the `Host` header as the browser sent it |

## Back up

While it runs, Product Support saves a checked copy each day in `backups` beside the records and keeps 14. That is the same disk, so also copy to another one:

```
node backup.mjs "E:\Private backups"
```

This works while the app is running. The copies hold customer details and are **not encrypted**.

On a PC with the Business Suite, an up-to-date [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) also includes these records in its daily backup. Choose **Back up now** there and check that **Databases in last verified set** lists `support.sqlite` before you rely on it. `Install.cmd` sets this up for a copy of your own. Its ZIPs are not encrypted either. If you set `SUPPORT_HOME`, make it a Windows user variable, or that backup won't see it.

## Restore or move

Stop Product Support. Move the old `support.sqlite`, and any `support.sqlite-wal` and `support.sqlite-shm` beside it, to a safe place. Copy the backup into the data folder, name it `support.sqlite` and start again.

## Update

The suite updates the copy it installed, and restarts it once every open form is saved or closed. Everyone signs in again after that.

For a copy of your own, back up, then replace the app folder with the new version. Records stay where they are.

## Remove

Delete the app folder. The records stay in the data folder until you delete that too.
