# Business Suite for Windows

[Download the latest Windows setup script](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.ps1) or [view the release and checksums](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest).

The [release workflow](https://github.com/bartytime4life/Business-Central-storage-Backup/actions/workflows/windows-suite.yml) runs on Central Storage main pushes and checks all fourteen main branches every ten minutes. GitHub can delay scheduled runs. A manual **Run workflow** checks for changes immediately. Unchanged versions reuse the existing download.

The workflow only prepares a draft. PCs, the setup script and the download links keep using the published release until you [publish the draft](#publish-a-release).

Central's own checks run before every release. A new commit from another app is included only after its tests pass on main. The workflow waits up to 20 minutes for tests that are still running. If they fail or do not finish, the draft keeps that app at its published version and still updates the others. The run shows a warning naming each app held back.

Each release includes versions.json and SHA256SUMS.txt.

## Publish a release

1. Sign in to GitHub and open the [releases](https://github.com/bartytime4life/Business-Central-storage-Backup/releases). A build that is waiting is marked **Draft**. Only people who can edit this repository see it. **Changed since** lists what is new in each app.
2. Try it on a test PC, in a Windows account that doesn't have the suite. Setup keeps apps that are already there, so it wouldn't show you the new versions. Download BusinessSuiteSetup.ps1 and BusinessSuiteUpdate.zip from the draft into one folder, open PowerShell in it and run:

   ```powershell
   Unblock-File .\BusinessSuiteSetup.ps1
   powershell -ExecutionPolicy RemoteSigned -File .\BusinessSuiteSetup.ps1 -Package .\BusinessSuiteUpdate.zip
   ```

   When setup ends, disable **Business Suite Updates** in Task Scheduler straight away. Its first check runs about two minutes later and would put the published version back.
3. On GitHub, choose **Edit** on the draft, keep the tag and the files as they are, select **Set as the latest release** and choose **Publish release**. PCs install it at their next check, within about 15 minutes while someone is signed in. Enable **Business Suite Updates** on the test PC again.

The **Try the draft release** workflow does the same on clean GitHub machines. It installs the draft, updates the published release to it, and recovers a known record in every app that keeps its own. It publishes nothing. Run it from the Actions tab.

There is one draft at a time. When an app changes again, a new draft with a higher build number replaces it, so check the build number before you publish. To skip a build, leave its draft alone. If you delete it, the next run makes it again. GitHub sends no message when a draft is ready. The workflow run shows a **Waiting for approval** notice.

Don't make a release by hand. PCs accept only releases made by the workflow. The next run fails if the latest release is one that they would refuse.

## Customer demo kit

[Download BusinessSuiteDemoKit.zip](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip), extract the entire ZIP and open **Start here.html** in a browser. All 13 examples, for every component except Product Support, work offline. BusinessSuiteUpdate.zip is the separate update package.

The publisher reads the HTML demos, screenshots and PDF briefs from the commits listed in versions.json. If an asset moves, update the paths in `suite/demo_kit.py` and the matching links in `suite/demo-index.html`. The release checksum file covers both ZIPs.

## One page for all apps

Packages built in [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A) also have its front door, a page that starts and opens every app. The installer puts it in **Start > Business Suite > B.A.R.T.A** and the updater keeps it current. Packages built here don't have it, and leave an installed one alone. It keeps no records, so it isn't in the backup.

## Product Support

Let Central update first, then run the current installer once to add **Start > Business Suite > Product Support** and enroll it for updates. It uses the records in `Business Suite Data\Support` or SUPPORT_HOME, so an earlier copy's records carry over. Close that copy before opening the new one. To show orders and deliveries beside a case, run **Connect the apps** once more.

It stores no drafts. An open form holds up a restart until it is saved or closed.

## Payroll

Let Central update first, then run the current installer once to add **Start > Business Suite > Payroll** and enroll it for updates. It uses the records in `Business Suite Data\Payroll` or PAYROLL_HOME, so an earlier copy's records carry over. An earlier copy without setup files is left alone. Close it before opening the new one.

Payroll forms hold wages, so it stores no drafts, in the browser or on Drive. An open form holds up a restart until it is saved or closed.

## Employee Portal

Let Central update first, then run the current installer once to add **Start > Business Suite > Employee Portal** and enroll it for updates. It uses the records in `Business Suite Data\Portal` or PORTAL_HOME, so an earlier copy's records carry over. An earlier copy without setup files is left alone. Close it before opening the new one.

The portal stores no drafts. An open form or entry holds up a restart until it is saved or closed. A break-room screen reloads by itself.

## Maintenance

Run the current installer once to add **Start > Business Suite > Maintenance** and enroll it for updates. Let Central update first if your installation predates Maintenance support. Keep the same CMMS_HOME when reusing an existing installation. Start Maintenance once, then confirm `maintenance/desk.sqlite` in the next verified backup. Once the restart-enabled version has been launched, Maintenance restarts after enrolled updates. Sign back in as the same user on the same plant to recover unsaved forms. Use the Drafts list to select another edit or review a stale record. Connect Google Drive in Central to mirror drafts.

## Continuing Education & Training

Update Central, then run the installer once for the Training shortcut and enrollment. Launch the restart-enabled version once. Training then restarts after enrolled updates. Sign back in with the same account and role on the same database to recover drafts. The update ZIP includes version lists for eight, nine, ten, eleven, twelve, thirteen and fourteen components so older updaters can upgrade without enrolling new apps automatically. The public versions.json always contains the full list.

## Compliance & Safety

Run the current installer once to add Compliance & Safety to Start and enroll it for updates. Existing updaters continue servicing previously enrolled apps. Let the automatic updater bring Central current before rerunning setup. For standalone installations update Central first. Launch the restart-enabled version once. Safety then restarts after enrolled updates. The first person to open it creates the owner account. Sign back in with the same account to recover drafts. Injury forms are never kept as drafts. Use the Central Draft recovery settings to connect a private Google Drive folder.

The public versions.json lists all apps. BusinessSuiteUpdate.zip carries the full list as suite-versions-v6.json, a thirteen-component suite-versions-v5.json, a twelve-component suite-versions-v4.json, an eleven-component suite-versions-v3.json, a ten-component suite-versions-v2.json, a nine-app suite-versions.json and a bootstrap versions.json for the original eight-app updater. The tag suffix identifies the bootstrap manifest. The release marker tracks every revision and GitHub's asset digest covers the complete update.

## Automatic updates

Run the latest installer **once on each older Windows installation**, using the account that runs the apps. It registers a limited-permission **Business Suite Updates** task. The first check runs about two minutes later. Further checks run at sign-in and every 15 minutes while signed in. PCs that were offline catch up to the newest release.

### Restarting after an update

Apps already open before restart support was installed need one normal close and relaunch after everyone has saved their work. Windows sign-out is unnecessary. After that, the running app watches its installed revision and restarts after an update. Closed apps stay closed. Demo servers and separate services outside the enrolled suite keep their own lifecycle.

During updates, edited tabs keep their document and reconnect to the new server. This preserves in-memory details such as file selections. Untouched pages reload. Edited pages pick up new browser code on the next normal page load. A suspended tab can delay a restart. Sign in again when an app requires it. The Demand Desk tray waits for open reviews and active exports. Keep both the installation folder and the suite update state in place.

### Recovering drafts

#### Verify Google Drive uploads

**Sync history** shows ongoing incidents first. Select an incident to see its events in local time, newest first. Use **Older** and **Newer** to browse each table. The first retry may run at the same time as the failed check. Each app gets one retry event per retry cycle, even for multiple pending records. History includes brief failures that clear before a Windows notification. Times reflect observed checks, so elapsed time can include periods when the PC was off. Disconnecting or switching workspaces ends open incidents as **Stopped** on the next check.

Central keeps this PC's history and cached events from other computers in `%USERPROFILE%\Central Storage Backups\draft-history.sqlite3`. Each check exchanges event files through **Business Suite Drafts > history** in the connected Google Drive desktop folder. Each installation writes its own files, including existing incidents for that workspace. They contain the computer name, installation and workspace identifiers, app names, timestamps, event types and diagnostic messages. Draft contents, unresolved draft references, credentials and the SQLite database stay out of those files.

Select **All computers** or filter by computer. Remote names include a short identifier to distinguish similar machines. Only computers with recorded incidents appear in the remote filter. Remote events are read-only and do not trigger local retries or Windows alerts. Central retains cached events while offline and checks incoming files against online checksums when available. Disconnecting draft sync hides remote events and stops transfers without deleting files. Other computers need the updated app and the same connected Drive workspace.

After a failure alert, Central remembers which drafts still need verification across restarts. It sends one **Google Drive draft sync restored** notification once all participating apps are clear and no unmatched online files remain. A blocked recovery notification is retried after the next successful check.

Open **Central Storage Backup > Google Drive draft sync**. Central compares the workspace marker, file sizes and SHA-256 checksums with Google's online metadata using the existing Demand Desk Google Drive connection. The API access is read-only. Central retries transfers through the connected Google Drive desktop folder. Connect Google Drive in Demand Desk under Purchasing if Central reports missing or expired access.

While pending, Central checks about every two minutes with the panel open. It can resubmit missing drafts or deletions, replace older copies and receive verified newer copies. Conflicting versions with identical timestamps are left intact for review. An unreachable service or an unverified workspace triggers verification retries without writing to that workspace. After two spaced retries, another failure sends a grouped Windows notification. The message distinguishes an unavailable check from a pending transfer and excludes draft contents. Each app can alert again once it recovers. Central keeps checking and retries blocked notifications. Disconnecting draft sync turns off retries and alerts.

Checks run when the panel opens, every five minutes while it is open, and sooner after local changes. **Check now** starts an immediate check. The automatic update task checks every 15 minutes while signed in, including when the panel is closed. Scheduled backups also request verification. Overlapping checks are skipped.

**Last verified sync** is the local time when Central first confirmed the latest successful set for that app. Rechecking identical files leaves the time unchanged. **Pending** means at least one draft or removal has yet to match. **Cleared** means all saved removal markers match. **Not checked** preserves earlier successful times when verification is unavailable. **No drafts yet** has no timestamp. A legacy draft may appear under **Unassigned** until its app opens the original workspace. Only changes received by Central are visible here. An edit still held in an offline browser needs to reach its app server first.

#### Restore drafts

Standalone servers support local drafts before enrollment or Google Drive setup. Only enrolled servers restart automatically. Changes to supported controls save locally in the browser, then back up automatically to **Central Storage Backups/Drafts** on the app host. The next verified ZIP includes these files under **data/drafts**. Previously saved browser drafts join Central when the updated app first opens in that profile. Reopen the same app and workspace in another browser and sign in normally. The latest available draft opens without a prompt. Web Locks separate active tabs in the same browser. Saving or discarding can clear the draft across devices. No draft is posted automatically.

For separate Windows hosts, open **Central Storage Backup > Draft recovery > Connect Google Drive** and select your private **My Drive** folder. Central creates **Business Suite Drafts**. On another PC, sign into Google Drive for desktop with the same account, let it finish syncing, then open Central and the apps. Central looks for one existing workspace marker on a standard Windows Google Drive mount. For other layouts, connect the same parent manually. **Use local drafts only** stops future mirroring on that host and leaves existing copies in place. This setting is independent of secondary ZIP copies.

A local-only app such as Operations or standalone Accounting uses the private Windows host and connected Drive as the access boundary. For apps with sign-in, the server checks the account and workspace before returning drafts. Use the same app data and role on each host. Google Drive does not provision app accounts, sign you into an app, or synchronize posted business records. Accessing the same app server from another browser needs no Drive client on the browser device.

Examples include Sales quotes, Workflow tasks and notes, purchase orders and requisitions, Shipping and Receiving forms, Demand Desk workspace and planning inputs, Accounting journal entries and new bills or invoices, and Operations filters. If the layout or source record has changed, or a form cannot be rebuilt, a recovered draft can show the saved fields separately for copying. Passwords, sign-in steps, selected files, hidden controls and some specialized editors are excluded. A file must be reselected after reopening the browser.

Drafts can contain private business information. Use separate Windows and browser profiles. Draft files are readable to anyone with access to the connected Drive folder or the host's storage. Keep both private. Cloud copies depend on Google Drive for desktop. Check its sync status before changing computers. Reopen the app after reconnection if a draft has not arrived. When editing the same draft on different computers, the newest timestamp wins. Use one computer at a time and keep the clocks synchronized. Drafts up to 1 MiB per request are supported. If a storage warning appears, save the record normally. A sudden outage can interrupt the latest write.

Central writes each destination edit to a per-window file under Central Storage Backups, flushes it to disk, atomically replaces the previous draft and verifies the result. Reopening the panel restores pending choices without activating cloud destinations. Saving or reverting the choices clears the draft. The panel waits for open dialogs and backups before restarting and retries failed writes.

The task reads the official GitHub release, verifies its publisher, SHA-256 asset digest and the release manifests, and requires a successful Central Storage backup before applying changes. It preserves user files and settings. An edited program file blocks that app. Interrupted writes are rolled back on the next check. Git checkouts require Git, the original HTTPS remote, a clean main branch and a fast-forward. A checkout already newer than the release is left as it is. No branch changes or forced resets are performed. A separate development checkout used by an existing monitor is left in place.

Open **%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt** to see deferred apps and failures. Correct conflicts before retrying. To pause or resume updates, disable or enable **Business Suite Updates** in Task Scheduler. The daily Central Storage Backup task is separate. Keep your backups for recovery, especially before running new application code that may migrate a database.

Sign in as the Windows user who runs the apps. Right-click **BusinessSuiteSetup.ps1** and choose **Run with PowerShell**. On Windows 11 it may be under **Show more options**. Stay online while it runs. Setup needs no administrator rights, GitHub sign-in, Git, Python or Node.js to start.

The script is short, so you can read it in Notepad first. It downloads BusinessSuiteUpdate.zip from the latest release, checks the publisher and the SHA-256 digest GitHub recorded, unpacks it to a temporary folder and runs Install-Suite.ps1 from there. It doesn't change Windows security settings. It isn't signed, so Windows may still ask before running it. If Windows reports a threat, stop and check the file against SHA256SUMS.txt.

For a PC with a slow connection, download BusinessSuiteUpdate.zip yourself and add **-Package** with its path. Missing runtimes still need the internet. Use **-Quiet** to skip the closing prompt:

~~~powershell
powershell -ExecutionPolicy RemoteSigned -File .\BusinessSuiteSetup.ps1 -Package .\BusinessSuiteUpdate.zip -Quiet
~~~

RemoteSigned refuses a downloaded, unsigned script until you review it and choose **Unblock** in its Properties.

Open **Start > Business Suite** after installation. On a new PC the first launch of Production Demand Desk initializes the login monitor. Existing monitors stay in place. Finish company setup and cloud sign-ins in the relevant apps. Setup does not configure a public Accounting web server or transfer business data to a new PC.

New installations use **%LOCALAPPDATA%\Programs\Business Suite**. Setup reuses the current account's Central Storage Backup task and its registered or neighboring app folders. Rerunning checks dependencies and recreates shortcuts. It leaves existing project files in place. If an existing folder is incomplete, restore it before rerunning. Where an older Demand Desk monitor uses a separate local checkout, Central Storage checks that checkout for desk.sqlite unless an explicit desk path is configured.

## Connect the apps

Choose **Start > Business Suite > Connect the apps** before opening the apps for the first time. It asks for a folder, the business name and the time zone, then points Operations, Sales, Purchasing Manager, Accounting, Shipping & Receiving, Workflow, Demand Desk and Product Support at that folder and makes the private token Sales uses to send orders to Demand Desk. If an app already has records, it lists the files to move and changes nothing. A site that is already set up is kept. Compliance & Safety, Training, Maintenance, Payroll and Employee Portal keep their own folders and aren't changed.

On a PC that already has the suite, run the new installer once to add this shortcut.

1. Start the apps again and create the first account in each.
2. Create your desk in Demand Desk, then run **Connect the apps** again and enter the desk's ID.
3. [Turn on sharing](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md#enable-the-feeds) in Demand Desk and Accounting. The apps ask first because it shows customer names to the team.

The folder's ID and the publishing desk can't be changed later, so practice on a PC without real records. Once connected, **Accounting** opens Ledger's online edition. Books kept in the single-user app stay where they are and open with `Launch.cmd single` in the Accounting folder.

## Build and test

On Windows with Git and Python, place the thirteen companion repositories alongside Central Storage with the folder names in build.py. Fetch each companion's origin/main and review the revisions. Run these commands from Central Storage.

~~~powershell
python suite/build.py
python suite/test_install.py --fresh-runtimes
python suite/test_restarts.py
python suite/test_restarts.py --browser
python suite/test_restarts.py --disk
python suite/test_restarts.py --disk --standalone
~~~

The build uses committed Central Storage HEAD, the local suite scripts and each companion's origin/main. It prints the commit IDs and the package's SHA-256 digest. The resulting **dist/BusinessSuiteUpdate.zip** contains source from all fourteen public repositories. No Git history or local working data is packaged.

The integration test builds a separate package with a temporary task name and shortcut directory, uses an isolated profile, installs twice and checks incomplete-folder handling. The optional fresh-runtimes flag forces real verified runtime downloads. Omitting it tests reuse of installed runtimes.

The restart tests use temporary profiles, temporary ports and the enrolled Accounting virtual environment. The disk tests remove the host cache before recovery in a fresh browser. The standalone run starts without enrollment or Drive, then connects a simulated Drive folder. Payroll, Employee Portal and Product Support are left out of the disk tests, because they keep no drafts. The browser test uses Chrome and Purchasing Manager's Playwright development dependency.
