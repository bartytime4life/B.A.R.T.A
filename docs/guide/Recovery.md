# Back up, recover and update

## Locate the active records

Read the environment of the process that actually launches the app. A new PowerShell window may have different settings. Record the host, user, application folder, Git revision, company, currency, site ID and latest PO number privately.

| First matching configuration | Live database | Automatic copies by default |
| --- | --- | --- |
| `PURCHASING_DB` is a file path | That file | `backups` beside that file |
| `PURCHASING_DATA_ROOT` is set | `purchasing/purchasing.sqlite` under the root | `snapshots/purchasing` under the root |
| Neither | `purchasing.sqlite` beside `server.mjs` | `backups` beside the database |

`PURCHASING_BACKUPS` overrides the automatic destination. `:memory:` has no persistent file. Never put a live SQLite database on a network share or in a cloud-synced folder. One server owns the live file.

## Take a checked snapshot

1. Have users finish edits. Confirm **Settings** shows the expected workspace. Record the most recent order and receipt for a restore check.
2. In the same launch environment and application folder run `node backup.mjs`. If Windows provisioned Node privately, use the command below.
3. Read the printed destination. The manual snapshot is a timestamped sibling of the database. Copy it outside the application folder to a protected backup destination. Verify the copy before changing anything.
4. Preserve the site file, published records, deployment configuration and any external backups separately. A records export is insufficient for restoring accounts. Snapshots contain business data and password hashes. Keep them out of Git and support tickets.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 backup.mjs
```

The [snapshot code](../../snapshot.mjs) makes a SQLite copy, removes sessions and checks integrity. The running app retains the latest 14 dated daily copies, refreshing today’s copy about hourly after changes. Manual snapshots have separate names and do not expire automatically. Review **Settings** for the latest result. Central Storage Backup has its own schedule and archives.

## Practise a restore

Use a private, isolated test environment without production connector settings. Copy a verified snapshot to a **new working file**. Keep the archive unchanged. Use a different browser profile. The file override isolates this run from normal suite exchange.

```powershell
$env:PURCHASING_DB = "C:\RestoreTest\working-copy.sqlite"
if (!(Test-Path -LiteralPath $env:PURCHASING_DB -PathType Leaf)) { throw "Copy the snapshot first" }
$env:PURCHASING_BACKUPS = "C:\RestoreTest\snapshots"
$env:CENTRAL_BACKUP_ON_START = "0"
$env:PORT = "4396"
node server.mjs
```

Sign in again at [the test address](http://127.0.0.1:4396/). Compare company, latest PO, approval history, a receipt and a bin balance. An unexpected setup screen is a failed check. Stop with Ctrl+C, close that terminal and retain the original copy.

## Move to a suite folder or recover live service

- Pause edits and stop the server. Preserve the current database and any matching `-wal` and `-shm` sidecars together. Keep the original intact. Do not combine sidecars from different versions.
- For a new site, place a verified working copy in the empty target `purchasing/purchasing.sqlite` under the approved local root. If the destination already contains records, stop and identify the authoritative workspace. There is no automatic merge.
- For recovery, compare the snapshot time with downstream receipts, bills and published versions. An older database may be unable to publish over newer records. Reconcile with the other app owners before restoring sharing. Preserve manifests and do not erase newer history to force publication.
- Configure the normal launch environment, clear any temporary database override for suite use and start exactly one server. Verify the restored identifiers, check publication status and confirm a new backup succeeds before reopening access.

## Upgrade and roll back

Record the current version with `git rev-parse HEAD` and inspect `git status --short`. Take a snapshot first. For a clean Git checkout on main, stop the app and use `git pull --ff-only origin main`. If Git reports local changes or divergence, preserve that work and review it before continuing. For ZIP installations extract the replacement into a new folder and explicitly point it at the intended records. Check the Central registration if the path changes.

Restart with the original settings. Check an existing order, receipt, user role and suite connection. If verification fails, pause writes, preserve the failed state and test the previous code with the matching pre-upgrade snapshot in isolation. Reconcile any newer activity before cutting back.

[Installation](Install.md) · [Suite checklist](Suite.md) · [Uninstall](Uninstall.md)
