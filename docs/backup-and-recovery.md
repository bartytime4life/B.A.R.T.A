# Backup and recovery

Central Storage Backup makes one ZIP with every app's records. This page explains what it protects and how sure you can be. For the steps, follow [Back up and recover](../wiki/Back-Up-and-Recover.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/backup-cycle-dark.svg">
  <img alt="How a backup earns the word verified. Five steps: copy every database while the apps run, pack one ZIP, unpack it again, check every file and database, then keep it. A second copy in a cloud folder is optional." src="images/graphics/backup-cycle-light.svg" width="100%">
</picture>

## When it runs

| When | Started by |
| --- | --- |
| Every day at 9 AM | Windows, only while you are signed in. A missed run catches up when possible |
| When an app starts | The app, after it has opened. Sample mode never asks |
| Before an update | The updater. If the backup fails, nothing is updated |
| Whenever you want | **Back up now** |

## What is inside

| Folder in the ZIP, under `data` | Holds |
| --- | --- |
| `projects` | Each app's program folder, with records that live inside it |
| `site` | The shared site folder, with the databases of the apps that use it |
| `sales`, `workflow` | Those apps' private folders |
| `maintenance`, `safety`, `training`, `payroll`, `support` | One database each |
| `portal` | Employee Portal's database and its uploaded files |
| `launcher` | IT Helpdesk and Marketing & Advertising, once they have records |
| `drafts` | Unfinished forms |
| `central` | Central's own settings and Windows tasks |

`manifest.json` lists every file with its SHA-256 fingerprint.

Signed-in sessions, cloud sign-ins, service passwords and encryption keys are left out. You enter those again after a recovery.

## What "verified" means

Central copies each database while the apps run, using SQLite's own backup method. It packs the ZIP, unpacks it into an empty folder and checks every file and every database. Only then does it say **Local backup verified**. If something that was protected yesterday is missing today, the backup fails instead of saving less.

Each database is copied at its own moment, a few seconds apart. After a recovery, look at orders that were on their way between two apps.

## Three things to know

> [!WARNING]
> **ZIPs are not encrypted.** They hold books, wages, injuries and customer details. Encrypt the disk, and keep second copies in a private folder.

> [!IMPORTANT]
> **The first copy is on the same computer.** It doesn't help if the disk fails. A second copy through Dropbox, Google Drive or OneDrive is off until you turn it on.

> [!NOTE]
> **Central never deletes a ZIP.** Watch the free space. One backup needs room for about three copies while it runs.

## Recovery

Recovery never changes live records. It writes to a new folder, and you decide what to put back.

```mermaid
flowchart TD
    A{What happened?} -->|An unfinished form is gone| B[Drafts]
    A -->|One record is wrong| C[Recover to a new folder,<br>read the old value,<br>correct it in the live app]
    A -->|An app's records are damaged| D[Recover, test a practice copy,<br>stop the apps,<br>then put the folder back]
    A -->|The PC is gone| E[Install on a new PC and use<br>a ZIP from your second copy]
```

In PowerShell on the PC with the suite:

```powershell
cd "$env:LOCALAPPDATA\Programs\Business Suite\Central-storage-backup"
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
$set = Get-ChildItem "$HOME\Central Storage Backups" -Filter 'Central-*.zip' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
& $python live.py verify $set.FullName
& $python live.py restore $set.FullName "$HOME\Central Recovery Trial"
```

The last folder must not exist yet. [The full recovery guide](../apps/Business-Central-storage-Backup/docs/recovery.md) covers putting each app back in service.

## How far it has been tested

| Tested automatically on Windows, for each change to an app | Not proven yet |
| --- | --- |
| Install every app twice, make a backup, recover it, and compare the records | A signed-off recovery of all thirteen apps together by a person |
| The same with a shared folder | Accounting with its shared-folder sign-in, which that check leaves out |
| Helpdesk and marketing records | A real lost or broken PC |

[The acceptance checklist](../apps/Business-Central-storage-Backup/docs/suite-recovery-acceptance.md) shows what a person still has to try. Practice a recovery before you depend on one.

## On Linux

There is no installer or schedule for Linux. Since December 29, 2026, `python3 live.py run` in Central's folder can also make a records backup there. It skips the Windows settings. Central's own guides don't describe this yet, so test a recovery before you rely on it.
