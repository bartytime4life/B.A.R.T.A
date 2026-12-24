<p align="center">
  <a href="docs/tour.md"><img src="docs/images/central.png" width="100%" alt="Central Storage Backup for Windows. Back up ten business apps while they run. Check the archive and test recovery in a separate folder."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  11 interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/Business-Central-storage-Backup/actions/workflows/windows-suite.yml"><img src="https://github.com/bartytime4life/Business-Central-storage-Backup/actions/workflows/windows-suite.yml/badge.svg?branch=main" alt="Windows suite installer build status"></a>
  <a href="https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest"><img src="https://img.shields.io/github/v/release/bartytime4life/Business-Central-storage-Backup?label=release&amp;color=07685c" alt="Latest release"></a>
  <a href="#daily-live-backups-on-windows"><img src="https://img.shields.io/badge/schedule-daily%20at%209%20AM-126855" alt="Default daily backup at 9 AM"></a>
  <a href="#verify-and-recover-a-live-zip"><img src="https://img.shields.io/badge/recovery-verified%20ZIP-155464" alt="Verified ZIP recovery"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/customer-brief.pdf">One-page overview</a></b> ·
  <b><a href="suite/README.md">Windows setup</a></b> ·
  <b><a href="#verify-and-recover-a-live-zip">Test a restore</a></b> ·
  <b><a href="#draft-recovery">Recover a draft</a></b>
</p>

# Business Central Storage Backup

**An order said 24 wheels this morning. Now it says 12. Which number did the customer approve?**

Central saves a verified copy of the records on your Windows PC while your team keeps working. Recover the morning copy to a separate folder, compare it with the current order and check with the customer before changing anything.

