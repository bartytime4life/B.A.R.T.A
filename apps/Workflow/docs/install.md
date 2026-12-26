> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Workflow` before running any app-specific commands. Keep existing business records separate.

# Install Workflow

Workflow runs on one computer, and everybody else opens it in a browser. Pick the computer that already runs your other business apps, or the one that will.

| You have | Go to |
| --- | --- |
| Windows, and you want every app in the suite | [Windows, the whole suite](#windows-the-whole-suite) |
| Windows, and you want only Workflow | [Windows, only Workflow](#windows-only-workflow) |
| Linux | [Linux](#linux) |
| Just curious | [Try the sample](../README.md#try-it-in-two-minutes) first. It installs nothing on Windows except, if needed, a private copy of Node.js |

## Before you start

| You need | Details |
| --- | --- |
| **Computer** | Windows on x64 or ARM64, or Linux. It has to be on while people work |
| **Node.js** | Version 24 or newer. Windows setup downloads a private copy if the computer has none |
| **Account** | Your normal Windows account. No administrator rights are needed |
| **Internet** | For the download, and for Node.js and Python if they are missing |
| **Browser** | Any current one |

Sign in to Windows as the person who will run the apps every day. Everything is installed for that account only.

## Windows, the whole suite

1. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1). It is a short script, so you can read it in Notepad first.
2. Right-click the file and choose **Run with PowerShell**. On Windows 11 it may be under **Show more options**. The script is not signed yet, so Windows may ask whether you trust it. [Check the download](#check-the-download) before you agree if you want to be sure.
3. Stay online and wait until it says **All suite apps are ready**. If it stops before that, [the setup stops](troubleshooting.md#the-setup-stops) explains the message.
4. If the apps are going to share their records, open **Start > Business Suite > Connect the apps** now, before you open any of them. [Connect the other apps](setup.md#on-windows-with-one-shortcut) explains the three questions it asks. You can also do this later, but it is easiest while the apps are still empty.
5. Open **Start > Business Suite > Workflow**.
6. Continue with [the first start](#the-first-start).

This installs Workflow, [every other app in the suite](suite.md) and a daily backup, and it turns on automatic updates. Use the apps you need and leave the others closed. Folders of apps you already have are kept as they are. The [guide of the backup app](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/install.md) covers the setup in detail.

### Check the download

1. Download [SHA256SUMS.txt](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/SHA256SUMS.txt) to the same folder.
2. Open that folder in File Explorer, type `powershell` into the address bar and press **Enter**.
3. Paste this line. It answers **True** if you have the original:

   ```powershell
   (Get-FileHash .\BusinessSuiteSetup.ps1).Hash -in (-split (Get-Content .\SHA256SUMS.txt))
   ```

If it answers **False**, delete the script and download it again.

## Windows, only Workflow

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip).
2. Right-click the ZIP, choose **Properties**, tick **Unblock** and choose **OK**. Without this, Windows refuses to run the setup scripts inside.
3. Extract it to a folder you will keep, such as `C:\Apps\Workflow`. Do not use a folder that OneDrive, Dropbox or Google Drive syncs.
4. Double-click **Install.cmd**. It finds or downloads Node.js and Python and sets up [Central Storage Backup](backup-and-updates.md), which copies your records every day.
5. Double-click **Launch.cmd**. A black window opens and stays open while Workflow runs, and your browser shows the page.
6. Continue with [the first start](#the-first-start).

If you skip step 4, the first start sets up the backup by itself. To run Workflow without it, set `CENTRAL_BACKUP_ON_START` to `0` first, as described in [settings](settings.md#make-a-setting-stick).

A ZIP installation does not update itself. See [updates](backup-and-updates.md#updates).

## Linux

1. Install [Node.js 24](https://nodejs.org/en/download) or newer.
2. Download Workflow and start it:

   ```sh
   git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
   cd suite/apps/Workflow
   node server.mjs
   ```

3. Continue with [the first start](#the-first-start). Press **Ctrl+C** to stop it.

There is nothing to compile and no `npm install`.

### Start it with the computer

To keep Workflow running in the background, save this as `~/.config/systemd/user/workflow.service`. `command -v node` shows the path of your Node.js. Change both paths if yours differ.

```ini
[Unit]
Description=Workflow

