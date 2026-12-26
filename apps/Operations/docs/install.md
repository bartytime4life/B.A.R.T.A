> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Operations` before running any app-specific commands. Keep existing business records separate.

# Install and launch

Pick the row that fits. You can start with the sample today and install for real later.

| You want | Best for | Updates |
| --- | --- | --- |
| [The sample](#try-the-sample) | Looking around. Nothing to connect | Not needed |
| [The whole suite on Windows](#install-the-whole-suite-on-windows) | Most businesses | Automatic |
| [Operations alone on Windows](#install-operations-alone-on-windows) | A PC that already runs the other apps | You replace the folder |
| [Operations on Linux](#install-operations-on-linux) | A server you already run | You pull the new version |

**Also on this page:** [Which file to double-click](#which-file-to-double-click) · [What gets put on the PC](#what-gets-put-on-the-pc) · [Check your setup](#check-your-setup) · [Updates](#updates) · [Backups](#backups) · [Move or remove it](#move-or-remove-it)

## Before you start

- Use the **computer that runs the other apps**, and the same Windows account. Operations reads their shared folder from the local disk.
- Windows needs an x64 or ARM64 PC. Setup finds or downloads everything else and asks for no administrator password.
- Linux needs Node.js 24 or newer. There are no packages to install.
- You need a current web browser on that computer. Other devices cannot open the page.

Operations is tested automatically on Windows and Ubuntu. macOS is not tested.

## Try the sample

The sample is a fictional bicycle maker. It saves nothing and does not touch your records.

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip).
2. **On Windows,** right-click the ZIP and choose **Properties**. Tick **Unblock**, select **OK**, then extract it and double-click **Demo.cmd**.
   **On Linux,** extract it and run `node server.mjs --demo` in the folder.
3. Open [http://127.0.0.1:4350/](http://127.0.0.1:4350/) if it does not open by itself.
4. Close the window or press Ctrl+C to stop.

> [!TIP]
> Unblock the ZIP **before** you extract it. Windows marks downloaded files, and the setup scripts inside will not run while they carry that mark.

If the PC has no Node.js 24, **Demo.cmd** downloads a private copy first. It changes nothing else on the PC.

The sample and the real app both use port 4350, so only one of them can run at a time. To see them side by side, run `node server.mjs --demo --port 4351`.

**To show it to someone without installing anything,** run `npm run preview`. It writes `Operations-Demo.html` and `Operations-Pickup-Review.html` to `dist`. Each is a single file that opens in any browser, needs no internet and always shows sample data.

## Which file to double-click

These are in the Operations folder on Windows.

| File | Does | Asks for a backup |
| --- | --- | --- |
| **Demo.cmd** | Starts the sample and opens it in your browser | No |
| **Launch.cmd** | Starts Operations with your site, or the sample until you connect one, and opens it | Yes. The first time, it sets the backup up |
| **Install.cmd** | Sets up or repairs the daily backup. It does not start Operations | It sets the schedule |

A window with the address stays open while Operations runs. Closing it stops Operations. After an automatic update, Operations can run without a window. [How to find it then](uninstall.md#stop-operations)

## What gets put on the PC

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/install-map-dark.png">
  <img alt="What setup puts on your PC in three groups: only for Operations, shared by all the apps, and your business records. The table below lists the same items." src="assets/install-map-light.png" width="860">
</picture></p>

| Item | Where | When |
| --- | --- | --- |
| Operations program | `%LOCALAPPDATA%\Programs\Business Suite\Operations`, or the folder you extracted | Install |
| Shortcuts | **Start > Business Suite** | Suite installer only |
| Which site to read | `OPERATIONS_DATA_ROOT`, or `operations-root.txt` in the program folder | When you [connect a site](connect.md) |
| Central Storage Backup program | `Central-storage-backup` inside the **Business Suite** folder. Beside a stand-alone Operations it is `Business-Central-storage-Backup` | Suite installer, **Install.cmd** or the first normal start |
| Task **Central Storage Backup** | Task Scheduler, daily at 9 AM | With the backup program |
| Backup archives and saved drafts | `%USERPROFILE%\Central Storage Backups` | First backup |
| Task **Business Suite Updates** and its state | Task Scheduler and `%LOCALAPPDATA%\Programs\Business Suite\Updates` | Suite installer only |
| Private Node.js | `%LOCALAPPDATA%\CentralStorage\Node` | Only if no suitable Node.js is found |
| Private Python | `%LOCALAPPDATA%\Business Central Storage Backup\Runtime` | Only if no suitable Python is found |

Operations has no database, so there is no Operations data to look after. Your records stay with the other apps and in the shared site folder.

Setup does not change your system PATH, replace a Node.js or Python you already have, or install a Windows service. Private copies come from nodejs.org and python.org, and each one is checked against a known SHA-256 value before it is used.

On Linux, nothing is added beyond the folder you extracted.

## Install the whole suite on Windows

1. Stay online, and sign in as the account that will run the apps.
2. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1).
3. The file is not code-signed, so Windows may show a warning. To check your download, compare it with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). This PowerShell command prints the value for your copy:

   ```powershell
   Get-FileHash "$HOME\Downloads\BusinessSuiteSetup.ps1" -Algorithm SHA256
   ```

4. Right-click it and choose **Run with PowerShell**. It installs Operations, the apps it works with, Maintenance, Compliance & Safety, and Continuing Education & Training. It also sets up daily backups and turns on automatic updates.
5. Open **Start > Business Suite > Operations**. You see the sample until you [connect your site](connect.md).

If setup stops, read the last message, fix that item and run it again. It reuses what is already there and does not overwrite an existing app folder. [What the messages mean](troubleshooting.md#setup-on-windows)

## Install Operations alone on Windows

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip).
2. Right-click it and choose **Properties**. Tick **Unblock** and select **OK**.
3. Extract it to a **permanent folder on a local disk**, such as `C:\Apps\Operations`. Open `apps/Operations` inside the extracted repository. Avoid Downloads, OneDrive, Dropbox and network drives.
4. Double-click **Launch.cmd**. Keep its window open while you use Operations.
5. [Connect your site](connect.md#3-tell-operations). Until then you see the sample.

The first normal start also sets up [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) from an offline copy inside the ZIP. It goes in a folder beside Operations, unless another suite app already installed it. This is why a parent folder of its own, such as `C:\Apps`, is useful. Existing schedules and cloud settings are kept.

If the backup setup reports a problem, Operations keeps running. Fix the item in the message, then double-click **Install.cmd** to finish.

<details>
<summary><b>Use npm without installing Node.js</b></summary>

The private Node.js includes npm. In the Operations folder, replace `--version` with the npm arguments you need:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version
```

