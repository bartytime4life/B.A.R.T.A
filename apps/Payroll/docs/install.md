> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).

# Install, back up, move and remove

## Install

**With the Business Suite.** Run the current [Business Suite setup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/install.md) once. If you have the suite already, let it update first. Setup adds **Start > Business Suite > Payroll**, the daily backup and automatic updates. If you used a copy of your own before, close it first. The new one opens the same records.

**On its own:**

1. Download this repository as a ZIP and extract it, or clone it.
2. On Windows, double-click `Launch.cmd`. It checks for Node.js 24 first. Elsewhere, install Node.js 24 or newer and run `node server.mjs`.
3. Open http://127.0.0.1:4420 and create the first owner.

Records are in `Business Suite Data/Payroll/payroll.sqlite` in your user folder, not in the app folder. Set `PAYROLL_HOME` to use another folder. Payroll refuses OneDrive, Google Drive and Dropbox folders, because a synced copy can damage the database and spread wage records.

Turn on disk encryption, such as BitLocker, on the computer that holds them.

## Back up

```
node backup.mjs "E:\Private backups"
```

This makes a checked copy, also while Payroll is running. The copy holds names and wages and is **not encrypted**, so keep it on an encrypted drive.

`Install.cmd` sets up the suite's daily backup for a copy of your own. Business Suite setup does it for you.

On a PC with the Business Suite, an up-to-date [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) also includes Payroll's records in its daily backup. Open Central, choose **Back up now**, and check that **Databases in last verified set** lists `payroll.sqlite` before you rely on it. Its ZIPs are **not encrypted** either, and neither is a second copy in a cloud folder, so check who can open them. If you set `PAYROLL_HOME`, make it a Windows user variable, or the daily backup won't see it.

## Restore or move

Stop Payroll. Move the old `payroll.sqlite` and any `payroll.sqlite-wal` and `payroll.sqlite-shm` beside it to a safe place, then copy the backup's `payroll.sqlite` into the data folder and start Payroll again.

## Other settings

| Name | Use |
| --- | --- |
| `PAYROLL_PORT` | Another port instead of 4420 |
| `PAYROLL_ORIGIN` | A private HTTPS address, for use from other computers through your own proxy. Create the first owner on the computer itself first |

## Update

**With the Business Suite,** updates arrive by themselves after a good backup. If Payroll is open, it restarts once every form is saved or closed, and everyone signs in again. Until then it runs the earlier version. Payroll never stores unsaved entries, because the suite's drafts can be copied to Google Drive.

**On its own:** back up first. Then replace the app folder with the new version. Records stay where they are.

## Remove

On a PC with the Business Suite, follow [its removal steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md) instead, or the daily backup fails for every app.

Otherwise, delete the app folder. The records stay in the data folder. The IRS says to keep employment tax records for [at least four years](https://www.irs.gov/businesses/small-businesses-self-employed/employment-tax-recordkeeping), so archive that folder before you delete it.
