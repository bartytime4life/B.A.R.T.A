> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Business-Central-storage-Backup` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img src="docs/images/central.png" width="100%" alt="Central Storage Backup for Windows. Back up your business apps while they run. Check the archive and test recovery in a separate folder."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/central-checks.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/central-checks.yml/badge.svg?branch=main" alt="Central Storage Backup checks"></a>
  <a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest"><img src="https://img.shields.io/github/v/release/bartytime4life/B.A.R.T.A?label=release&amp;color=07685c" alt="Latest release"></a>
  <a href="docs/backups.md"><img src="https://img.shields.io/badge/schedule-daily%20at%209%20AM-126855" alt="Default daily backup at 9 AM"></a>
  <a href="docs/recovery.md"><img src="https://img.shields.io/badge/recovery-verified%20ZIP-155464" alt="Verified ZIP recovery"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/recovery.md">Get something back</a></b> ·
  <b><a href="docs/README.md">All guides</a></b> ·
  <b><a href="docs/customer-brief.pdf">One-page overview</a></b>
</p>

# Business Central Storage Backup

**An order said 24 wheels this morning. Now it says 12. Which number did the customer approve?**

Central keeps a tested copy of your business records on your own Windows PC while your team keeps working. Open the morning copy in a separate folder, see the old number, and ask the customer before you change anything.

![The number of wheels on a fictional order. The nine o'clock backup keeps 24. Someone changes it to 12 at about 9:40, and the live order still says 12 after a recovery.](docs/images/morning-order.png)

*Fictional records.* **[Try it in a browser](https://github.com/bartytime4life/B.A.R.T.A/raw/refs/heads/main/apps/Business-Central-storage-Backup/docs/demo.html)**: download `demo.html`, open it and follow order #1042. Nothing to install and no account.

> Central is part of the Business Suite on this page. It is not a Microsoft product and doesn't back up Microsoft Dynamics 365 Business Central.

## What it does for you

| | |
| --- | --- |
| **Backs up while you work** | Every day at 9 AM and each time an app starts. Nobody has to stop. |
| **Tests every backup** | A ZIP counts only after it has been unpacked again and every file and database checked. |
| **Notices what is missing** | If an app or database it protected yesterday is gone today, it fails loudly instead of saving less. |
| **Installs and updates thirteen apps** | One setup script. Updates wait for a good backup and leave your records alone. |
| **Keeps unfinished forms** | Supported drafts survive a restart and can follow you to another PC. |
| **Stays on your PC** | A second copy through Dropbox, Google Drive or OneDrive is your choice, and off at first. |

![The control panel with a verified local backup of Sales, Purchasing and Shipping, and a second copy in the OneDrive sync folder](docs/images/backups.png)

*The control panel with sample records.*

## Get started

1. As the Windows user who runs the apps, download **[BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1)**, right-click it and choose **Run with PowerShell**. It isn't signed, so Windows may ask first. [Checksums](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).
2. Open **Start > Business Suite**. Open each app you plan to use.
3. Open **Central Storage Backup**, choose **Back up now** and wait for **Local backup verified**.
4. [Practice a recovery](docs/recovery.md#recover-to-a-new-folder) before you depend on it.

[The installation guide](docs/install.md) covers a single app, an existing suite and moving to another PC.

> [!IMPORTANT]
> Backups run only while that Windows user is signed in. The ZIPs are **not encrypted** and are kept until you delete them. A copy on the same disk doesn't help if the disk fails, so [set up a second one](docs/backups.md#keep-a-second-copy).

## Thirteen apps, one safety net

![Central Storage Backup installs, backs up and updates Sales, Production Demand Desk, Purchasing Manager, Shipping and Receiving, Accounting, Operations, Workflow, Maintenance, Compliance and Safety, Continuing Education and Training, Payroll, Employee Portal, and Product Support](docs/images/suite-map.png)

[Where each app keeps its records](docs/suite.md) · [How updates work](docs/updates.md)

## Verify and recover a live ZIP

This needs no working app, only this folder and a ZIP you trust. In PowerShell, from this folder:

```powershell
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
$set = Get-ChildItem "$HOME\Central Storage Backups" -Filter 'Central-*.zip' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
& $python live.py verify $set.FullName
& $python live.py restore $set.FullName "$HOME\Central Recovery Trial"
```

This takes the newest ZIP. To go further back, put the full path of an older one in place of `$set.FullName`. The recovery folder must not exist yet. Nothing live is changed: records arrive under `data`, one folder for each app. Never copy a recovered file over a database that is in use.

[The recovery guide](docs/recovery.md) explains what is in the folder and how to put records back in service, Central's own settings and Windows tasks included.

## App setup

Keep one copy of each app, and leave its folders in place. Central looks beside its own folder and in the places the apps have registered. To see what it will protect:

```powershell
. .\Ensure-Python.ps1
& (Resolve-CentralPython) live.py check
```

**Don't delete an app's folder to remove it.** The backup then fails for every app. [Remove an app safely](docs/uninstall.md). An app you have never opened has nothing to protect yet, and [doesn't stop the backup](docs/suite.md#apps-that-share-a-folder).

## All the guides

| Use it | Understand it | Look after it |
| --- | --- | --- |
| [Tour](docs/tour.md) | [How it works](docs/how-it-works.md) | [Updates](docs/updates.md) |
| [Install](docs/install.md) | [The Business Suite](docs/suite.md) | [Troubleshooting](docs/troubleshooting.md) |
| [Backups](docs/backups.md) | [Security and privacy](docs/security.md) | [Uninstall](docs/uninstall.md) |
| [Recovery](docs/recovery.md) | [Installer and draft details](suite/README.md) | [Development](docs/development.md) |
| [Drafts](docs/drafts.md) | [Ask Qwen on your own PC](QWEN.md) | [Offline sets](docs/offline-sets.md) |

## What has been tested, and what hasn't

The archive, recovery and update code has [automated tests](docs/development.md#what-the-tests-cover), and you can [run a real recovery with sample data](docs/tour.md#run-a-real-recovery-with-sample-data). A recovery of **all thirteen apps together has not been signed off yet**. The [acceptance checklist](docs/suite-recovery-acceptance.md) lists what is still open. Test with your own apps before relying on it.
