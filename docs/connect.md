# Connect the suite

A site is one folder on this computer where your apps share their records. You point each app at it once. Operations then reads it where it is. No database moves into it for Operations' sake, and nothing in it is changed.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/connect-steps-dark.png">
  <img src="assets/connect-steps-light.png" alt="Four steps from sample data to your own. Prepare one folder with site.json. Point Demand Desk, Purchasing, Shipping and Ledger at it. Tell Operations with operations-root.txt. Check that each app reads Verified." width="860">
</picture></p>

**In order:** [1. Prepare the folder](#1-prepare-the-folder) · [2. Point each app at it](#2-point-each-app-at-it) · [3. Tell Operations](#3-tell-operations) · [4. Check it](#4-check-it)

Already have a shared folder that the other apps use? Go straight to [step 3](#3-tell-operations).

## Before you start

- All the apps run on the **same computer**, in the same Windows account.
- The folder is on the computer's own disk, in a place of its own and not inside an app's folder. Folders inside Dropbox, OneDrive or Google Drive are refused, because syncing can damage a live database.
- All the apps describe the **same business**: one site ID, US dollars and one time zone.
- You have a [backup you have tested](backups.md#practice-a-restore) if any app already holds real records.

> [!IMPORTANT]
> Do not point a running app at a new, empty folder. It could start a second, empty set of records. Follow [moving an existing installation](alignment/data-root.md#moving-an-existing-installation-into-a-data-root) and the app's own instructions first.

## 1. Prepare the folder

1. Create a folder such as `C:\SiteData` or `/srv/site-data`.
2. Copy the [site example](alignment/site.example.json) into it as `site.json`.
3. Change `site`, `name` and `time_zone`. Leave the rest as it is.

```json
{
  "spec": "0.2.3",
  "site": "prairie-test",
  "name": "Prairie Test Cycles",
  "currency": "USD",
  "time_zone": "America/Chicago",
  "level": 1,
  "suite": null,
  "dropbox": { "intake": false, "exports": false, "backup": false, "bridge": false }
}
```

`site` is a short ID in lower-case letters, digits and hyphens. Choose it with care. Every shared record carries it, so it cannot change later. [All the rules for this file](alignment/data-root.md#sitejson) are in the contract.

## 2. Point each app at it

Each app has its own setting for the folder.

**With the whole suite on Windows,** set them all together in PowerShell, using your folder. Then restart the PC, so nothing keeps running with the old settings, and open each app once.

```powershell
foreach ($app in 'PURCHASING','DESK','SHIPPING','LEDGER','SALES','WORKFLOW','OPERATIONS') {
    [Environment]::SetEnvironmentVariable("${app}_DATA_ROOT", 'C:\SiteData', 'User')
}
```

> [!IMPORTANT]
> Do this for every app you installed, even one you do not use yet. Once a shared folder is set, the daily backup expects each installed app to have its data for this site. Until then it fails with a message such as `Missing workflow/workflow.sqlite`, and automatic updates wait for a good backup. When you have opened each app once, choose **Back up now** in Central Storage Backup and look for **Local backup verified**. [Not using Sales or Workflow?](backups.md#if-you-do-not-use-sales-or-workflow)

**With only some of the apps installed,** set just those, one at a time:

```powershell
[Environment]::SetEnvironmentVariable('PURCHASING_DATA_ROOT', 'C:\SiteData', 'User')
```

**On Linux,** set the variable in each app's service or shell, such as `PURCHASING_DATA_ROOT=/srv/site-data node server.mjs`.

Then finish each app's own setup and turn on sharing where it asks for it:

| App | Setting | In the app |
| --- | --- | --- |
| [Purchasing](https://github.com/bartytime4life/purchasing-manager) | `PURCHASING_DATA_ROOT` | In a new installation, choose **Empty workspace**. A **Demo workspace** shares nothing. Then look in **Settings** for sharing errors. |
| [Demand Desk](https://github.com/bartytime4life/production-demand-desk/blob/main/docs/connect-apps.md) | `DESK_DATA_ROOT` | Save the Week 1 Monday, then **Settings → Export files → Turn on**. One desk can share per site, and **that choice is permanent**. |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT` | Create the first account. After that it shares each arrival and shipment by itself. |
| [Ledger](https://github.com/bartytime4life/Accounting), online edition | `LEDGER_DATA_ROOT` | Create an account and a company, then **Settings → Purchasing Manager → Read orders**. This shares bills and payments for those orders. |

Good to know:

- **Ledger comes in two editions.** Only the online one shares records. With `LEDGER_DATA_ROOT` set, its launcher opens that edition.
- **Several companies in one Ledger?** Then **Read orders** is not shown, because only one company can read them. Whoever runs Ledger chooses it, in the Accounting folder and with the same `LEDGER_DATA_ROOT`: `.\.venv\Scripts\python.exe src\online.py connect-purchasing "Company name"`.
- **An older setting can win.** If `PURCHASING_DB`, `DESK_DB`, `SHIPPING_DB` or `LEDGER_DATA` is set, that app keeps using the place it names and may share nothing. Move its data first, following the app's guide, then remove the old setting.
- **Ledger can also share your customer list** with Shipping. Operations does not need it, so leave it off unless Shipping does.
- **Link old receipts in Purchasing.** If goods were received before Shipping recorded the arrival, choose **Link receipt** in Purchasing. A match made inside Shipping stays inside Shipping, and Operations keeps asking about it.
- **Mark what is not for production.** Tick **Not for production** on orders for things like office supplies. Otherwise Operations asks which material need they belong to.

Sales reaches the others through Demand Desk. [Its guide](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md) covers that step.

## 3. Tell Operations

Choose one of these. The first is the simplest.

| Way | How | Good for |
| --- | --- | --- |
| **A small file** | Save the full folder path, on one line, as `operations-root.txt` beside `server.mjs` | One installation. Nothing else on the PC changes |
| **A user variable** | Set `OPERATIONS_DATA_ROOT`. The first command in step 2 already does | The whole suite, with the shared folder included in its backups |
| **A start option** | `node server.mjs --root /srv/site-data` | Linux services and one-off checks |

Then close the window that shows Operations' address and start Operations again. If you use more than one way, `--root` wins, then the variable, then the file.

> [!NOTE]
> Central Storage Backup includes the shared folder only when a `_DATA_ROOT` user variable names it. The commands in step 2 do that. `operations-root.txt` alone does not, so back that folder up yourself.

If you name a folder that is missing or not valid, Operations stops and says why. It never falls back to the sample data on a real site.

## 4. Check it

1. The label at the top reads **Local site**, with your business name on the page.
2. In **Checks & feeds**, each app you connected reads **Verified**.
3. Select an app to see how many records it shared and when. An app can be verified and still have nothing to share, so look up one record you know from each:

   | From | Look for |
   | --- | --- |
   | Demand Desk | A sale under **Outbound**, or a material requirement under **Records** |
   | Purchasing | A purchase order under **Orders** |
   | Shipping & Receiving | A recent arrival or shipment under **Records** |
   | Ledger | A vendor bill for one of those orders under **Records** |

4. Follow one delivery through. Find a recent arrival in Shipping and its receipt in Purchasing. The same two numbers should appear on the order line in **Orders**.
5. On Windows, choose **Back up now** in Central Storage Backup and [check that the shared folder is covered](backups.md#check-what-is-covered).

Never enter made-up orders in a live site to test it. If nothing has been shared yet, wait for the first real record, or [set up a separate site](#1-prepare-the-folder) for practice.

An app that reads **No feed** has not shared anything with this folder yet. **Rejected** means a file failed its checks, and selecting the app shows the reason. [Troubleshooting](troubleshooting.md#a-source-app) covers both.

## Save a daily summary

Sales and Workflow can show what Operations found. For that, Operations saves a summary once a day while it is running.

On Windows, in the Operations folder:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 server.mjs --open --watch
```

On Linux:

```sh
node server.mjs --watch --root /srv/site-data
```

- To save one right now and stop, use `--watch --report` instead.
- **Launch.cmd** and the Start menu shortcut do not turn this on.
- Summaries are small files in `reconcile`. Operations never deletes them, so clear out old ones as your record keeping allows.

## Try it on a copy first

You can check a site without touching any app. Copy `site.json` and the complete `outbox` folder to another local folder, then start Operations with `--root` and that path. No database is needed. Copy every file, including each `manifest.json`, or the affected app will read **Rejected**.

## Open it from another computer

Operations answers only on its own PC and has no sign-in. Someone who already has SSH access to that PC can bring the page to their own computer for as long as this command runs:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4350:127.0.0.1:4350 planner@server.example.internal
```

Then open [127.0.0.1:4350](http://127.0.0.1:4350/) there. Use the same port number on both sides, or Operations refuses the request. Anyone using that computer can read the review while the connection is open.

**Next:** [work through the queue](user-guide.md) or [learn what each check means](checks.md).
