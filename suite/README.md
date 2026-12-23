# Business Suite for Windows

[Download the latest Windows installer](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) or [view the release and checksums](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest).

The [release workflow](https://github.com/bartytime4life/Business-Central-storage-Backup/actions/workflows/windows-suite.yml) runs on Central Storage main pushes and checks all eight main branches every ten minutes. GitHub can delay scheduled runs. A manual **Run workflow** checks for changes immediately. Unchanged versions reuse the existing download. Each release includes versions.json and SHA256SUMS.txt.

## Automatic updates

Run the latest installer **once on each older Windows installation**, using the account that runs the apps. It registers a limited-permission **Business Suite Updates** task. The first check runs about two minutes later. Further checks run at sign-in and every 15 minutes while signed in. PCs that were offline catch up to the newest release.

### Restarting after an update

Apps already open before restart support was installed need one normal close and relaunch after everyone has saved their work. Windows sign-out is unnecessary. After that, the running app watches its installed revision and restarts after an update. Closed apps stay closed. Demo servers and separate services outside the enrolled suite keep their own lifecycle.

During updates, edited tabs keep their document and reconnect to the new server. This preserves in-memory details such as file selections. Untouched pages reload. Edited pages pick up new browser code on the next normal page load. A suspended tab can delay a restart. Sign in again when an app requires it. The Demand Desk tray waits for open reviews and active exports. Keep both the installation folder and the suite update state in place.

### Recovering drafts

In an enrolled app, edits to supported controls write to a local browser journal and then IndexedDB with strict durability. Reopen the same app address in the same normal browser profile, with the same app account and workspace. The most recent available draft opens automatically. Separate tabs have independent drafts in browsers supporting Web Locks. Nothing is submitted automatically. Save finished work normally. Closing the tab preserves the draft. Using the editor's own cancel or discard control can remove it.

Examples include Sales quotes, Workflow tasks and notes, purchase orders and requisitions, Shipping and Receiving forms, Demand Desk workspace and planning inputs, Accounting journal entries and new bills or invoices, and Operations filters. If the layout or source record has changed, or a form cannot be rebuilt, a recovered draft can show the saved fields separately for copying. Passwords, sign-in steps, selected files, hidden controls and some specialized editors are excluded. A file must be reselected after reopening the browser.

Browser drafts can contain private business information. Use a separate Windows and browser profile for each person. Account and workspace matching controls automatic display. It does not encrypt browser storage or isolate people sharing a browser profile. Browser drafts are local to the browser and are outside the suite archives and cloud copies. Private mode, clearing site data, storage eviction, or changing the host or port can prevent recovery. If a storage warning appears, keep the tab open and save the record. A sudden power cut can lose changes that have not finished writing.

Central writes each destination edit to a per-window file under Central Storage Backups, flushes it to disk, atomically replaces the previous draft and verifies the result. Reopening the panel restores pending choices without activating cloud destinations. Saving or reverting the choices clears the draft. The panel waits for open dialogs and backups before restarting and retries failed writes.

The task reads the official GitHub release, verifies its publisher, SHA-256 asset digest and eight revisions, and requires a successful Central Storage backup before applying changes. It preserves user files and settings. An edited program file blocks that app. Interrupted writes are rolled back on the next check. Git checkouts require Git, the original HTTPS remote, a clean main branch and a fast-forward. No branch changes or forced resets are performed. A separate development checkout used by an existing monitor is left in place.

Open **%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt** to see deferred apps and failures. Correct conflicts before retrying. To pause or resume updates, disable or enable **Business Suite Updates** in Task Scheduler. The daily Central Storage Backup task is separate. Keep your backups for recovery, especially before running new application code that may migrate a database.

Double-click **BusinessSuiteSetup.exe** as the Windows user who runs the apps. Leave the PC online for missing dependencies. The local build is unsigned. The installer needs no GitHub sign-in, Git, Python or Node.js to start. Use **/quiet** to omit the closing prompt.

Open **Start > Business Suite** after installation. On a new PC the first launch of Production Demand Desk initializes the login monitor. Existing monitors stay in place. Finish company setup and cloud sign-ins in the relevant apps. Setup does not configure a public Accounting web server or transfer business data to a new PC.

New installations use **%LOCALAPPDATA%\Programs\Business Suite**. Setup reuses the current account's Central Storage Backup task and its registered or neighboring app folders. Rerunning checks dependencies and recreates shortcuts. It leaves existing project files in place. If an existing folder is incomplete, restore it before rerunning. Where an older Demand Desk monitor uses a separate local checkout, Central Storage checks that checkout for desk.sqlite unless an explicit desk path is configured.

## Build and test

On Windows with Git, Python and the .NET Framework compiler, place the seven repositories alongside Central Storage with the folder names in build.py. Fetch each companion's origin/main and review the revisions. Run these commands from Central Storage.

~~~powershell
python suite/build.py
python suite/test_install.py --fresh-runtimes
python suite/test_restarts.py
python suite/test_restarts.py --browser
python suite/test_restarts.py --disk
~~~

The build uses committed Central Storage HEAD, the local suite scripts and each companion's origin/main. It prints the commit IDs and the executable's SHA-256 digest. The resulting **dist/BusinessSuiteSetup.exe** contains source from all eight public repositories. No Git history or local working data is packaged.

The integration test builds a separate executable with a temporary task name and shortcut directory, uses an isolated profile, installs twice and checks incomplete-folder handling. The optional fresh-runtimes flag forces real verified runtime downloads. Omitting it tests reuse of installed runtimes.

The restart tests use temporary profiles, temporary ports and the enrolled Accounting virtual environment. The browser test uses Chrome and Purchasing Manager's Playwright development dependency.
