# Troubleshooting

Find what you see, then follow the steps. Nothing here can harm your records.

| Where is the problem? | Go to |
| --- | --- |
| Workflow does not start, or its black window shows an error | [It does not start](#it-does-not-start) |
| The browser shows an error or nothing at all | [The page does not open](#the-page-does-not-open) |
| You cannot sign in | [Signing in](#signing-in) |
| A task is missing, wrong or will not close | [Tasks](#tasks) |
| **Connections** shows **Check files** or **No files** | [Shared files](#shared-files) |
| The backup says **Failed** | [Backup messages](#backup-messages) |

## It does not start

On Windows the black window stays open and shows the reason. Look for the line that starts with **Error:** and ignore the lines around it. On Linux with the service, run `journalctl --user -u workflow -n 30`.

| The error says | What to do |
| --- | --- |
| **database is locked** | Workflow is already running, perhaps without a window. Open the [local page](http://127.0.0.1:4370/), or [stop it](uninstall.md#stop-workflow) first |
| **Port 4370 is already in use.** … | Another program uses the same port. Close it, or give Workflow a different one with [`WORKFLOW_PORT`](settings.md#share-it-with-the-team). The sample always needs port 4371 |
| **Start locally without WORKFLOW_ORIGIN and create the first manager first.** | Remove `WORKFLOW_ORIGIN`, start Workflow, create your account, stop it and add the setting again |
| **Use an HTTPS origin without a path or trailing slash.** | Write the address like `https://work.example.internal`, with nothing after the name |
| **Direct HTTPS requires a private IPv4 address, …** | One of the four settings for [sharing without Caddy](setup.md#without-caddy-for-workflow-alone) is missing, or the address is not a private one |
| **Use the listening port in WORKFLOW_ORIGIN.** | Without Caddy, the address needs the port too, such as `https://work.example.internal:4370` |
| **Use a port between 1 and 65535.** | Correct `WORKFLOW_PORT` |
| **site.json — Missing file, link or non-regular file.** | The folder in `WORKFLOW_DATA_ROOT` has no `site.json`. Check the path |
| **site.json — The data root must be an existing directory, not a link.** | The folder does not exist, or the setting points to a shortcut. Check the path |
| **site.json — Choose a local data root outside synced folders.** | The shared folder is inside OneDrive, Dropbox or Google Drive. Move it to a normal folder and change the setting in **every** app |
| **site.json — Expected a 0.2.x site definition.** | The file is empty or was made for a different version. Compare it with [the example](alignment/site.example.json) |
| **Restore the original WORKFLOW_DATA_ROOT for this Workflow database.** | This Workflow belongs to a different site. Point it back at the first one, or use a [second `WORKFLOW_HOME`](settings.md#where-the-data-is-kept) for the new site |
| **WORKFLOW_DATA_ROOT cannot be blank.** | Enter a path or [remove the setting](settings.md#make-a-setting-stick) |
| **WORKFLOW_HOME must be an absolute local directory.** | Use a full path such as `C:\WorkflowData` |
| **Keep WORKFLOW_HOME outside the application and site folders.** | Choose a folder that is not inside the program folder or the shared folder |
| **Use an absolute WORKFLOW_SALES_CSV path with WORKFLOW_DATA_ROOT.** | Use the full path of the file, and connect the shared folder first |
| **Incompatible database.** or **file is not a database** | The file `workflow.sqlite` was made by another program or is damaged. Do not delete it. [Restore a backup](backup-and-updates.md#restore-a-backup), or use a new `WORKFLOW_HOME` |

### Node.js or Python is missing

Run **Install.cmd** while the computer is online. It downloads what is missing into your own account and checks it. If a company network blocks the download, install [Node.js 24](https://nodejs.org/en/download) yourself and start **Launch.cmd** again.

### Windows blocks the file

| You see | What to do |
| --- | --- |
| **Windows protected your PC** | Choose **More info**, then **Run anyway**. You can [check the download](install.md#check-the-download) first |
| **… cannot be loaded** and **is not digitally signed** | Windows still treats the files as a download. Delete the extracted folder, right-click the ZIP, choose **Properties**, tick **Unblock**, choose **OK** and extract it again |
| **… running scripts is disabled on this system** | You pasted commands from a guide into a new window. Start with its first line, which allows scripts in that window |

## The page does not open

| You see | What to do |
| --- | --- |
| **This site can’t be reached** or a blank page | Workflow is not running, or the computer it runs on is off. Start it there |
| **Open the configured Workflow address.** | The address is close, but not exact. On the computer that runs Workflow use `http://127.0.0.1:4370/`, not `localhost`. Once a [web address](setup.md#share-it-with-the-team) is set, use only that one |
| A warning about the certificate | The computer does not trust your certificate yet. [Set that up](setup.md#share-it-with-the-team) on each computer. Do not teach people to click past the warning |
| It works on the host, but not on other computers | Workflow stays private until you [share it](setup.md#share-it-with-the-team). Then check the name in your DNS and the firewall |
| **Check the shared site folder and site.json.** | The shared folder was moved, renamed or disconnected while Workflow was running. Put it back and refresh |
| **The shared site changed. Restore the original site.** | The folder now holds a different business. Point `WORKFLOW_DATA_ROOT` at the original one |

## Signing in

| You see | What to do |
| --- | --- |
| **Check the username and password.** | Capital letters do not matter in the username, but they do in the password. The account may also be disabled. Ask a manager |
| **Wait a minute before signing in again.** | There were eight tries within a minute. Wait, then type slowly |
| **Sign in again.** | You stay signed in for eight hours, or until Workflow restarts. Sign in, and an open form comes back |
| No **New task** button | Your account is **Read only**. A manager can create a member account for you |
| **My work** is empty, but **All work** is not | You have no duty yet, or not the right one. A manager sets duties under **Team** |

### I forgot my password

Nobody can look up a password, and there is no reset link. That also means nobody can use one to get in.

**If there is another manager,** they open **Team**, select **Disable** next to your old name and **Add member** with a new username. Your old notes keep your old name. Your open tasks go back to the team, so take them again.

**If you are the only manager,** you need to begin with a new list:

1. [Stop Workflow](uninstall.md#stop-workflow).
2. Rename the folder `.workflow` in your user folder to `.workflow old`. Do not delete it.
3. Start Workflow and create a new manager account.

Every task that comes from the other apps returns by itself. Notes, hand-overs, typed-in tasks and the other accounts do not. Afterwards, add a second person with **Manager** access, so that this cannot happen again.

## Tasks

| You see | Why, and what to do |
| --- | --- |
| A task will not go away although the work is done | Its own app has not shared the change yet. Open the record there and check its status, then select **Refresh**. Customer invoice and credit tasks always need **Mark done** |
| A task came back after somebody closed it | A quantity, date or amount behind it changed. The activity shows what |
| **This task or its shared records changed. Refresh and check it.** | Somebody else changed it first, or new records arrived. Workflow already shows the new version. Read it and try again |
| **Cannot close this task until the shared records can be verified.** | The files behind it are missing or damaged. See [shared files](#shared-files). You can still add a note |
| **Somebody already has this task.** | A manager can hand it over |
| **Take this task before you close it.** | Select **Take this task** first |
| There are far too many tasks after connecting | That is common on the first day, because old loose ends appear too. Close the ones that no longer matter with **Close anyway** and a short reason. They stay closed unless their records change |
| **Replace the Sales export** | The file in `WORKFLOW_SALES_CSV` is missing, is not an original export or belongs to another site. [Export it again](setup.md#add-a-sales-export) |
| Something you expected is not there | Look in [what creates a task](tasks.md). Workflow lists only what the apps share |

## Shared files

Open **Connections**. A card with **Check files** shows the exact reason. All tasks of that app stay on the list, but may be out of date. The other apps are not affected.

| The card says | What happened | What to do |
| --- | --- | --- |
| **No files** | The app has not published anything | Turn on sharing in that app, and check that it uses the [same folder](suite.md#the-shared-folder) |
| **Unlisted JSONL batch. Refresh after publication.** | A file has arrived, but the list of files has not been updated yet | Wait a moment and select **Refresh**. If it stays, somebody copied a file in by hand. Move it out |
| **Manifest changed during read. Refresh after publication.** | The app was publishing at that moment | Select **Refresh** |
| **SHA-256 mismatch.** or **Byte count mismatch.** | The named file was changed after it was published | [Repair the file](#repair-a-damaged-file) |
| **listed batch is missing** | The named file was moved or deleted | [Repair the file](#repair-a-damaged-file) |
| **missing or repeated batch number** | Files are missing in between, often after restoring only a part of a backup | Restore the whole `outbox` folder from one backup |
| **Missing manifest.json for existing batches.** | The list of files was deleted | Restart that app. For Ledger, put the file back from a backup |
| **Invalid manifest, site, module or version.** | The files belong to another business or a newer version | Check that all apps use the same folder and are up to date |

### Repair a damaged file

1. Note the file name on the card, such as `purchasing.item.000001.jsonl`.
2. In the shared folder, open `outbox` and the folder of that app. If the file is there, move it to your desktop. Do not edit or delete it.
3. Restart the app that owns it. Demand Desk, Purchasing and Shipping write the missing file again from their own records. In Demand Desk you can also choose **Publish now** under **Settings**.
4. For Ledger, copy the original file back from a [backup](backup-and-updates.md#restore-a-backup). You find it under `data\site\outbox\ledger`.
5. Select **Refresh** on **Connections**.

> [!CAUTION]
> Never correct a number inside a shared file. Every app would refuse the whole file. Correct the record in the app it belongs to, and the app shares the change.

## Backup messages

Open **Central Storage Backup** on Windows. It shows the result of the last backup.

| The message says | What to do |
| --- | --- |
| **Previously protected projects missing** or **Previously protected databases missing** | An app or its data was moved or deleted. Put it back. If you removed Workflow on purpose, follow [these steps](uninstall.md#if-the-backup-complains) |
| **Configured site roots disagree** | Two apps point at different shared folders. Give all of them the same one |
| **Configured site.json is missing** | The shared folder was moved, or a setting has a wrong path |
| **Missing outbox**, **Missing site/…** or **Missing sales/…** | An older backup app stops until every installed app has data in the shared folder. Open the one it names, then back up again. See [when the apps share a folder](backup-and-updates.md#when-the-apps-share-a-folder) |
| **Multiple folders for Workflow** | There are two copies of the program next to each other. Move the old one away |
| **Workflow did not answer** | Restart Workflow and select **Back up now** |
| **Files changed during capture, retrying is required** | An app was busy. Select **Back up now** again |

## Still stuck?

[Open an issue](https://github.com/bartytime4life/Workflow/issues) and include:

- what you did, what you expected and what you saw,
- the exact message, copied as text,
- Windows or Linux, and how you installed Workflow.

Issues are public. Never attach `workflow.sqlite`, a backup or files from the shared folder, and cover names and prices in screenshots.

**Next:** [questions and answers](faq.md).
