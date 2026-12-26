> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Sales` before running any app-specific commands. Keep existing business records separate.

# Install Sales

Choose one way to install. You can start with Sales alone and add the other apps later.

For a rehearsal with fictional data, follow the [pilot checklist](pilot.md). **Installing the suite puts the programs on disk.** Each app still needs to point to the same site and publish its records before Sales can show a connected order.

| | Best for | Updates |
| --- | --- | --- |
| [Business Suite on Windows](#install-the-whole-suite-on-windows) | Most businesses | Automatic |
| [Sales alone on Windows](#install-sales-alone-on-windows) | Quotes and orders without the other apps | You replace the folder |
| [Sales on Linux](#install-sales-on-linux) | A server you already run | You pull the new version |

## Before you start

- Pick **one computer** to be the host. It needs to be on whenever people use Sales. Run only one copy per site.
- Sign in to that computer with the account that will always run Sales. The database belongs to that account.
- Windows needs an x64 or ARM64 PC. Setup finds or downloads everything else and does not need an administrator password.
- Linux needs Node.js 24 or newer. There are no packages to install.
- Colleagues need only a current web browser.

Sales is tested automatically on Windows and Ubuntu. macOS is not tested.

## What gets put on the PC

<img src="images/whats-installed.png" alt="Data, programs and Windows entries that an installation can create, described in the table below" width="860">

| Item | Where | When |
| --- | --- | --- |
| Orders, history and accounts | `%USERPROFILE%\.sales` (Linux: `~/.sales`). [Earlier installs](backup.md) keep their longer name | First normal start |
| Sales program | The folder you extracted, or `%LOCALAPPDATA%\Programs\Business Suite\Sales` | Install |
| Central Storage Backup program | `Business-Central-storage-Backup` beside the Sales folder. In a new suite install it is `Central-storage-backup` inside the Business Suite folder | Windows, first normal start or **Install.cmd** |
| Backup archives and saved drafts | `%USERPROFILE%\Central Storage Backups` | Windows, first backup |
| Task **Central Storage Backup** | Task Scheduler, daily at 9 AM | Windows |
| Private Node.js | `%LOCALAPPDATA%\CentralStorage\Node` | Windows, only if no suitable Node.js is found |
| Private Python | `%LOCALAPPDATA%\Business Central Storage Backup\Runtime` | Windows, only if no suitable Python is found |
| Task **Business Suite Updates** and its state | Task Scheduler and `%LOCALAPPDATA%\Programs\Business Suite\Updates` | Suite installer only |
| Shortcuts | **Start > Business Suite** | Suite installer only |

Setup does not change your system PATH or replace a Node.js or Python you already have. Downloads come from nodejs.org and python.org and are checked against a known SHA-256 value before use. Sales does not install a Windows service.

The demo creates no database and requests no backup. On Windows it may still download private Node.js.

## Install the whole suite on Windows

1. Stay online and signed in as the account that will run the apps.
2. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1).
3. The file is not code-signed, so Windows may show a warning. To check your download, compare it with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). This PowerShell command prints the value for your copy:

   ```powershell
   Get-FileHash "$HOME\Downloads\BusinessSuiteSetup.ps1" -Algorithm SHA256
   ```

4. Right-click it and choose **Run with PowerShell**. It installs Sales, the apps it works with, Maintenance, Compliance & Safety, and Continuing Education & Training. It also sets up daily backups and turns on automatic updates.
5. Open **Start > Business Suite > Sales**, then [create the first manager](#create-the-first-manager).

If setup stops, read the last message, fix that item and run it again. It reuses what is already installed and does not overwrite existing app folders.

## Install Sales alone on Windows

| File | What it does | How to verify |
| --- | --- | --- |
| `Demo.cmd` | Starts the in-memory sample with sending disabled | Port 4361 shows **Sample workspace** |
| `Install.cmd` | Prepares the runtimes and registers or reuses Central Storage Backup. It does not launch the order book. | Look for **Central Storage Backup ready** and check the task under your account |
| `Launch.cmd` | Starts Sales, opens the browser and requests backup setup after the server starts listening | Check the manager screen or sign-in on port 4360, then check Central separately |
| `Check-Setup.cmd` | Checks settings and published files. The launcher can provision Node first. | Use `.\Check-Setup.cmd --json` for a report without a pause. See [exit codes](companions.md#check-the-sales-host). |

### First launch from a ZIP

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip).
2. Extract it to a **permanent folder on a local disk**, such as `C:\Apps\Sales`. Open `apps/Sales` inside the extracted repository. Avoid Downloads, OneDrive, Dropbox and network drives.
3. Double-click **Launch.cmd**. Keep the window open while you use Sales.
4. The first start also sets up [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) in a folder beside Sales. This is why a parent folder of its own, such as `C:\Apps`, is useful.
5. [Create the first manager](#create-the-first-manager).

If the backup setup reports a problem, Sales keeps running. Fix the item in the message and run **Install.cmd**.

## Install Sales on Linux

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
cd suite/apps/Sales
node --version    # 24 or newer
node server.mjs
```

