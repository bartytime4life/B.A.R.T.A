# Backup and restore

Your orders are in one folder: `.sales` in the user folder of the account that runs Sales, or the folder named in `SALES_HOME`. Back that up and you have every quote, order, history entry and account.

If you started with an earlier version, your folder has a longer name that ends in `-sales`. Sales keeps using it. Use its actual name in the steps below.

A CSV export is useful for reading, but it cannot be loaded back in.

## Back up on Windows

Central Storage Backup is set up the first time you run Sales. It backs up every suite app it finds:

- every day at 9 AM while you are signed in, or later if the PC was off
- each time Sales starts normally
- when you choose **Back up now**

Sales can stay open. The archive is a ZIP in `%USERPROFILE%\Central Storage Backups`. Each one is unpacked and checked before it counts as finished.

To see the last result, open **Start > Business Suite > Central Storage Backup**, or **Launch.cmd** in the backup folder beside Sales.

> [!IMPORTANT]
> The archives start out on the same disk as your orders, so they cannot survive the loss of that disk. Turn on a cloud folder in Central Storage Backup, or copy archives to another device. They are **not encrypted** and contain private records, so protect wherever you put them.

If you set `SALES_HOME`, save it as a Windows user variable. The backup task cannot see settings that exist only in a PowerShell window.

Old archives are never deleted for you. Check the free space now and then.

## Back up on Linux

Stop Sales, copy the folder, start Sales.

```sh
sudo systemctl stop sales
sudo tar -C /home/sales -czf /srv/backups/sales-$(date +%F).tar.gz .sales
sudo systemctl start sales
```

Change the paths to match your account. Keep the archive private, and keep a copy on another machine.

Do not copy `sales.sqlite` while Sales is running. The copy may be incomplete.

## Check that a backup works

A backup you have never opened is a guess. Try this every few months.

**Windows.** Use the [verify and restore commands](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup#verify-and-recover-a-live-zip) in the Central Storage Backup guide. They unpack an archive into a new folder without touching your live data. Sales is under `data\sales` in that folder.

**Then open the copy.** Stop the live Sales first, and use a separate PowerShell window so these settings disappear when you close it.

```powershell
$trial = "$HOME\Central Recovery Trial\data\sales"
if (!(Test-Path -LiteralPath "$trial\sales.sqlite" -PathType Leaf)) {
    throw 'Find the restored sales.sqlite before launching Sales.'
}
$env:SALES_HOME = $trial
$env:SALES_DESK_ID = $null
$env:SALES_BIND = '127.0.0.1'
$env:SALES_ORIGIN = $null
$env:SALES_CERT = $null
$env:SALES_KEY = $null
$env:SALES_PORT = '4362'
$env:CENTRAL_BACKUP_ON_START = '0'
.\Launch.cmd
```

Use an unused local port outside any proxy configuration. This example opens [the trial on port 4362](http://127.0.0.1:4362/). If the database is bound to a site, point `SALES_DATA_ROOT` at a matching copy of that site before launching. For a standalone database leave that variable unset. Sign in, compare recent order numbers and history, and avoid editing drafts. If you see account creation, stop and check the recovered path. Stop the trial with Ctrl+C, close its PowerShell window and start the live instance in its original environment.

Clearing `SALES_DESK_ID` keeps the copy from sending orders.

## Restore for real

For a custom `SALES_HOME`, substitute that directory throughout. Keep the service account and its access to the folder unchanged.

1. Stop Sales.
2. Rename the current Sales folder by adding `-old` to the end. Do not delete it yet.
3. Copy the recovered folder into its place and name it `.sales`.
4. Start Sales and check the newest orders.
5. Compare with Demand Desk. An order sent after the backup was made is in Demand Desk but missing or unsent in Sales. **Do not enter or send it again** until you have checked.

If you run the suite, restore Sales and the other apps from the same archive where you can.