[Service]
WorkingDirectory=%h/Workflow
ExecStart=/usr/bin/node server.mjs
Restart=on-failure

[Install]
WantedBy=default.target
```

Then turn it on. The last command keeps it running after you sign out.

```sh
systemctl --user daemon-reload
systemctl --user enable --now workflow
sudo loginctl enable-linger "$USER"
```

Settings go into the same file, one `Environment=` line each. See [make a setting stick](settings.md#make-a-setting-stick).

## The first start

Open [http://127.0.0.1:4370/](http://127.0.0.1:4370/) on the computer that runs Workflow. Use exactly this address. `localhost` does not work.

![The first page. It asks for a username and a new password of at least 12 characters to create the manager account.](screens/first-account.webp)

Create your manager account. The username can have 2 to 48 letters, digits, dots, underscores or hyphens, and the password needs at least 12 characters. Then make a recovery code under **Team**. Without one, nobody can let you [back in if you forget the password](troubleshooting.md#i-forgot-my-password).

You can start adding tasks at once. To fill the list from your other apps, [connect the shared folder](setup.md#connect-the-other-apps).

> [!IMPORTANT]
> Create this first account before you give the team a web address. Workflow refuses to start with an address and no manager.

## Check that it works

| Check | What you should see |
| --- | --- |
| Open **My work** | Your name at the bottom left and today’s date at the top |
| Select **New task**, add one, then open it and **Mark done** | It appears in the list, then under **Finished** |
| Open **Connections** | A card for each app. They say **Not connected** until you [connect the other apps](setup.md), and **No files** until an app shares something |
| On Windows, open **Central Storage Backup** and look at the last backup | A verified backup from today |

## What was installed

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/folders-dark.svg">
  <img src="art/folders-light.svg" width="100%" alt="Only Workflow uses its program folder, its data folder, its shortcut and its settings. The shared business files, the backups, the backup and update tasks, and Node.js and Python belong to every app.">
</picture></p>

These are the full paths, in case you need to look something up:

| What | Windows | Linux |
| --- | --- | --- |
| The program | `%LOCALAPPDATA%\Programs\Business Suite\Workflow`, or the folder you extracted the ZIP to | The folder you cloned |
| Accounts, tasks and notes | `%USERPROFILE%\.workflow\workflow.sqlite` | `~/.workflow/workflow.sqlite` |
| Shortcut | **Start > Business Suite > Workflow**, from the suite installer | None |
| Scheduled tasks | **Central Storage Backup** and, from the suite installer, **Business Suite Updates** | None |
| Private Node.js | `%LOCALAPPDATA%\CentralStorage\Node`, if the computer had none | None |
| Private Python | `%LOCALAPPDATA%\Business Central Storage Backup\Runtime`, if the computer had none | None |
| Backups | `%USERPROFILE%\Central Storage Backups` | None. [Copy the data folder yourself](backup-and-updates.md#linux) |

Workflow does not change the system PATH, install a Windows service or open a port to the network.

## Start and stop it

| | Start | Stop |
| --- | --- | --- |
| **Windows, suite** | **Start > Business Suite > Workflow** | Close its black window. After an automatic update there is no window. Use [these steps](uninstall.md#stop-workflow) or restart the computer |
| **Windows, ZIP** | **Launch.cmd** | Close its black window |
| **Linux** | `node server.mjs`, or `systemctl --user start workflow` | **Ctrl+C**, or `systemctl --user stop workflow` |

Closing the browser does not stop Workflow. If it is already running, the shortcut and **Launch.cmd** only open the page. Only one copy can run at a time for the same data.

**Next:** [connect the other apps and share it with the team](setup.md).
