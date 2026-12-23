# Move or uninstall Operations

[Field guide](Home.md) / Lifecycle · [Recovery drill](Backups-and-drafts.md)

Removing the dashboard and retiring a business site are separate decisions. Operations has no database of posted orders to remove. Other apps may still need the site, the latest summary, the backup task and the same runtime.

## Choose the smallest change

| Desired outcome | Action | Keep |
| --- | --- | --- |
| Stop for today | Save work, end the Operations process | Everything on disk |
| Disconnect a site | Clear only the Operations path setting and stop watch mode | Publisher settings and the original site |
| Remove a standalone source copy | Retire its launcher and archive the application folder after checking backup registration | Site, exports, backups and shared dependencies |
| Move to another PC | Verify a recovery set, restore in isolation and migrate under one writer | Original installation until the new one passes checks |
| Retire a managed installation | Coordinate with Central and all affected app owners first | A verified recovery path and any services still in use |

## Before removing any installed copy

- [ ] Record the active application folder, site ID, launch command, port, version and backup account. Keep paths private. Check whether Sales or Workflow consumes nightly summaries.
- [ ] Export the review if required. Save or discard pending drafts with their owners. Confirm Drive changes have finished if used.
- [ ] Run a [verified backup and trial restore](Backups-and-drafts.md). Keep at least one usable copy outside the installation being retired.
- [ ] Check Central's registered or discovered project path. A previously protected project that vanishes can make the next archive fail. On managed installations, plan a supported replacement or retirement with the suite administrator **before** moving the folder.

## Stop or disconnect

1. Close the dashboard after saving work. In the terminal running Operations press **Ctrl+C**. For a managed launch use its normal stop mechanism. Closing a tab alone may leave the server and `--watch` running. If a custom service or scheduled job launches this instance, stop that specific job.
2. Check the expected port. On Windows, `Get-NetTCPConnection -State Listen -LocalPort 4350 -ErrorAction SilentlyContinue` shows any remaining listener. Identify its owner before acting. Do not end every Node process.
3. Remove `--root` and `--watch` from the Operations launch command if configured. Move `operations-root.txt` to a private archive outside the checkout. Clear the Operations variable only if it belongs to the installation being disconnected. Confirm Central can still locate the shared root through its other configured sources.

```powershell
# Current PowerShell process
Remove-Item Env:OPERATIONS_DATA_ROOT -ErrorAction SilentlyContinue
# Only if you previously set this Windows user variable for this installation
[Environment]::SetEnvironmentVariable('OPERATIONS_DATA_ROOT', $null, 'User')
```

On Linux, `unset OPERATIONS_DATA_ROOT` clears the current shell. Remove the corresponding entry from the launcher's configuration if you added it. Reopen terminals after any persistent change. An unconfigured source launch can show sample data. That does not prove the old site was deleted.

## Remove a standalone installation

For an unregistered ZIP or clone, move the stopped app folder into a private holding location outside Central discovery. Include local changes and ignored settings. Remove only shortcuts that point to that copy. After verifying other apps and backups, the owner can delete that archived copy when retention permits. The two offline demo HTML files can be removed independently.

A normal Windows launch may already have enrolled Central, even for a source checkout. If Central lists Operations, follow the managed path below. Do not remove Node, Python, the backup helper or a shared schedule just because Operations was removed.

## Retire a managed installation

The suite supports reinstalling and updating. This repository does not supply a per-app uninstall command. Removing a managed folder alone can break updates and backups.

- **Keeping the rest of the suite** · Stop launching Operations, remove only its shortcut if desired, and leave its registered folder available. Reassign reporting duties if nightly summaries were in use. For a replacement path, confirm registration and a successful new backup before retiring the old installation. Do not edit the previous backup inventory to hide missing sources.
- **Retiring the entire host** · After a successful transfer, close all writers. Have the Windows owner review **Business Suite Updates**, **Central Storage Backup**, Demand Desk startup entries and custom services. Disable only entries exclusively owned by the retired deployment. Verify nothing else depends on them before removing tasks, shortcuts and installation folders. Preserve the task settings for rollback.
- **Data disposal** · Apply the business retention policy separately to databases, attachments, reports, browser site data, archives and cloud copies. Deleting synced drafts can affect other PCs. Clearing browser storage can destroy unsynced work.

## Move and validate

Install the same compatible suite on the new computer. Restore to a new local path, map the owning apps' data locations, confirm business IDs and reconnect any approved cloud accounts. Keep only one set of live writers. Check the four feeds, compare known historical revisions, run a new Central backup and rehearse recovery. If validation fails, stop the new writers and reconcile any new work before switching back. Never merge SQLite files by copying them over each other.

[Install again](Install-and-launch.md) · [Reconnect publishers](Connect-the-suite.md)
