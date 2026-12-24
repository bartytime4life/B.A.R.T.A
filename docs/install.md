# Install

There are three ways in. Pick one.

| Way in | Good for | What you do |
| --- | --- | --- |
| **[The whole suite](#the-whole-suite)** | Running a business on it | Run one installer. All the suite apps and their backup, with automatic updates |
| **[Only this app](#only-this-app)** | Adding the dock to apps you already have | Download a ZIP and double-click a file |
| **[The sample dock](../README.md#try-it-in-two-minutes)** | Looking around | Double-click **Demo.cmd**. Made-up data, nothing to set up |

> [!NOTE]
> The installer builds, unpacks and checks itself, but we haven't yet run a full install on a Windows PC from start to finish. If a step here doesn't match what you see, please [tell us](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/issues).

## Before you start

- A 64-bit PC with Windows 10 or later. It holds the records, so keep it on while people work.
- An internet connection for the setup. The apps don't need one afterwards.
- One Windows account to run everything. Install, start and update the apps from that same account.
- If you already use any of these apps, make a backup in it first.
- If you already use the Production Demand Desk, run its **setup.cmd** once more too. That's [how the installer finds it](https://github.com/bartytime4life/production-demand-desk/blob/main/docs/install.md). Otherwise you may get a second, empty desk.

## The whole suite

### 1. Run the installer

1. Download [BusinessSuiteSetup.exe](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) and double-click it.
2. If Windows says **Windows protected your PC**, choose **More info**, then **Run anyway**. It says so because the installer isn't signed.
3. Wait for **All suite apps are ready**. It fetches Node.js and Python from their own sites if the PC doesn't have them, and leaves any copies you already have alone.

It installs for your Windows account and keeps app folders that are already there.

<details>
<summary>Check the download first</summary>

Open PowerShell and run this, then compare the result with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest).

```powershell
Get-FileHash "$HOME\Downloads\BusinessSuiteSetup.exe"
```

</details>

### 2. Make a folder for your records

All the apps share one folder. Make it on this PC's own disk, for example `C:\SiteData`. The apps refuse a folder inside Dropbox, OneDrive or Google Drive, because syncing a live database can damage it.

Open Notepad, paste this, change the first three values, and save it in that folder as `site.json`. Under **Save as type**, choose **All files**, or Notepad adds `.txt` to the name.

```json
{
  "site": "smoky-hill",
  "name": "Smoky Hill Cycles",
  "time_zone": "America/Chicago",
  "spec": "0.2.3",
  "currency": "USD",
  "level": 1,
  "suite": null,
  "dropbox": { "intake": false, "exports": false, "backup": false, "bridge": false }
}
```

| Value | What to put |
| --- | --- |
| `site` | A short name in small letters, digits and hyphens. **Choose it once.** The apps won't mix records from two names |
| `name` | Your business name, as it should appear at the top of the screen |
| `time_zone` | For example `America/New_York`, `America/Chicago`, `America/Denver`, `America/Phoenix` or `America/Los_Angeles`. It decides what “today” is |

### 3. Tell the apps where it is

Each app looks for a setting with its own name. They all hold the same folder.

1. Press **Start**, type **environment**, and open **Edit environment variables for your account**.
2. Under **User variables**, choose **New** and add each name in this table, with your folder as the value.

| Name | App |
| --- | --- |
| `SHIPPING_DATA_ROOT` | Shipping & Receiving |
| `PURCHASING_DATA_ROOT` | Purchasing Manager |
| `DESK_DATA_ROOT` | Production Demand Desk |
| `LEDGER_DATA_ROOT` | Accounting |
| `SALES_DATA_ROOT` | Sales |
| `OPERATIONS_DATA_ROOT` | Operations |
| `WORKFLOW_DATA_ROOT` | Workflow |

Or paste this into PowerShell, with your own folder in the second line:

```powershell
foreach ($app in 'SHIPPING','PURCHASING','DESK','LEDGER','SALES','OPERATIONS','WORKFLOW') {
  [Environment]::SetEnvironmentVariable($app + '_DATA_ROOT', 'C:\SiteData', 'User')
}
```

> [!IMPORTANT]
> **Already have records in one of these apps?** Move them before you set its folder. The app won't start empty beside old records. Follow [Moving an existing installation](alignment/data-root.md#moving-an-existing-installation-into-a-data-root).

### 4. Open the dock

1. Choose **Start → Business Suite → Shipping & Receiving**. A black window opens. That window is the app, so leave it open.
2. In your browser, go to <http://127.0.0.1:4340> and add it to your favorites.
3. Create the first account. It's an **Admin**: it can do everything, and add other people under **Settings**.

### 5. Open the others

Open each app once from the same Start menu folder and create its first account. Then follow [The suite](suite.md) for the switches that let them share. The desk and Accounting start with sharing switched off, so sales and customers don't reach the dock until you turn it on.

### 6. Check it

- [ ] Issue a purchase order in Purchasing Manager. It appears here under **Expected** within a minute.
- [ ] Record an arrival here. It appears in Purchasing Manager under **Receiving → Arrivals to post**.
- [ ] Open **Start → Business Suite → Central Storage Backup** and choose **Back up now**. It ends with a verified backup.

> [!TIP]
> An app you haven't opened yet is listed as having no data, and doesn't stop the backup. An older backup app may report something missing instead. Open the app it names and back up again, because [updates wait for a good backup](updates.md).

## Only this app

It needs at least one sister app to be useful, because the orders come from there.

| To do this | You need |
| --- | --- |
| Receive deliveries | [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) |
| Ship sales | [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) |
| Pick customers from a list and invoice shipments | [Accounting](https://github.com/bartytime4life/Accounting) |

1. [Download the ZIP](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/archive/refs/heads/main.zip). Right-click it, choose **Properties**, tick **Unblock** if it's there, and choose **OK**. Without that, Windows can refuse to run the scripts inside.
2. Extract it to a folder that will stay put, such as `C:\Apps\Shipping & Receiving`. Don't run it from inside the ZIP.
3. Use the folder your other apps already share. If there isn't one, [make it](#2-make-a-folder-for-your-records). Set `SHIPPING_DATA_ROOT` to it, as in [step 3](#3-tell-the-apps-where-it-is).
4. Double-click **Launch.cmd**, then open <http://127.0.0.1:4340>.

The first start also puts **Central Storage Backup** in a folder beside this one and gives it a daily 9 AM task, unless you have it already. To do without it, set `CENTRAL_BACKUP_ON_START` to `0` before the first start. The app's own [daily copies](backup-and-restore.md) carry on either way.

Updates don't come by themselves this way. See [Updates without the suite](updates.md#without-the-suite).

## Every day after that

Start the app from **Start → Business Suite**, or with **Launch.cmd**. Closing its black window stops it for everyone.

To have it start when you sign in to Windows, open **Start → Business Suite**, right-click **Shipping & Receiving**, choose **More → Open file location**, and copy the shortcut. Press **Windows+R**, type `shell:startup`, press **Enter**, and paste the shortcut there.

## What goes where

![What the suite puts on your PC. Programs are in the Business Suite folder of your account, your records in the shared folder, backups in Central Storage Backups, and behind the scenes there are two scheduled tasks, a Start menu folder and private copies of Node.js and Python.](images/on-your-pc.png)

Paste any of these into the address bar of File Explorer.

| What | Where |
| --- | --- |
| The programs | `%LOCALAPPDATA%\Programs\Business Suite` |
| This app's records | `shipping` in your shared folder |
| What it shares with the other apps | `outbox\shipping` in your shared folder |
| Its daily copies | `snapshots\shipping` in your shared folder |
| Backups of the whole suite, and unsaved forms | `%USERPROFILE%\Central Storage Backups` |
| How the last update went | `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt` |

## Move to another PC

The installer doesn't move records. You do that by copying three folders while nothing is running.

1. On the old PC, choose **Back up now** in Central Storage Backup. Then close every app, and quit the Production Demand Desk from its icon near the clock.
2. Copy the whole shared folder to a private drive. Copy `.sales` and `.workflow` from your user folder too, if you use Sales and Workflow. An older Sales folder has a longer name that ends in `-sales`.
3. On the new PC, [run the installer](#1-run-the-installer), but don't open the apps yet.
4. Put the folders in place: the shared folder on the PC's own disk, the other two in your user folder. Set the [folder settings](#3-tell-the-apps-where-it-is), and any others you had added, such as the token between Sales and the desk.
5. Open the apps, sign in with your usual logins, and check that the latest arrival and shipment are there.
6. Don't use the old PC's copy again. Two copies would each hand out the same numbers.

## On a Mac or Linux

The app itself runs anywhere [Node.js 24 or later](https://nodejs.org) does. The installer, the automatic updates and Central Storage Backup are for Windows only.

```sh
SHIPPING_DATA_ROOT=/srv/business-data node server.mjs
```

---

Next: [Connect the suite](suite.md) · [Add people](settings.md#people) · [Receive your first delivery](receiving.md)