Stop it with Ctrl+C. Central Storage Backup is for Windows, so plan [your own backup](backup.md#back-up-on-linux).

<details>
<summary><b>Start Sales with the computer (systemd)</b></summary>

This example assumes the code is in `/opt/sales`, Node.js is at `/usr/bin/node` and a `sales` user with a home directory exists. Adjust the paths to match.

```ini
# /etc/systemd/system/sales.service
[Unit]
Description=Sales
After=network.target

[Service]
User=sales
WorkingDirectory=/opt/sales
EnvironmentFile=-/etc/sales.env
ExecStart=/usr/bin/node server.mjs
Restart=on-failure
UMask=0077

[Install]
WantedBy=multi-user.target
```

Put [settings](configuration.md) such as `SALES_DATA_ROOT=/srv/site-data` in `/etc/sales.env`, one per line. Make that file readable only by root, because it can hold the Demand Desk token.

```sh
sudo chmod 600 /etc/sales.env
sudo systemctl daemon-reload
sudo systemctl enable --now sales
```
</details>

## Create the first manager

<img src="images/first-run.png" alt="First-run page asking for a username and a password of at least 12 characters" width="760">

1. On the host, open [http://127.0.0.1:4360/](http://127.0.0.1:4360/). Use the numbers. `localhost` is refused.
2. Choose a username and a password of at least 12 characters.
3. Open **Team** and add a **second manager** straight away. If you work alone, [make a recovery code](user-guide.md#recovery-code) there instead. One of the two is your way back in if you forget your password.

Then [write your first quote](user-guide.md#write-a-quote).

## Share it with the team

Create the manager account first. Then follow [private access](companions.md#private-access) to put Sales behind HTTPS on your own network. Do not open port 4360 to the internet.

## Connect the other apps

Follow [Connect the apps](companions.md). Sales works alone until you do.

## Check your setup

Run the command for your platform in the same account and environment as Sales. The check reads settings and published files. Test logins, browser links, backups and actual sending separately.

```powershell
.\Check-Setup.cmd
```

```sh
node scripts/check-site.mjs
```

[What the results mean](companions.md#check-the-sales-host)

## Update Sales

**Suite on Windows.** Updates are checked at sign-in and every 15 minutes. A verified backup is made before files change. Sales restarts itself when nobody is in the middle of something. See `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt` for the last result. To pause updates, disable **Business Suite Updates** in Task Scheduler.

**Sales alone, from a ZIP.**

1. [Back up](backup.md) and stop Sales.
2. Rename the old folder, for example to `Sales-old`, and move it out of the parent folder. Two copies side by side confuse the backup.
3. Extract the new ZIP to the original location and name.
4. Start Sales and check a few orders. Delete the old copy later.

**From Git.** Back up, stop Sales, run `git pull --ff-only`, and start it again.

Your orders are not in the program folder, so none of this moves them.

## Move to another computer

If you set `SALES_HOME`, use that actual folder in place of `.sales` below. The same goes for an older folder whose name ends in `-sales`. Set the new absolute path under the destination account before launching. Keep the old host stopped during cutover.

1. On the old computer, stop Sales and copy the whole `.sales` folder.
2. On the new computer, install Sales but **do not start it**.
3. Put `.sales` in the user folder of the account that will run it.
4. If you use the suite, move the shared site folder and the other apps as well. The Sales database only opens with the site it was first connected to. Follow the [migration guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/alignment/data-root.md#moving-an-existing-installation-into-a-data-root).
5. Set the same `SALES_` settings and start Sales. Accounts and passwords come along.
6. Check several orders, then retire the old copy. Never let both run as the live system.

## Remove Sales

See [Uninstall](uninstall.md).