Running `npm install` in the folder on Windows also sets up the backup, as **Install.cmd** does.
</details>

## Install Operations on Linux

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
cd suite/apps/Operations
node --version    # 24 or newer
node server.mjs --root /srv/site-data
```

Use your own shared folder. Stop it with Ctrl+C.

The page answers only on that computer. To see it from your desk, [bring it over with SSH](connect.md#open-it-from-another-computer).

Central Storage Backup is for Windows, so [plan your own backup](#backups) of the shared folder.

<details>
<summary><b>Start Operations with the computer (systemd)</b></summary>

This example assumes the code is in `/opt/operations`, Node.js is at `/usr/bin/node` and the shared folder is `/srv/site-data`. Run it as the user that runs the other apps, here `business`. That user must be able to read the shared folder and write to its `reconcile` folder.

```ini
# /etc/systemd/system/operations.service
[Unit]
Description=Operations
After=network.target

[Service]
User=business
WorkingDirectory=/opt/operations
ExecStart=/usr/bin/node server.mjs --watch --root /srv/site-data
Restart=on-failure
UMask=0077

[Install]
WantedBy=multi-user.target
```

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now operations
```

`--watch` [saves a daily summary](connect.md#save-a-daily-summary) for Sales and Workflow. Leave it out if you do not use them.
</details>

## Check your setup

1. The label at the top reads **Local site**, with your business name on the page. **Sample data** means no site is connected yet.
2. **Checks & feeds** shows **Verified** for each app you use.
3. On Windows, open **Launch.cmd** in the backup folder, or **Start > Business Suite > Central Storage Backup**. The last backup should be recent and verified.

## Updates

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/update-cycle-dark.png">
  <img alt="Updates in five steps. Look for a release at sign-in and every 15 minutes. Verify the publisher and SHA-256 fingerprint. Back up every app and test it. Replace program files only. Restart when the pages are idle. If the backup fails, nothing changes. If you edited a program file, that app waits. If power is lost midway, the old files are put back." src="assets/update-cycle-light.png" width="860">
</picture></p>

**The whole suite on Windows** updates itself. It looks for a release at sign-in and every 15 minutes, makes a verified backup, then replaces program files only. Operations restarts by itself when no page is in use, and your view and filters come back.

- **To see the last result,** open `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt`.
- **To pause updates,** disable **Business Suite Updates** in Task Scheduler. Enable it to resume.
- **An app listed as `deferred`** is waiting for something, such as a program file you changed. [What to do](troubleshooting.md#updates)

**Operations alone, from a ZIP:**

1. Close Operations.
2. If you use `operations-root.txt`, copy it out of the folder.
3. Delete the old Operations folder. Unblock and extract the new ZIP to the **same place with the same folder name**, because the backup app expects to find it there. `server.mjs` should sit directly in the folder, as before.
4. Put `operations-root.txt` back and start **Launch.cmd**.

There is no data to migrate.

**From Git:** stop Operations, run `git pull --ff-only` and start it again. If Git declines, there are local changes in the folder. Save those first.

## Backups

Operations keeps no records, so there is nothing of its own to back up. What matters is the data of the other apps and the shared folder.

**On Windows,** Central Storage Backup makes one tested ZIP of the installed suite apps and their data every day at 9 AM while you are signed in, and again when an app starts. After the first one:

1. Open it from the Start menu and look for **Local backup verified**.
2. [Check that your shared folder is in it](backups.md#check-what-is-covered). A folder named only in `operations-root.txt` is not.
3. Turn on a second place for the archives. They start out on the same disk as your records, and they are not encrypted.
4. [Practice a restore](backups.md#practice-a-restore) once, before you need one.

**On Linux,** [use your own tool](backups.md#backups-on-linux).

[Backups and drafts](backups.md) has the details.

## Move or remove it

[Move or uninstall](uninstall.md) covers a new PC, a single app and the whole suite. If other suite apps are staying, read it before you delete the Operations folder.

**Next:** [connect your site](connect.md) or [take the two-minute review](tour.md#try-it-yourself-a-two-minute-review).
