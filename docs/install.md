# Install, back up, move and remove

## Install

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

On a PC with the Business Suite, an up-to-date [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) also includes Payroll's records in its daily backup. Open Central, choose **Back up now**, and check that **Databases in last verified set** lists `payroll.sqlite` before you rely on it. Its ZIPs are **not encrypted** either, and neither is a second copy in a cloud folder, so check who can open them. If you set `PAYROLL_HOME`, make it a Windows user variable, or the daily backup won't see it.

## Restore or move

Stop Payroll. Move the old `payroll.sqlite` and any `payroll.sqlite-wal` and `payroll.sqlite-shm` beside it to a safe place, then copy the backup's `payroll.sqlite` into the data folder and start Payroll again.

## Other settings

| Name | Use |
| --- | --- |
| `PAYROLL_PORT` | Another port instead of 4420 |
| `PAYROLL_ORIGIN` | A private HTTPS address, for use from other computers through your own proxy. Create the first owner on the computer itself first |

## Update

Back up first. Then replace the app folder with the new version. Records stay where they are.

## Remove

Delete the app folder. The records stay in the data folder. The IRS says to keep employment tax records for [at least four years](https://www.irs.gov/businesses/small-businesses-self-employed/employment-tax-recordkeeping), so archive that folder before you delete it.
