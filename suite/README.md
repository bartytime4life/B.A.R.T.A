# Business Suite for Windows

[Download the latest Windows installer](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) or [view the release and checksums](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest).

The [release workflow](https://github.com/bartytime4life/Business-Central-storage-Backup/actions/workflows/windows-suite.yml) runs on Central Storage main pushes and checks all eight main branches every ten minutes. GitHub can delay scheduled runs. A manual **Run workflow** checks for changes immediately. Unchanged versions reuse the existing download. Each release includes versions.json and SHA256SUMS.txt. The download link follows the newest published build. It does not update applications already installed on your PC.

Double-click **BusinessSuiteSetup.exe** as the Windows user who runs the apps. Leave the PC online for missing dependencies. The local build is unsigned. The installer needs no GitHub sign-in, Git, Python or Node.js to start. Use **/quiet** to omit the closing prompt.

Open **Start > Business Suite** after installation. On a new PC the first launch of Production Demand Desk initializes the login monitor. Existing monitors stay in place. Finish company setup and cloud sign-ins in the relevant apps. Setup does not configure a public Accounting web server or transfer business data to a new PC.

New installations use **%LOCALAPPDATA%\Programs\Business Suite**. Setup reuses the current account's Central Storage Backup task and its registered or neighboring app folders. Rerunning checks dependencies and recreates shortcuts. It leaves existing project files in place. If an existing folder is incomplete, restore it before rerunning. Where an older Demand Desk monitor uses a separate local checkout, Central Storage checks that checkout for desk.sqlite unless an explicit desk path is configured.

## Build and test

On Windows with Git, Python and the .NET Framework compiler, place the seven repositories alongside Central Storage with the folder names in build.py. Fetch each companion's origin/main and review the revisions. Run these commands from Central Storage.

~~~powershell
python suite/build.py
python suite/test_install.py --fresh-runtimes
~~~

The build uses committed Central Storage HEAD, the local suite scripts and each companion's origin/main. It prints the commit IDs and the executable's SHA-256 digest. The resulting **dist/BusinessSuiteSetup.exe** contains source from all eight public repositories. No Git history or local working data is packaged.

The integration test builds a separate executable with a temporary task name and shortcut directory, uses an isolated profile, installs twice and checks incomplete-folder handling. The optional fresh-runtimes flag forces real verified runtime downloads. Omitting it tests reuse of installed runtimes.
