# Backups and drafts

[Field guide](Home.md) / Recovery · [Move or uninstall](Move-or-uninstall.md)

## Know which copy you need

| What you need | Where to look | What it can recover |
| --- | --- | --- |
| An unsaved search or filter | Same browser and workspace, then Central drafts if connected | Supported editing state |
| An earlier review | Exported CSV or JSON, or site `reconcile` | A review snapshot and its coverage |
| A database or complete project | Verified Central archive and source-app backups | The backed-up data at capture time |
| An earlier version of the application | Git revision or retained suite installation | Application code only |

A summary cannot rebuild the books. Drive draft sync does not publish transactions. Keep active SQLite databases on a local disk outside synchronized storage.

## Confirm coverage on Windows

Open **Central Storage Backup** under the account running the apps. Check the last result, time, protected projects, database list and destination. The normal Windows launch requests a backup. An explicit demo or a report-only invocation does not.

For a four-publisher site without provisioned Sales or Workflow homes, use a Central version with [four-publisher backup support](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/1). The bundled ZIP in an older app may predate this option. Confirm the active Central checkout first. Set `CENTRAL_OPERATIONS_SITE=1` for the backup account only when this profile applies. All four site databases and the outbox are required. Any additional discovered Sales or Workflow home must also validate. Previously protected databases cannot silently disappear.

Use the **Central** folder for the following PowerShell commands. Use the same Python runtime and environment as the backup task. To see the interpreter and working directory, run the first two lines.

```powershell
$action = (Get-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\').Actions[0]
$action | Select-Object Execute, WorkingDirectory, Arguments
```

Confirm that the paths belong to the trusted Central installation before continuing.

```powershell
Set-Location -LiteralPath $action.WorkingDirectory
$python = $action.Execute
& $python live.py check
```

**Check** lists discovered paths. Compare them with the actual databases used by the running apps. A local `operations-root.txt` does not tell Central where to find the site. Use **Back up now** in Central if available or `& $python live.py run` to create a live set. A run can also copy to destinations already configured in Central.

## Rehearse a restore

Pick a verified archive from the panel. In the same PowerShell session, the following example selects the latest successful local set and stages recovery into a unique, previously unused directory.

```powershell
$state = Get-Content -Raw -LiteralPath "$HOME\Central Storage Backups\status.json" | ConvertFrom-Json
$archive = $state.last
if (-not $archive -or -not (Test-Path -LiteralPath $archive -PathType Leaf)) { throw 'Choose a verified archive first' }
& $python live.py verify $archive
if ($LASTEXITCODE -ne 0) { throw 'Archive verification failed' }
$trial = Join-Path $HOME ('Central Recovery Trial ' + [guid]::NewGuid())
& $python live.py restore $archive $trial
if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
```

Inspect the trial's `data` folder. Verify the site ID, expected business, most recent known records, company books, attachments and all publisher folders. A site backup can be checked with `node server.mjs --root "<trial>\data\site" --report` from Operations. Keep output private. Do not run a second production writer against a trial. Plan a cutover with each app owner and keep originals until acceptance.

## Draft recovery and Google Drive

1. Reopen the same app, site and browser profile. Check the original tab for an unsaved edit. Operations separates drafts by the report site ID and operator status. A legacy draft with no site cannot be assigned safely by guessing.
2. On supported installations Central stores local draft copies under `%USERPROFILE%\Central Storage Backups\Drafts`. For cross-computer sync, connect the same **Business Suite Drafts** workspace in Drive for desktop on both hosts. Restrict access to authorized users.
3. Check **Sync history** and **Check now**. Central uses Demand Desk's online connection to verify uploaded files. **Folder connected** alone confirms local folder access. **No drafts yet** means there is nothing to verify. **Pending** means changes or deletion markers still need confirmation. **Not checked** can retain an earlier success time.
4. Compare timestamps before discarding work. Reopen the matching workspace to recover the latest draft. A discard can propagate. Concurrent edits do not merge automatically. No recovered draft posts itself.

Treat backup ZIPs, exports, drafts and device history as private. Store recovery copies on restricted, encrypted storage. Keep more than one recovery point. See [Central's recovery instructions](https://github.com/bartytime4life/Business-Central-storage-Backup) and [draft verification](https://github.com/bartytime4life/Business-Central-storage-Backup/blob/main/suite/README.md).
