# Offline recovery sets

This is the older way to copy one integrated site, with every app stopped. The [daily backup](backups.md) replaces it for most uses.

The following commands apply only to the original backup.py directory format. They are independent of the daily ZIP schedule. Its archives need `backup.py`, not `live.py`.

Use Python 3.12 or newer on the host running the seven apps. No packages are needed. This utility creates a full offline recovery set for one initialized, integrated USD site using the [shared data layout](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/alignment/data-root.md). Each app continues to own its records.

## What goes into each set

| App | Source | Recovery location |
| --- | --- | --- |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Shared site configuration, outbox and existing reconcile, model, exports and intake folders | `site/` |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Full SALES_HOME, defaulting to ~/.sales. An older Sales folder, whose name ends in `-sales`, is found by itself | `sales/` |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | Full WORKFLOW_HOME, defaulting to ~/.workflow, plus WORKFLOW_SALES_CSV if set | `workflow/` and optional `inputs/sales.csv` |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | purchasing folder or PURCHASING_DB file | `site/purchasing/purchasing.sqlite` |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | shipping folder or SHIPPING_DB file, paired with the outbox | `site/shipping/shipping.sqlite` |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | desk folder or DESK_DB file | `site/desk/desk.sqlite` |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Online Ledger folder or LEDGER_DATA, including directory, books and receipt files | `site/ledger/` |

## Make a backup

1. Save edits, stop all seven services and any publishers, scheduled jobs and monitors. Quit Desk from the tray. Keep everything stopped until the backup finishes. The tool checks for active journals and changed files but cannot detect every running writer. Never manually discard SQLite journals.
2. Run under the server account. Use the same absolute paths and overrides as the services. The utility reads the current shell environment only. Any configured app DATA_ROOT settings must agree. Replace the example paths with the existing site and a private backup location on another disk.

```powershell
$env:OPERATIONS_DATA_ROOT = 'C:\SiteData'
python backup.py check
```

3. Confirm the paths printed by the check. Check the correct site ID, connected Sales and Workflow homes and current publications. If a database is missing, locate the original before continuing. Then run the following command.

```powershell
python backup.py backup 'E:\ProtectedBackups' --stopped
```

The command prints a new verified folder. Each set contains data and a SHA-256 inventory. Session rows are removed from the copied Purchasing, Shipping and Ledger directory databases. The utility checks SQLite integrity, required tables, Ledger company file presence and the Sales and Workflow site IDs. It does not validate every attachment reference or publication, or reconcile business records. Keep earlier sets until you have tested recovery. No automatic pruning or scheduling is enabled.

**Protect the destination.** Sets contain confidential records and account data in plain files. Use restricted, encrypted storage outside source control. Checksums detect accidental changes. Only restore trusted sets. Retain the matching app versions, service configuration, credentials, certificates, external supplier folders and Desk feeds separately. Shared snapshots, Ledger's backups subfolder, single-user Ledger and browser-only data are outside this recovery set.

## Test a restore

Use the full folder printed by backup. Pick a new private local directory outside all live data, repositories and sync folders. Its parent must exist.

```powershell
$set = 'E:\ProtectedBackups\REPLACE-WITH-SET-NAME'
python backup.py verify $set
python backup.py restore $set 'C:\RecoveryTrial'
```

Restore checks the set before copying and checks the recovered files again. It refuses an existing target. Disregard any partial directory after an error and retry with a fresh path. No app is restarted or redirected automatically.

For an isolated drill use a separate host with outbound integrations disabled. In the shell that launches the test services, point all seven apps to the recovered paths. Clear old database overrides so services cannot select the original files. Review backup destinations and service-specific settings separately.

```powershell
$trial = 'C:\RecoveryTrial'
foreach ($app in 'OPERATIONS','SALES','WORKFLOW','LEDGER','PURCHASING','SHIPPING','DESK') {
    [Environment]::SetEnvironmentVariable($app + '_DATA_ROOT', "$trial\site", 'Process')
}
$env:SALES_HOME = "$trial\sales"
$env:WORKFLOW_HOME = "$trial\workflow"
$env:PURCHASING_DB = $env:SHIPPING_DB = $env:DESK_DB = $env:LEDGER_DATA = $null
$env:WORKFLOW_SALES_CSV = $null
if (Test-Path "$trial\inputs\sales.csv") { $env:WORKFLOW_SALES_CSV = "$trial\inputs\sales.csv" }
python backup.py check
```

Start each app locally from that shell. Trace a known Sales order through Desk, Purchasing and Shipping. Check a Ledger bill and receipt, Operations findings and Workflow history. Keep Shipping and its original outbox together. Before a real cutover, preserve the current installation, stop all writers, update each service's persistent configuration together and confirm the same checks before enabling outbound integrations.

Run `python -m unittest -v` for synthetic recovery tests. They use temporary databases and do not launch the applications.
