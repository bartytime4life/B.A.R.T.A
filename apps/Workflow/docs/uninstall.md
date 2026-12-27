# Uninstall Workflow

There is no uninstall button. Removing Workflow means moving two folders, in the right order. The order matters because the daily backup checks that every app it has protected before is still there. If Workflow simply disappears, the backup stops for **all** your apps, and so do their updates.

**Your business records are safe.** Orders, purchases, shipments and bills belong to the other apps. Only the accounts, tasks and notes made in Workflow leave with it.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/folders-dark.svg">
  <img src="art/folders-light.svg" width="100%" alt="Only Workflow uses its program folder, its data folder, its shortcut and its settings. The shared business files, the backups, the backup and update tasks, and Node.js and Python belong to every app.">
</picture></p>

## Do you need to remove it?

| You want to | Do this instead |
| --- | --- |
| Stop using it for a while | [Stop it](#stop-workflow) and delete its shortcut. Backups and updates carry on, and nothing is lost |
| Start again with an empty list | Stop it, rename the folder `.workflow` in your user folder, start it and create a new manager |
| Move it to another computer | Follow [move to another computer](backup-and-updates.md#move-to-another-computer) |
| Remove every app | Start with [the whole suite](#if-you-are-removing-every-app), because the order is different |
| Fix a problem | Look in [troubleshooting](troubleshooting.md) first. Reinstalling rarely helps, because your data stays the same |

People who use Workflow from another computer have nothing to uninstall. They only delete their bookmark.

## Stop Workflow

If its black window is open, close it.

After an automatic update Workflow runs without a window. Restart the computer, or paste this into PowerShell. It asks before it stops anything, and the name it shows should be **node**.

```powershell
$running = Get-NetTCPConnection -LocalPort 4370 -State Listen -ErrorAction SilentlyContinue
if ($running) { Stop-Process -Id ($running.OwningProcess | Select-Object -Unique) -Confirm }
else { 'Workflow is not running.' }
```

If you changed `WORKFLOW_PORT`, use your own number instead of 4370.

## Remove it on Windows

### 1. Finish up

Look at **All work**. Select **Export CSV** if you want to keep the open list as a spreadsheet. Tell the team, because their notes go too.

### 2. Make one last backup

Open **Start > Business Suite > Central Storage Backup** and select **Back up now**. Wait for **Local backup verified** with today’s date. This copy lets you bring everything back.

### 3. Stop it

Use [the steps above](#stop-workflow).

### 4. Move Workflow aside

Paste this into PowerShell. It moves everything into one folder in your user folder, so you can still change your mind.

```powershell
$aside = "$env:USERPROFILE\Workflow removed $(Get-Date -Format yyyy-MM-dd)"
New-Item -ItemType Directory $aside | Out-Null
Move-Item "$env:LOCALAPPDATA\Programs\Business Suite\Workflow" "$aside\Program"
Move-Item "$env:USERPROFILE\.workflow" "$aside\Data"
Move-Item "$env:USERPROFILE\Central Storage Backups\status.json" "$aside\status.json"
Remove-Item "$([Environment]::GetFolderPath('Programs'))\Business Suite\Workflow.lnk"
```

- If you installed from the ZIP, put your own folder in the third line, such as `C:\Apps\Workflow`. The last line then reports that there is no shortcut, which is fine.
- If you set `WORKFLOW_HOME`, put that folder in the fourth line.
- “Being used by another process” means Workflow is still running. Stop it and paste the failed line again.

Moving `status.json` is the step people miss. It is the backup’s memory of what it protected last time. The next backup writes a new one without Workflow.

### 5. Remove the settings

This removes Workflow’s own settings, the links other apps have to it, and the account they use to [send tasks](setup.md#let-other-apps-send-tasks). It lists each one. If it prints nothing, there were none.

```powershell
$others = 'SALES_WORKFLOW_URL', 'PURCHASING_WORKFLOW_URL', 'TRAINING_WORKFLOW_URL',
  'WF_URL', 'WF_SITE', 'WF_LOGIN', 'WF_PASSWORD', 'WF_DUTY'
[Environment]::GetEnvironmentVariables('User').Keys |
  Where-Object { $_ -like 'WORKFLOW_*' -or $_ -in $others } |
  ForEach-Object { "Removing $_"; [Environment]::SetEnvironmentVariable($_, [NullString]::Value, 'User') }
```

You can also delete them by hand. Search the Start menu for **Edit environment variables for your account**.

If Maintenance, Compliance & Safety or Training sent tasks to Workflow, close these apps and start them again. Until then Training keeps trying, and warns people that its tasks may be out of sync.

If the team used a web address, also remove Workflow’s block from the Caddyfile, its name from your internal DNS and its firewall rule.

### 6. Check the backup

Select **Back up now** once more. You should see **Local backup verified**, and **Projects** should list the other apps without Workflow. If it says **Failed**, look at [the messages below](#if-the-backup-complains).

### 7. Delete the folder when you are sure

Keep **Workflow removed** for a few weeks. Then delete it like any other folder.

## Remove it on Linux

```sh
systemctl --user disable --now workflow
rm ~/.config/systemd/user/workflow.service
systemctl --user daemon-reload
mv ~/.workflow ~/workflow-removed-$(date +%F)
```

Skip the first three lines if you never set up the service, and stop Workflow with **Ctrl+C** instead. Then delete the folder you cloned.

## What stays behind

| What | Why it stays | Remove it? |
| --- | --- | --- |
| Backup files in `Central Storage Backups` | Each one holds every app, including Workflow as it was that day | Only if you no longer need any app’s records from that day |
| Files in `Central Storage Backups\Drafts`, if there are any | Text that was typed but not saved, for all apps. Each file names its app | They do no harm. Delete the ones that say `Workflow` if you like |
| Node.js and Python | The other apps run on them | No, while any other app is installed |
| The **Central Storage Backup** and **Business Suite Updates** tasks | They protect and update the other apps | No, while any other app is installed |
| A line in the update status that says **Workflow: deferred** | The updater remembers that it was installed | No. The other apps keep updating |
| A **Workflow** link in Sales, Purchasing or Training on the same computer | These apps link to the usual local address | It stops working and does no harm |
| Ollama and the setting `SUITE_QWEN_MODEL`, if you use [Ask Qwen](user-guide.md#ask-qwen) | Every app in the suite can use them | No, while another app uses them |

### If Workflow was the only app

The backup then has nothing left to protect and says **No installed business apps found**. Turn it off. PowerShell asks you to confirm.

```powershell
Unregister-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\'
```

After that you can delete the folder **Business-Central-storage-Backup** next to where Workflow was, and `CentralStorage` and `Business Central Storage Backup` in `%LOCALAPPDATA%`. Keep `Central Storage Backups` in your user folder for as long as you may need an old record.

### If you are removing every app

Save the data of each app first, because some keep it [inside their program folder](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/suite.md#where-each-app-keeps-its-records). The backup guide has [the steps for the whole suite](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-the-whole-suite), in the right order. Workflow’s own data is the folder `.workflow` in your user folder.

## If the backup complains

Open **Central Storage Backup** to see the message.

| Message | What to do |
| --- | --- |
| **Previously protected projects missing: ['Workflow']** | `status.json` is still in place. Move it as in [step 4](#4-move-workflow-aside), then select **Back up now** |
| **Previously protected databases missing** | The same fix. This appears when only the data folder was removed |
| **Missing projects/Workflow at …** | Workflow was registered in a folder of its own. Open `apps.json` in `Central Storage Backups` with Notepad, remove the entry for `Workflow` and save it |
| **Missing workflow at …** or **Missing inputs/sales.csv at …** | A setting still points at the old data. Repeat [step 5](#5-remove-the-settings), then sign out of Windows and in again |

Until this is fixed no app is backed up or updated, so do not leave it for later. Your earlier backup files are not affected.

## Put it back

1. If you still have **Workflow removed**, move **Data** back to `.workflow` in your user folder first. Your accounts, tasks and history return with it.
2. Run [the suite installer](install.md#windows-the-whole-suite) again. It puts back what is missing and leaves the other apps alone. With a ZIP installation, move **Program** back to where it was.
3. Give Workflow its shared folder again, if it had one. Without it, Workflow does not start with the old data. Open **Start > Business Suite > Connect the apps** and press **Enter** at each question, or [set `WORKFLOW_DATA_ROOT` yourself](setup.md#by-hand).
4. If other apps sent tasks to Workflow, [set that up again](setup.md#let-other-apps-send-tasks) with the same address, username and password as before.
5. Start Workflow and select **Back up now**.

If the folder is gone, [restore the data from your last backup](backup-and-updates.md#restore-a-backup).

**Next:** [backups and updates](backup-and-updates.md).
