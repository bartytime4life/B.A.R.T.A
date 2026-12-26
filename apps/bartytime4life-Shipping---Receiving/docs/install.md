> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/bartytime4life-Shipping---Receiving` before running any app-specific commands. Keep existing business records separate.

# Install

There are three ways in. Pick one.

| Way in | Good for | What you do |
| --- | --- | --- |
| **[The whole suite](#the-whole-suite)** | Running a business on it | Run one installer and answer three questions. Every app and the backup, with automatic updates |
| **[Only this app](#only-this-app)** | Adding the dock to apps you already have | Download a ZIP and double-click a file |
| **[The sample dock](../README.md#try-it-in-two-minutes)** | Looking around | Double-click **Demo.cmd**. Made-up data, nothing to set up |

> [!NOTE]
> Each change to the installer is tested on one of GitHub's Windows machines. On December 24, 2026, a script also ran it on a clean one, signed in as an ordinary user, then opened the apps and made a backup. Nobody has gone through these steps by hand on an ordinary office PC yet. If one doesn't match what you see, please [tell us](https://github.com/bartytime4life/B.A.R.T.A/issues).

## Before you start

- A 64-bit PC with Windows 10 or later. It holds the records, so keep it on while people work.
- An internet connection for the setup. The apps don't need one afterwards.
- One Windows account to run everything. Install, start and update the apps from that same account.
- If you already use any of these apps, make a backup in it first.
- If you already use the Production Demand Desk, run its **setup.cmd** once more too. That's [how the installer finds it](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/install.md). Otherwise you may get a second, empty desk.

## The whole suite

### 1. Run the installer

1. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1). Then right-click it and choose **Run with PowerShell**. On Windows 11 that can be under **Show more options**.
2. Windows asks **Do you want to open this file?** and shows **Unknown Publisher**, because the script isn't signed yet. Choose **Open**. To look at it first, choose **Cancel** and open it in Notepad. It's short.
3. Stay online and wait for **All suite apps are ready**, then press **Enter**. It fetches Node.js and Python from their own sites if the PC doesn't have them, and leaves any copies you already have alone.

It installs for your Windows account and keeps app folders that are already there. If it stops, the message says why. [What the messages mean](troubleshooting.md#the-suites-setup)

> [!TIP]
> **Is the suite here already, but Connect the apps or one of the apps isn't in the Start menu?** That step and four newer apps came on December 24, 2026. When the suite's [status](updates.md#see-what-happened) says **All enrolled apps current**, run the new installer once. It adds what's missing and leaves the rest alone.

<details>
<summary>Check the download first</summary>

Open PowerShell and run this, then compare the result with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).

```powershell
Get-FileHash "$HOME\Downloads\BusinessSuiteSetup.ps1"
```

</details>

### 2. Connect the apps

Do this before you open any of them. Choose **Start → Business Suite → Connect the apps**, and answer in the window that opens. To keep an answer that's shown in brackets, press **Enter**.

| It asks | What to put |
| --- | --- |
| **Shared folder on this PC** | `C:\SiteData`, or another folder on the PC's own disk. It's made for you, and only you and the PC's administrators can open it |
| **Business name** | As it should appear at the top of the screen |
| **Time zone** | In the US it's filled in already. It decides what “today” is |

Now this app, Purchasing Manager, the Production Demand Desk, Accounting, Sales, Operations and Workflow all use that folder. Sales and the desk also have the private token they need to talk to each other.

The business name also gives the folder a short ID, such as `smoky-hill-cycles`. You can change the name later, but **never the ID**. The apps won't mix records from two IDs.

> [!IMPORTANT]
> **Already have records in one of these apps?** Then it changes nothing, and lists the files to move and where each one goes. Close the apps, make a backup, move the files and run it again.

If it stops, the message says why. [What the messages mean](troubleshooting.md#connect-the-apps)

### 3. Open the dock

1. Choose **Start → Business Suite → Shipping & Receiving**. A black window opens. That window is the app, so leave it open.
2. In your browser, go to <http://127.0.0.1:4340> and add it to your favorites.
3. Create the first account. It's an **Admin**: it can do everything, and add other people under **Settings**.

### 4. Open the others

1. Open each app once from the same Start menu folder, and create its first account if it asks for one.
2. When you've made your desk in the Production Demand Desk, choose **Connect the apps** again and enter the desk's ID. It's shown after the desk's name. Then close Sales and open it again. Now it can send orders to the desk.
3. Follow [The suite](suite.md#connect-them) for the switches that let them share. The desk and Accounting start with sharing switched off, so sales and customers don't reach the dock until you turn it on.

### 5. Check it

- [ ] Issue a purchase order in Purchasing Manager. It appears here under **Expected** within a minute.
- [ ] Record an arrival here. It appears in Purchasing Manager under **Receiving → Arrivals to post**.
- [ ] Open **Start → Business Suite → Central Storage Backup** and choose **Back up now**. It ends with **Local backup verified**.

> [!TIP]
> An app you haven't opened yet has nothing to back up. The backup saves the rest, and lists that app under **No data in the shared folder yet**. Don't skip this check, because [updates wait for a good backup](updates.md).

## Only this app

It needs at least one sister app to be useful, because the orders come from there.

| To do this | You need |
| --- | --- |
| Receive deliveries | [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) |
| Ship sales | [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) |
| Pick customers from a list and invoice shipments | [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) |

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip). Right-click it, choose **Properties**, tick **Unblock** if it's there, and choose **OK**. Without that, Windows can refuse to run the scripts inside.
2. Extract it to a folder that will stay put, such as `C:\Apps\Shipping & Receiving`. Don't run it from inside the ZIP.
3. Use the folder your other apps already share. If there isn't one, [make it](#make-the-folder). Set `SHIPPING_DATA_ROOT` to it, as in [Tell the apps where it is](#tell-the-apps-where-it-is).
4. Double-click **Launch.cmd**, then open <http://127.0.0.1:4340>.

The first start also puts **Central Storage Backup** in a folder beside this one and gives it a daily 9 AM task, unless you have it already. To do without it, set `CENTRAL_BACKUP_ON_START` to `0` before the first start. The app's own [daily copies](backup-and-restore.md) carry on either way.

Half-filled forms are kept this way too, but updates don't come by themselves. See [Updates without the suite](updates.md#without-the-suite).

## Set up the shared folder by hand

**Connect the apps** does all of this for you. Do it by hand if you don't have the suite, or if you want to know what it does.

### Make the folder

Make it on this PC's own disk, for example `C:\SiteData`. The apps refuse a folder inside Dropbox, OneDrive or Google Drive, because syncing a live database can damage it.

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
| `site` | The ID: a short name in small letters, digits and hyphens. **Choose it once.** The apps won't mix records from two IDs |
| `name` | Your business name, as it should appear at the top of the screen |
| `time_zone` | For example `America/New_York`, `America/Chicago`, `America/Denver`, `America/Phoenix` or `America/Los_Angeles`. It decides what “today” is |

### Tell the apps where it is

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

Sales and the desk need two more settings before orders can pass between them: `SALES_DESK_ID` and `DESK_POS_TOKEN`. [How to set both](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#enable-the-feeds)

> [!IMPORTANT]
> **Already have records in one of these apps?** Move them before you set its folder. The app won't start empty beside old records. Follow [Moving an existing installation](alignment/data-root.md#moving-an-existing-installation-into-a-data-root).

## Every day after that

Start the app from **Start → Business Suite**, or with **Launch.cmd**. Closing its black window stops it for everyone. While a backup runs, for example just after an app starts, a second, empty black window can appear for a moment. It closes by itself.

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
| The records of Sales, Workflow, Maintenance, Compliance & Safety, Training and Payroll | [Folders in your user folder](#move-to-another-pc) |
| How the last update went | `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt` |

## Move to another PC

The installer doesn't move records. You do that, by copying the folders they're in while nothing is running.

1. On the old PC, choose **Back up now** in Central Storage Backup. Then close every app, and quit the Production Demand Desk from its icon near the clock.
2. Copy the whole shared folder to a private drive. From your user folder, `%USERPROFILE%`, copy the folders of the apps you use:

   | Folder | App |
   | --- | --- |
   | `.sales`, or an older one ending in `-sales` | Sales |
   | `.workflow` | Workflow |
   | `.maintenance-desk` | Maintenance |
   | `Business Suite Data` | Compliance & Safety, Training and Payroll |

3. On the new PC, [run the installer](#1-run-the-installer), but don't open the apps yet.
4. Put the folders in the same places, with the same names. Then choose [Connect the apps](#2-connect-the-apps), and give it the shared folder and the desk's ID. It keeps the business name and ID that are already there.
5. Set again what you had added yourself, such as `PUBLIC_ORIGIN` for phones.
6. Open the apps, sign in with your usual logins, and check that the latest arrival and shipment are there.
7. Don't use the old PC's copy again. Two copies would each hand out the same numbers.

## On a Mac or Linux

The app itself runs anywhere [Node.js 24 or later](https://nodejs.org) does. The installer, the automatic updates and Central Storage Backup are for Windows only.

```sh
SHIPPING_DATA_ROOT=/srv/business-data node server.mjs
```

---

Next: [Connect the suite](suite.md) · [Add people](settings.md#people) · [Receive your first delivery](receiving.md)
