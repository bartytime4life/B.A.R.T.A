# Backups and updates

On Windows both happen by themselves. This page tells you how to check them, how to bring a backup back and what to do on Linux.

**On this page:** [Backups](#backups) · [Restore a backup](#restore-a-backup) · [Move to another computer](#move-to-another-computer) · [Updates](#updates) · [Linux](#linux)

## Backups

The first start of Workflow on Windows sets up **Central Storage Backup**, a small app that copies every app in the Business Suite. You do not have to close anything while it works.

- **When:** every day at 9:00 in the morning while you are signed in, and each time one of the apps starts.
- **Where:** `Central Storage Backups` in your user folder. Each backup is one ZIP file with the date in its name.
- **What:** Workflow’s accounts, tasks, notes and history, its program, the shared site folder and the records of the other apps.
- **How it is checked:** Every backup is unpacked once and tested before it counts.

### Check your backups

Open **Start > Business Suite > Central Storage Backup**. With a ZIP installation, open **Launch.cmd** in the folder **Business-Central-storage-Backup**, next to Workflow.

You want to see **Local backup verified** and a recent date. **Back up now** makes one right away. **Open local backups** shows the files.

If it says **Failed**, the earlier backups are still good, but no new ones are being made. [Backup messages](troubleshooting.md#backup-messages) explains the common ones.

### Keep a second copy

A backup on the same disk does not help if the disk breaks or the computer is stolen. In the same window, under **Secondary copies**, choose a Dropbox, Google Drive or OneDrive folder and select **Save destinations**. Each new backup is then copied there too. A USB disk that you connect once a week also works.

> [!WARNING]
> Backup files are not encrypted. They contain the records of all your apps, including the books if you use Ledger. Keep them where only you can open them, and never share the folder.

### What a backup does not cover

- **Your settings**, such as `WORKFLOW_DATA_ROOT`. Keep a list. [This command](settings.md#make-a-setting-stick) shows them.
- **Certificates and the web server** you may use to [share Workflow](setup.md#share-it-with-the-team).
- **Old backups are never deleted for you.** Look at the folder a few times a year. Keep the recent ones and one for each month, and delete the rest.

### When the apps share a folder

Once an app has a setting for the shared site folder, the backup includes that folder and the records in it.

- **All apps have to point at the same folder.** If two disagree, the backup fails and says so. [Connect the apps](setup.md#on-windows-with-one-shortcut) sets them all at once.
- **An app you never opened is no problem.** It has no records yet, so the window only lists it under **No data in the shared folder yet**.
- **What was backed up once has to stay.** If the records of an app disappear later, the backup fails for every app and names what is missing. That is how you notice a deleted folder. Follow the [uninstall guide](uninstall.md) when you remove an app on purpose.

> [!NOTE]
> A backup app from before December 24, 2026 is stricter. It fails with a message such as **Missing sales/sales.sqlite** until every installed app has been opened once. Because updates wait for a good backup, it cannot repair itself. Open the app it names, then select **Back up now**.

## Restore a backup

You need this after a broken disk, or if something was deleted by mistake. It does not touch the original backup file.

**1. Unpack the newest backup.** Open PowerShell and paste this. The first line allows the backup’s own scripts, in this window only. With a ZIP installation, change the second line to your **Business-Central-storage-Backup** folder.

```powershell
Set-ExecutionPolicy -Scope Process RemoteSigned -Force
cd "$env:LOCALAPPDATA\Programs\Business Suite\Central-storage-backup"
. .\Ensure-Python.ps1
$python = Resolve-CentralPython
$backup = Get-ChildItem "$env:USERPROFILE\Central Storage Backups" -Filter 'Central-*.zip' |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
& $python live.py verify $backup.FullName
& $python live.py restore $backup.FullName "$env:USERPROFILE\Restored backup"
```

To use a different backup, replace `$backup.FullName` in both places with its full path in quotation marks. The folder **Restored backup** must not exist yet.

**2. Stop Workflow.** Follow [these steps](uninstall.md#stop-workflow).

**3. Swap the data.** This keeps the current data under another name, in case you want it back.

```powershell
Rename-Item "$env:USERPROFILE\.workflow" '.workflow before restore'
Copy-Item "$env:USERPROFILE\Restored backup\data\workflow" "$env:USERPROFILE\.workflow" -Recurse
```

If there is no `.workflow` folder, skip the first line. If you use `WORKFLOW_HOME`, put that folder in both lines.

**4. Start Workflow and look around.** Sign in with the password you had on the day of the backup. Open **Connections** and select **Refresh**.

**5. Tidy up.** Delete **Restored backup** when everything is right. It holds the records of all your apps in plain form.

Workflow now reads the current shared records and brings the list up to date. Notes, hand-overs and typed-in tasks from after the backup are gone.

> [!IMPORTANT]
> If the shared site folder was lost as well, restore it from the **same** backup. You find it in `Restored backup\data\site`. The other apps need their own records too, so follow the [recovery guide for the whole suite](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/recovery.md).

### Practice once

Do step 1 on a quiet day and look inside `Restored backup\data`. It takes a few minutes, changes nothing and tells you that your backups work.

## Move to another computer

1. On the old computer, write down [your settings](settings.md#make-a-setting-stick), select **Back up now** and copy the newest backup file to a USB disk.
2. Stop Workflow on the old computer and do not start it there again. Two copies would grow apart.
3. [Install](install.md) on the new computer, but do not create a manager account.
4. Follow [restore a backup](#restore-a-backup) there. In step 1, use the path of the file on the USB disk, because the newest backup on this computer is an empty one.
5. If the other apps move too, bring over the shared site folder with them. It can have a different path, but it has to be the same site.
6. Set [your settings](settings.md) again with the new paths, then start Workflow.
7. If the team uses a web address, point it at the new computer.

When everything works, [remove Workflow](uninstall.md) from the old computer.

## Updates

### With the suite installer

You have nothing to do. A task named **Business Suite Updates** looks for new versions when you sign in and every 15 minutes. A new version is offered only after its own tests have passed. For each update it:

1. checks that the download is genuine and complete,
2. makes a verified backup, and changes nothing if that fails,
3. replaces the program files, never your data,
4. puts the old files back if it is interrupted.

Workflow then restarts itself as soon as nobody is in the middle of something. Open pages reconnect, and text that is being typed stays. People may have to sign in again.

After that restart Workflow has no window. It is still running, and the shortcut opens the page as before.

**See what it did.** Open `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt`.

| Line | Meaning |
| --- | --- |
| **All enrolled apps current** | Everything is up to date |
| **Workflow: updated** | It was just updated |
| **Workflow: deferred** | This update is waiting, and the reason follows |
| **Maintenance: run the latest installer once to add this app** | A newer app is available. [Get it](#get-the-newer-apps) if you want it |
| **No changes made because backup did not complete** | Repair [the backup](#check-your-backups) first |

**Do not edit files in the program folder.** The updater sees the difference and leaves Workflow alone from then on. Use [settings](settings.md) instead.

**Pause updates.** Open **Task Scheduler**, find **Business Suite Updates** and choose **Disable**. Enable it again to catch up.

### Get the newer apps

Updates keep the apps you have up to date, but they do not add new ones. An installation from before December 24, 2026 has no Maintenance, Compliance & Safety, Continuing Education & Training or **Connect the apps**. To get them:

1. Check in `status.txt` that no update is waiting.
2. Download and run the [newest installer](install.md#windows-the-whole-suite) once. It adds what is missing and leaves your apps, records and settings as they are.

### With a ZIP installation

A ZIP installation stays as it is until you replace it. Your data is in another folder, so nothing is lost.

1. Select **Back up now** in Central Storage Backup.
2. [Stop Workflow](uninstall.md#stop-workflow).
3. Rename the old program folder, for example to `Workflow old`.
4. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip), [unblock it](install.md#windows-only-workflow) and extract it. Copy its `apps/Workflow` folder to the same place and name as before.
5. Double-click **Launch.cmd**, sign in and check **Connections**. Then delete the old folder.

To get automatic updates from then on, run the [suite installer](install.md#windows-the-whole-suite) right after step 5. It keeps your folder and adds the other apps.

## Linux

There is no automatic backup or update on Linux. Both are short.

**Back up.** Stop Workflow first, so that the copy is complete. Then store the copy on another disk.

```sh
systemctl --user stop workflow
cp -a ~/.workflow ~/workflow-backup-$(date +%F)
systemctl --user start workflow
```

**Restore.** Stop Workflow, move the current folder aside, copy the backup back to `~/.workflow` and start it.

**Update.**

```sh
cd ~/suite/apps/Workflow   # or where you cloned the suite
git pull
systemctl --user restart workflow
```

Copy the shared site folder as well if this computer holds it. Without the service, stop Workflow with **Ctrl+C** instead of the `systemctl` lines and start it again afterwards.

**Next:** [troubleshooting](troubleshooting.md).
