> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Business-Central-storage-Backup` before running any app-specific commands. Keep existing business records separate.

# Install

| Your situation | Go to |
| --- | --- |
| A new PC, or you want every app | [The whole suite](#the-whole-suite) |
| The suite is there, but a newer app isn't | [Add the newer apps](#add-the-newer-apps) |
| You want one app only | [One app](#one-app) |
| You want Central by itself, from its source | [From the source](#from-the-source) |
| You are changing PCs | [Move to another PC](#move-to-another-pc) |

You need Windows and an internet connection for the setup. Use the Windows account that will run the apps. No administrator password is needed.

## The whole suite

1. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1).
2. Right-click it and choose **Run with PowerShell**. On Windows 11 it may be under **Show more options**. It isn't signed, so Windows may ask first. You can read it in Notepad. To check the file first, compare it with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest):

   ```powershell
   Get-FileHash .\BusinessSuiteSetup.ps1 -Algorithm SHA256
   ```

3. Wait for **All suite apps are ready**.
4. To let the apps work together, choose **Start > Business Suite > Connect the apps** now, before you open them. [What it does](suite.md#apps-that-share-a-folder).
5. Open **Start > Business Suite** and open each app you plan to use. Each has its own first sign-in.
6. [Check your first backup](backups.md#check-that-it-works).

### What it puts on the PC

| What | Where |
| --- | --- |
| Central and thirteen apps | `%LOCALAPPDATA%\Programs\Business Suite` |
| Shortcuts | **Start > Business Suite** |
| Backups, drafts and settings | `Central Storage Backups` in your user folder |
| Daily backup | The scheduled task **Central Storage Backup** |
| Update checks | The scheduled task **Business Suite Updates**, followed by your account's ID |
| Private Node.js and Python, only if the PC lacks a suitable version | `%LOCALAPPDATA%\CentralStorage\Node` and `%LOCALAPPDATA%\Business Central Storage Backup\Runtime` |

Other versions of Node.js and Python, and the system PATH, are left alone. Folders of apps you already have are used as they are. If one is incomplete, setup stops and names it, rather than replace your files.

## Add the newer apps

Older installations have fewer than thirteen apps. Updates look after the ones you have, but don't add new ones.

1. Let [updates](updates.md#is-it-up-to-date) bring Central up to date.
2. Run the current installer again.

This adds Product Support, Employee Portal, Payroll, Maintenance, Compliance & Safety, and Continuing Education & Training if they are missing. A copy of Payroll, Employee Portal or Product Support that you unpacked yourself stays where it is. Close it before you open the new one. Both use the same records.

## One app

Every app carries its own copy of Central. Download the app's ZIP from its page, extract it to a permanent folder and run its **Install.cmd**. Central appears in a folder beside it, named `Business-Central-storage-Backup`. A second app uses the same one.

Apps installed this way don't update themselves. [All the apps](suite.md).

## From the source

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a permanent folder **beside** the apps.
2. Run **Install.cmd**. It checks Python and the apps, sets up the daily task and opens the panel.

Run it again after you move the folder. A schedule you changed is kept. `Install.cmd /quiet` skips the panel. Exit code 2 means that the task exists but an app or its data needs attention.

If Windows blocks the script, use `git clone https://github.com/bartytime4life/B.A.R.T.A.git suite` instead of the ZIP.

## Move to another PC

1. On the old PC, choose **Back up now**, wait for **Local backup verified** and copy the ZIP to the new PC.
2. Install the suite on the new PC. Don't enter anything yet.
3. [Recover the ZIP to a new folder](recovery.md#recover-to-a-new-folder), then [put each app's records in place](recovery.md#put-records-back-in-service).
4. Compare a few known records with the old PC, and make a backup on the new one.
5. Keep the old PC's data, but stop using it. Two sets of records can't be merged.

Passwords in settings, cloud sign-ins and second-copy folders don't move with the ZIP in a usable form. Set them again. If the old PC opened the apps at sign-in, [set that up again](recovery.md#start-the-apps-at-sign-in-on-a-new-pc) too.