**[Download the interactive demo](https://github.com/bartytime4life/Business-Central-storage-Backup/raw/refs/heads/main/docs/demo.html)** and open `demo.html` in a browser. Follow order #1042 from backup to recovery with fictional data. No installation, account or cloud connection required. Prefer to read along? [See the illustrated walkthrough](docs/tour.md).

## What the operator sees

![Windows control panel showing a verified local backup of Sales, Purchasing and Shipping, with a second copy in the OneDrive sync folder](docs/images/backups.png)

*Windows control panel with sample records. The ZIP is verified locally. Check OneDrive separately for upload confirmation.*

| When you need to… | Where to look |
| --- | --- |
| Check what was saved before the morning rush | **Backups** lists the archive, databases and projects captured. |
| Keep another copy away from the computer | [Choose a sync folder](#optional-cloud-copies) for Dropbox, Google Drive or OneDrive, then confirm the upload with the provider. |
| Find unsaved work after a restart | [Draft recovery](#draft-recovery) handles supported edits separately from full backups. |
| Practice recovering a record | [Run the sample recovery](docs/tour.md#run-a-real-recovery-with-sample-data) using the same archive and recovery code as Central. |

## Start with one Windows PC

[**Download Business Suite for Windows**](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) · [Release files and checksums](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest)

The unsigned installer includes Central and ten business apps, including [Maintenance](https://github.com/bartytime4life/Maintenance). Run it online, then open **Start → Business Suite**. Already have a companion app? Check for Central before [installing it separately](#install-on-windows).

**[Continuing Education & Training](https://github.com/bartytime4life/Continuing-Education-Training)**

Update Central first, then rerun the current Windows installer to enroll Training. Enrolled servers restart after updates. Sign back in with the same account and role on the same database to recover drafts. Standalone installations can run Training’s Install.cmd under the scheduled task account. Live backups discover the Training project and archive only training.sqlite from its private data folder, by default ~/Business Suite Data/Training. For a custom location, set TRAINING_HOME before registration and launch. The task remembers it in training-home.json in Central Storage Backups. Review that file and verify a backup before changing paths. Keep service passwords outside project folders.

Check the ZIP for data/training/training.sqlite. Restore to a separate private folder, disable outbound connections and startup backups, and verify users, transcripts and pending tasks before recovery. Database copies include password hashes and task history. Protect archives and any configured cloud copies accordingly. Set TRAINING_HOME explicitly to include Training in a stopped-site backup.


Central covers [Maintenance](https://github.com/bartytime4life/Maintenance), [Continuing Education & Training](https://github.com/bartytime4life/Continuing-Education-Training), [Operations](https://github.com/bartytime4life/Operations), [Sales](https://github.com/bartytime4life/Sales), [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager), [Accounting](https://github.com/bartytime4life/Accounting), [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving), [Workflow](https://github.com/bartytime4life/Workflow), [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) and [Compliance & Safety](https://github.com/bartytime4life/compliance-safety). Start with the apps you use and [check your first backup](docs/tour.md#pilot-checklist).

> [!IMPORTANT]
> The daily task runs while the Windows user is signed in. ZIPs are unencrypted and kept until you remove them. Restrict access, monitor free space and keep a protected copy off the PC.

## Operator guide

[Daily backups](#daily-live-backups-on-windows) · [Cloud copies](#optional-cloud-copies) · [Recovery commands](#verify-and-recover-a-live-zip) · [Legacy archives](#legacy-offline-recovery-sets)

## Draft recovery

Open **Sync history** to review draft failures across all participating apps and computers connected to the same Google Drive draft workspace. Filter by computer or app and select an incident to see retries and the recovery time in your local time zone. Central shares existing and new events automatically through **Business Suite Drafts > history**. Offline changes catch up during later checks. The status above the table shows whether Google Drive has confirmed the history files.

After a Windows failure alert, Central sends one **Google Drive draft sync restored** notification when all participating apps are clear. Apps without drafts need no action. Partial recovery, missing records and unavailable checks cannot trigger the all-clear. Brief delays that resolve before a failure alert stay silent.

Central automatically retries pending drafts and deletions for all participating apps. While the panel is open, retries run about two minutes apart. With it closed, the 15-minute suite update task checks while you are signed into Windows. Scheduled backups also check. If the next check after two retries still fails, Central sends one Windows notification naming the affected apps. Checks continue until recovery. If Windows blocks delivery, check **Settings > System > Notifications > Central Storage Backup**.

The **Google Drive draft sync** tab shows all participating apps, their active draft counts, current verification results and the last verified sync for each. Central uses Demand Desk's existing read-only Google Drive metadata connection. If it needs authorization, connect Google Drive in Demand Desk under Purchasing. Choose **Check now** to refresh the results immediately. The backup ZIP destination settings stay independent.

Open **Central Storage Backup > Draft recovery** to connect your private Google Drive for desktop folder or switch back to local drafts. Sign in to the same app and workspace on another browser to resume supported drafts. For separate PCs, use the same Google Drive account and wait for the folder to sync. Drafts do not copy the underlying business databases, accounts or sign-in sessions. Keep the folder private. Anyone with access can read the files. Full ZIP uploads have separate settings.

**Already installed?** Run the [current Windows installer](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) once per PC and Windows account to enable [automatic updates for enrolled apps](suite/README.md#automatic-updates). Updates are checked at sign-in and every 15 minutes.

## Automatic setup from a business app

Each companion includes an offline copy of this app. On Windows, run its **Install.cmd** or start its normal server. Direct npm installs and the Windows setup scripts for Demand Desk and Accounting also request setup. The first app checks the bundled ZIP and installs Central Storage Backup in a sibling folder named **Business-Central-storage-Backup**. Later apps reuse the scheduled task. An existing installation, disabled task or custom schedule stays in place. Full archive uploads stay off by default. A previously connected Google Drive draft folder can reconnect automatically.

Setup checks for Node.js 24 or newer with built-in SQLite and Python 3.13 or newer with Tk, SQLite and pythonw.exe. It reuses compatible installations. If either runtime is missing, Windows setup downloads only what is needed and verifies its SHA-256 checksum before extraction. The downloads require internet access. If interrupted, reconnect and rerun **Install.cmd**.

| Private runtime | Windows location |
| --- | --- |
| [Node.js 24.24.0 with npm](https://nodejs.org/dist/v24.24.0/) for x64 or ARM64 | `%LOCALAPPDATA%\CentralStorage\Node` |
| [Python 3.14.11 with Tk](https://www.python.org/ftp/python/index-windows.json) | `%LOCALAPPDATA%\Business Central Storage Backup\Runtime` |

Setup leaves other installations and the system PATH alone. Use the Windows launchers to select the compatible runtime even when an older version is on PATH. For a terminal command in a companion folder, use `.\Ensure-Node.ps1 --version` or `.\Ensure-Node.ps1 npm start` in PowerShell. Open **Launch.cmd** inside the backup folder to view status. The task runs when you are signed in to the same Windows account. For a dedicated Ledger service, retain its separate service backups. The central task uses only the signed-in account's data paths.

The initial archive can cover just one project. Later installs add projects without invalidating older archives. Keep one active copy of each app. The installer records nonstandard project locations in `apps.json` under your private backup folder. If a protected project or database disappears, the next run reports the missing source. Keep old sets and verify any migration before updating the saved paths and baseline.

## Compliance & Safety

Run the current installer once to add the shortcut after Central has updated. The live backup includes the installed project and the saved register at %USERPROFILE%\Business Suite Data\Safety\safety.sqlite once created. A custom SAFETY_HOME must be absolute. The Windows startup registration remembers its location for scheduled runs in Central Storage Backups\safety.json. Keep the same setting for every launch. Run python live.py check and confirm safety/safety.sqlite points to the intended file. Demo data is excluded. Enrolled Safety servers restart after updates. Draft recovery stores unfinished records, notes and revisions separately for the shared register.

Set SAFETY_HOME explicitly to include the register in an offline site backup. Live restore places it at data/safety/safety.sqlite under the new recovery directory. Stop Safety and test with SAFETY_HOME pointing at a private copy of that recovered safety folder and CENTRAL_BACKUP_ON_START=0. Check the records and activity before replacing anything. Archives can contain sensitive incident notes, including copies at any configured sync destinations.

## Install on Windows

1. Sign in as the Windows user who runs the apps. Node.js and Python setup are automatic.
2. [Download the ZIP](https://github.com/bartytime4life/Business-Central-storage-Backup/archive/refs/heads/main.zip) and extract it into a permanent folder **beside the installed apps**. Alternatively, open PowerShell in their parent folder and run `git clone https://github.com/bartytime4life/Business-Central-storage-Backup.git`.
3. Double-click **Install.cmd**. It checks Python and the source folders, registers the Windows task, verifies the task and opens the control panel. Standard installation uses your signed-in account and needs no administrator password. If Windows blocks a downloaded script, use the Git checkout above.
4. Select **Back up now** to check the first archive. Later, open **Launch.cmd** to view status or change secondary destinations. The control panel can stay closed between runs.

Keep the installation in place. Run **Install.cmd** again after moving it or changing Python. Repeat installs reuse the task and keep a customized schedule. If an existing task is disabled, enable it in Task Scheduler. The installer refuses to take over an unrelated task. Use `Install.cmd /quiet` for setup without opening the panel. Exit code 2 means the task exists but some backup sources need attention. Review the paths in PowerShell from the backup app folder.

```powershell
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
& $python live.py check
```

## Daily live backups on Windows

When a startup backup overlaps a manual or pre-update backup, the second request waits up to two minutes for the archive lock. It then creates its own verified backup. If the lock remains unavailable, the updater leaves the apps unchanged. Let the active backup finish and run **Business Suite Updates** again or wait for the next scheduled check.

The **Central Storage Backup** task runs daily at 9 AM local time while signed in. Windows queues overlapping requests, catches up after missed runs when available and retries failures twice at 15-minute intervals. Use Task Scheduler to change the time or disable the task.

Each verified ZIP goes into **Central Storage Backups** under the Windows user profile. Keep space for the original, a working copy and a recovery check. Sets are never pruned automatically. The panel shows the latest attempt, the last verified ZIP, captured database names, apps with no data in the shared folder yet, empty project folders and any destination failures. An app has no data until it is first opened, and that doesn't stop the backup. Once an app's data has been backed up, a later run fails if it goes missing. See status.json in the backup folder for details. A failed run leaves previous archives intact.

### App setup

Keep one copy of each app beside the backup app. Supported folder names include the names below, each repository's GitHub clone name and its extracted ZIP name ending in `-main`. Remove duplicate copies from the parent folder to avoid backing up the wrong project.

For a shared Operations site with all four publishers and no Sales or Workflow home yet, set `CENTRAL_OPERATIONS_SITE=1` in the account that runs live backups. Use the same local folder for each publisher data root. This mode requires the site metadata, outbox, Desk, Purchasing, Shipping and online Ledger databases. Central also validates any Sales or Workflow home it discovers and refuses to drop previously protected databases. Leave the setting unset for the standard full suite. Apps with no data yet are then listed and don't stop the backup. Offline backups are unchanged.

The backup scans installed folders every run, including standalone Accounting data and Purchasing beside its server. It skips Git metadata, Python virtual environments, caches, node_modules and shared snapshot history. It also checks the default Sales and Workflow homes and reads the server account's configured app paths. Empty projects have no records to recover.

### Maintenance

Open **Start → Business Suite → Maintenance** after setup. Enrolled servers restart after updates. Reopen drafts with the same sign-in and plant database. Connect Google Drive under Draft recovery to synchronize unsaved forms. For standalone installations, update Central first and run Maintenance’s **Install.cmd**. Central captures the project and the live database at `%USERPROFILE%\.maintenance-desk\desk.sqlite` or under `CMMS_HOME`. It stores the registered home in `Central Storage Backups\maintenance.json` for scheduled runs. Use one active plant folder per account. If moving it, set the new absolute CMMS_HOME and rerun Maintenance setup. A missing registered database or conflicting environment setting stops the backup.

Check `python live.py check` for `maintenance/desk.sqlite`. After a staged restore, set CMMS_HOME to the recovered `data\maintenance` folder. Set CENTRAL_BACKUP_ON_START=0 during drills, leave Workflow disconnected and compare known work orders before switching over. Credentials remain separate. The offline site tool includes Maintenance only when CMMS_HOME is explicitly set. Stop Maintenance as well before offline capture.

**Open any supported app normally.** Once its server starts listening, the app asks Windows to run the Central Storage Backup task. Each request backs up the full set. Overlapping starts queue in order. The 9 AM schedule and manual runs remain available. Opening another browser tab in an already running app does not start a new backup.

| App | Startup that requests a backup |
| --- | --- |
| Operations | Launch.cmd, npm start or node server.mjs, including normal startup without a configured site. Explicit --demo and report-only commands skip the backup. |
| Maintenance | Launch.cmd, npm start or node server.mjs. The demo skips backup. |
| Sales, Workflow and Compliance & Safety | Each app's own Launch.cmd, npm start or node server.mjs. Demos skip the backup. |
| Purchasing Manager | Launch.cmd, npm start or node server.mjs. The optional second HTTPS listener does not send a second request. |
| Shipping & Receiving | npm start or node server.mjs |
| Production Demand Desk | The monitor starting or restarting server.cjs, npm start or node server.cjs |
| Accounting | python src/app.py or python src/online.py in Ledger's virtual environment. Maintenance commands skip the backup. |

Sales and Workflow keep an exclusive SQLite lock. Their local `lib/central-backup.mjs` handles requests through the app's open connection using a temporary directory in the private app home. No HTTP endpoint is added.

Use current companion releases for startup integration. After reinstalling an app, keep its expected sibling folder name and data locations. Keep Central Storage Backup installed and its Windows task registered under the server account. Confirm a verified ZIP after the first launch. Only older checkouts without the integration need `python integrate.py`. The installer checks the server structure and refuses to overwrite a different helper. Run `python -m unittest -v` to test startup using temporary data. The tests disable production task dispatch by default. Use `CENTRAL_BACKUP_ON_START=0` for other test servers to avoid requesting production backups.

Use permanent Windows user variables for nondefault paths. Settings made only in a terminal are invisible to the scheduled task. If any DATA_ROOT is set, the tool expects the full initialized shared site described below and checks its databases, books and site bindings. Missing previously protected databases stop publication. After a deliberate migration, review the paths and move status.json aside before starting a new baseline. External credentials, remote supplier data and services require their own recovery plan.

The normal task copies each database using SQLite's online backup API, including committed WAL data. It checks ordinary files for changes during capture. Each database has its own capture instant. Cross-app activity can straddle these instants. Check pending sales, shipments and outbox status after recovery. For a single-volume crash-consistent snapshot, an administrator on a supported host can run `./Schedule.ps1 -Snapshots` under the server account. That optional mode requires all inputs on one local volume and trusted, administrator-controlled program files. Live VSS creation requires a separate host test. The standard schedule needs no administrator rights.

### Optional cloud copies

1. Set up the Dropbox, Google Drive for desktop or OneDrive client on the host. Pick a private synced folder outside the source and local backup trees.
2. In **Launch.cmd**, select one or more services, browse to each sync folder and choose **Save destinations**. All three start disabled. The app stores only folder choices in cloud.json. It never asks for cloud passwords.
3. Run **Back up now**. After local verification, each provider gets a ZIP in a Central Storage Backups subfolder. The panel reports verification of local sync-folder copies. Check each provider for completed uploads. An unavailable folder leaves the local set intact. Turning a provider off stops future copies and leaves existing ones in place.

**Archives are unencrypted.** They may contain financial records, account data, attachments and private files from the selected projects. Use protected storage and restrict sharing. A local archive on the same disk cannot protect against disk loss.

### Verify and recover a live ZIP

Use a trusted archive. Download a cloud copy fully before recovery. In PowerShell from this project folder, run the following commands to test the newest local set.

```powershell
$set = Get-ChildItem "$HOME\Central Storage Backups" -Filter 'Central-*.zip' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
& $python live.py verify $set.FullName
& $python live.py restore $set.FullName "$HOME\Central Recovery Trial"
```

Recovery requires a new directory. Check manifest.json and data/projects, plus data/site, data/sales, data/workflow, data/overrides and data/inputs when present. Reinstall dependencies. Reconnect any explicitly overridden paths to the corresponding recovered files. Test in isolation. Stop writers only for an actual switch to replacement data. Never overwrite an open live database. Preserve the old installation until the checks below pass.

## Recover Central itself

New Windows live backups include **data/central**. Use **python live.py restore** with an absolute ZIP path and a new, private destination. Restore verifies the archive and stages files without redirecting apps, overwriting live settings, starting jobs or enabling sync. Older ZIPs still restore their original contents. The integrated-site offline tool is separate.

| Inside data/central | Recovery purpose |
| --- | --- |
| program | Central runtime, installer, recovery scripts and this guide |
| config | App registrations, data homes, cloud destinations when configured, panel settings, draft workspace, verification report and draft-history.sqlite3 when present |
| config/status.json | Protected project, database and registration inventory for the next run. Old success and archive paths are cleared. |
| registration.json | Original locations, protected sources and relevant environment paths for review |
| updates and suite | Suite enrollment, installed updater and Demand Desk launcher |
| monitor and startup | Monitor registration and the suite's startup and Sales sync scripts, when installed |
| tasks | XML for Central Storage Backup, the current user's Business Suite Updates and Business Suite startup and Sales sync jobs, when registered |

The live backup uses SQLite's online backup API for history and verifies the database and event links. A missing previously protected task, registration or history database stops publication. Check the reported missing item before changing any configuration. Unposted draft records remain in **data/drafts**. The recovery set excludes old ZIPs, staging folders, locks, unrelated jobs, temporary login tests, private sign-in exports, service tokens and encryption keys. Treat the ZIP as confidential. Configured secondary destinations receive the same contents.

### Test or restore Windows tasks

Use a trusted installed copy of Central-Tasks.ps1 and a verified archive. Run from Central in Windows PowerShell, under the original Windows account. Replace the example directory with the staged restore location.

~~~powershell
$tasks = 'C:\RecoveryTrial\data\central\tasks'
.\Central-Tasks.ps1 -Mode Test -Directory $tasks
~~~

Test registers uniquely named disabled copies without firing registration triggers. It checks settings, actions and triggers through Task Scheduler, then removes only the test copies. This does not launch the apps.

For actual recovery, close Central and the suite, pause updates and sync, and keep the old folders separate. Use registration.json as a map. Copy each recovered group to the corresponding **empty** original folder. Restore the business databases and drafts separately. Check every path, including site settings, private homes and cloud destinations, before reconnecting any provider. Keep only one active installation with the restored draft history identity. Reauthorize external accounts separately. Run **python live.py check** and verify the listed sources.

For the same account and original paths, run the following only after reviewing the XML and restoring all dependencies.

~~~powershell
.\Central-Tasks.ps1 -Mode RestoreDisabled -Directory $tasks
~~~

Existing jobs are preserved. Missing jobs are created disabled. Review them in Task Scheduler before enabling the ones you need. Run a fresh backup and test recovery before resuming normal use. On a new Windows account or changed installation path, use the current suite installer for backup and update jobs, remap registration paths, and recreate any custom startup integration for the new account. The XML is specific to the original user and paths.


## Legacy offline recovery sets

The following commands apply only to the original backup.py directory format. They are independent of the daily ZIP schedule.

Use Python 3.12 or newer on the host running the seven apps. No packages are needed. This utility creates a full offline recovery set for one initialized, integrated USD site using the [shared data layout](https://github.com/bartytime4life/Operations/blob/main/docs/alignment/data-root.md). Each app continues to own its records.

## What goes into each set

| App | Source | Recovery location |
| --- | --- | --- |
| [Operations](https://github.com/bartytime4life/Operations) | Shared site configuration, outbox and existing reconcile, model, exports and intake folders | `site/` |
| [Sales](https://github.com/bartytime4life/Sales) | Full SALES_HOME, defaulting to ~/.barta-sales | `sales/` |
| [Workflow](https://github.com/bartytime4life/Workflow) | Full WORKFLOW_HOME, defaulting to ~/.workflow, plus WORKFLOW_SALES_CSV if set | `workflow/` and optional `inputs/sales.csv` |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | purchasing folder or PURCHASING_DB file | `site/purchasing/purchasing.sqlite` |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | shipping folder or SHIPPING_DB file, paired with the outbox | `site/shipping/shipping.sqlite` |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | desk folder or DESK_DB file | `site/desk/desk.sqlite` |
| [Accounting](https://github.com/bartytime4life/Accounting) | Online Ledger folder or LEDGER_DATA, including directory, books and receipt files | `site/ledger/` |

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


[Ask Qwen locally with Ollama](QWEN.md)
