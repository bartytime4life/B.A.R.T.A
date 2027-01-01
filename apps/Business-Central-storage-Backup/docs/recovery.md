# Recovery

![A lost form comes back from drafts. A wrong record is looked up in a ZIP from before the change. A lost disk needs a second copy.](images/which-copy.png)

| What happened | Do this |
| --- | --- |
| An unfinished form is gone | [Drafts](drafts.md) |
| One record is wrong or missing | [Look up the old value](#look-up-one-record) |
| An app's records are damaged or gone | [Put records back in service](#put-records-back-in-service) |
| The PC is gone | [Move to another PC](install.md#move-to-another-pc), with a ZIP from your [second copy](backups.md#keep-a-second-copy) |
| Central's own settings are gone | [Recover Central itself](#recover-central-itself) |

Recovery never changes live records. It writes to a new folder, and you decide what happens next.

## Recover to a new folder

1. Pick the ZIP. To undo a mistake, take one from **before** it happened. The times in the names are in UTC.
2. If it is in a cloud folder, download it completely first.
3. Open PowerShell in the Central folder. With the suite, that is:

   ```powershell
   cd "$env:LOCALAPPDATA\Programs\Business Suite\Central-storage-backup"
   . .\Ensure-Python.ps1
   $python = Resolve-CentralPython
   Get-ChildItem "$HOME\Central Storage Backups" -Filter 'Central-*.zip' | Sort-Object LastWriteTime
   ```

4. Check it, then recover it. Use the name you picked:

   ```powershell
   $zip = "$HOME\Central Storage Backups\Central-20261224T150000Z-1a2b3c4d.zip"
   & $python live.py verify $zip
   & $python live.py restore $zip "$HOME\Central Recovery Trial"
   ```

It ends with **Recovered to**. If the folder exists already, choose another name. Use only ZIPs that you or someone you trust made.

### What is in the folder

| Under `data` | Holds |
| --- | --- |
| `projects` | Each app's program folder, with records that live inside it |
| `sales`, `workflow` | Those apps' private folders |
| `maintenance`, `safety`, `training`, `payroll`, `support` | One database each |
| `portal` | The Employee Portal's database, and its uploads in `files`. Put both back together |
| `launcher/helpdesk`, `launcher/marketing` | Persistent IT tickets and campaign history, one verified SQLite database each |
| `site` | The folder that apps share, if you have one |
| `overrides`, `inputs` | Files you pointed an app at with a setting |
| `drafts` | Unfinished forms |
| `central` | Central's own settings and Windows tasks |

`manifest.json` lists every file with its fingerprint. Add-on packages for Node.js and Python aren't included. Each app's **Install.cmd** gets them again.

## Look up one record

1. Recover the ZIP as above.
2. Start a second copy of the app on the recovered records, with sending and backups turned off. Each app's guide says how. [Links are here](suite.md).
3. Find the record and note the old value.
4. Ask the person who knows which value is right, then correct it in the live app.
5. Close the practice copy and delete the recovery folder. It holds private records.

> [!WARNING]
> Before you start any practice copy, set `$env:CENTRAL_BACKUP_ON_START = '0'` in that PowerShell window. Otherwise the copy may register itself as the real one.

## Put records back in service

1. [Recover to a new folder](#recover-to-a-new-folder) and check it on a practice copy first.
2. Stop the app, and every app that shares a folder with it. Quit Demand Desk from its tray icon.
3. Ask Central where everything belongs on this PC. This changes nothing. It prints, for each recovered group, where it came from and the two lines that put it back:

   ```powershell
   & $python live.py plan "$HOME\Central Recovery Trial"
   ```

   A ZIP from before this command existed may have no list of locations. Then use [where each app keeps its records](suite.md#where-each-app-keeps-its-records).
4. For each group you want back, run its **Rename-Item** line, which keeps the damaged folder or file under a new name, and then its **Copy-Item** line. Don't delete the renamed one until the apps are checked.
5. If several apps share a folder, bring back `site` as a whole. Mixing old and new parts breaks the links between records.
   - **If the shared folder is `Business Suite Data` in your user folder,** renaming it also moves away the records of any app that keeps its own folder there: Payroll, Employee Portal, Product Support, Training, and Compliance & Safety. An app started without them opens empty and asks for its first account.
   - Before you start any app, put each of those folders back inside the new `site`. Take them from the folder you renamed if they are undamaged and you want the newest records, or from the recovered `payroll`, `portal`, `support`, `training` and `safety` folders if not. Name them `Payroll`, `Portal`, `Support`, `Training` and `Safety`.
6. Start the apps, check the newest records and enter again what came after the backup.
7. Choose **Back up now** and look for **Local backup verified**.

For IT Helpdesk or Marketing & Advertising, completely close the B.A.R.T.A launcher (not just its browser tab). Rename the original database and any SQLite WAL, SHM or journal alongside it; keep those files as a rollback set. Return only the restored database to its original location under your user folder's `.barta/helpdesk` or `.barta/marketing`. Open the launcher and check the known record and its history. Sample mode contains no persistent records and is not recovered. Never start a second regular-mode launcher to inspect a trial copy because it opens your live home.

Each database was copied at its own moment. After a recovery, look at orders and shipments that were on their way between two apps at that time.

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
| training-startup | This PC's Training launcher, without its sign-in, when installed |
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

Existing jobs are preserved. Missing jobs are created disabled. Review them in Task Scheduler before enabling the ones you need. Run a fresh backup and test recovery before resuming normal use. On a new Windows account or changed installation path, use the current suite installer for backup and update jobs, remap registration paths, and [set up the sign-in start again](#start-the-apps-at-sign-in-on-a-new-pc). The XML is specific to the original user and paths.

### Start the apps at sign-in on a new PC

Optional. It opens every installed app when you sign in to Windows, and keeps the Sales list for Workflow fresh if you use that sync. Saved passwords don't move between PCs, so enter them again. Do this after the records are back and each app opens from **Start > Business Suite**.

In Windows PowerShell, as the Windows user who uses the apps, from the installed Central folder:

~~~powershell
.\Register-SuiteAccess.ps1 -Name Maintenance
.\Register-SuiteAccess.ps1 -Name Startup
.\Start-Suite.ps1 -Once
~~~

The first asks for the user name and password that Maintenance should accept. `Startup` makes the task **Business Suite - Startup and Sales sync**, turned off. An earlier script is kept as `Start-Suite.ps1.previous`. The last command opens the apps once and shows which are open and what is in the way of the others.

Skip what you don't use:

| Command | What it lets the app do |
| --- | --- |
| `.\Register-SuiteAccess.ps1 -Name Maintenance-Link` | Maintenance sends tasks to Workflow. Enter a Workflow account. |
| `.\Register-SuiteAccess.ps1 -Name Safety-Link` | The same for Compliance & Safety |
| `.\Register-SuiteAccess.ps1 -Name TrainingLink` | The same for Training. That Workflow account needs the site admin duty. |
| `.\Register-SuiteAccess.ps1 -Name Sales-Export` | The sync reads Sales orders. Enter a Sales account that can only view. It also needs `Sync.ps1` and `Publish.mjs` from the recovered `startup` folder in `%LOCALAPPDATA%\Business Suite\Private`. Review the paths and the site inside them first. |

These commands reset no password in any app and never replace a saved sign-in. Each file opens only for this Windows account on this PC, and backups leave it out.

When `-Once` shows every app open, turn the task on in Task Scheduler and sign in to Windows again to check it. It tries four times to open the apps and then only watches, so an app you close stays closed. If the task itself stops, Windows starts it again within five minutes. The result is in `Suite-status.json` in the private folder. To go back, turn the task off and rename the `.previous` script.
