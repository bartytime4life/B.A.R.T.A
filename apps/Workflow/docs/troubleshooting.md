# Troubleshooting

Find what you see, then follow the steps. Nothing here can harm your records.

| Where is the problem? | Go to |
| --- | --- |
| The setup of the whole suite stops | [The setup stops](#the-setup-stops) |
| Workflow does not start, or its black window shows an error | [It does not start](#it-does-not-start) |
| The browser shows an error or nothing at all | [The page does not open](#the-page-does-not-open) |
| You cannot sign in | [Signing in](#signing-in) |
| A task is missing, wrong or will not close | [Tasks](#tasks) |
| **Connections** shows **Check files** or **No files** | [Shared files](#shared-files) |
| **Connect the apps** stops with a message | [Connect the apps](#connect-the-apps) |
| Maintenance, Compliance & Safety or Training cannot send a task | [Tasks from other apps](#tasks-from-other-apps) |
| **Ask Qwen** gives no answer | [Ask Qwen](#ask-qwen) |
| The backup says **Failed** | [Backup messages](#backup-messages) |

## The setup stops

This is about **BusinessSuiteSetup.ps1**, the [setup of the whole suite](install.md#windows-the-whole-suite). It never replaces a folder that may hold your records.

| You see | What to do |
| --- | --- |
| The file opens in Notepad | That is what a double-click does. Right-click the file and choose **Run with PowerShell**. On Windows 11 it may be under **Show more options** |
| **Setup incomplete.** … | The reason is in the lines above it. Correct it and run the setup again. What is already installed stays |
| **The download is damaged.** … | Run the setup again |
| **Backup setup is disabled in this environment.** … | `CENTRAL_BACKUP_ON_START` is set to `0`, and the suite needs the backup. [Remove that setting](settings.md#make-a-setting-stick), then run the setup again |
| **Incomplete installation at** … | Files are missing in the folder it names. Put them back from a [backup](backup-and-updates.md#restore-a-backup), or move the folder aside if it holds no records |
| **Registered folder missing at** … | An app was there before and is gone. Put its folder back. If you removed Workflow on purpose, look for **Missing projects/Workflow** in the [uninstall guide](uninstall.md#if-the-backup-complains) |

The [guide of the backup app](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/troubleshooting.md#the-installer) explains the other messages.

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

**If you are a manager with a recovery code,** select **Forgot your password?** on the sign-in page, then enter your username, the code and a new password. A code works once, so [make a new one](user-guide.md#for-managers) afterwards.

**If there is another manager,** they open **Team**, select **Disable** next to your old name and **Add member** with a new username. Your old notes keep your old name. Your open tasks go back to the team, so take them again.

**If you are the only manager and have no code,** you need to begin with a new list:

1. [Stop Workflow](uninstall.md#stop-workflow).
2. Rename the folder `.workflow` in your user folder to `.workflow old`. Do not delete it.
3. Start Workflow and create a new manager account.

Every task that comes from the other apps returns by itself. Notes, hand-overs, typed-in tasks and the other accounts do not. Afterwards, make a recovery code or add a second person with **Manager** access, so that this cannot happen again.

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
| **Repair the list of waiting orders** | Workflow cannot read `sales/waiting.json` in the shared folder. Check that Sales uses the same folder, then open Sales, which writes the list again |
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

## Connect the apps

The shortcut checks everything before it changes anything. When you see one of these messages, nothing has changed yet.

| The message says | What to do |
| --- | --- |
| **These apps already have records.** … | An app was used before. Close the apps, select **Back up now**, move each file to the place the message shows and open the shortcut again |
| **The apps already use different folders:** … | Decide which folder is the right one. Correct the other [settings](settings.md#make-a-setting-stick), whose names end with `_DATA_ROOT`, and try again |
| **The apps already use** … | The apps are connected already. Press **Enter** to keep the folder it suggests |
| **Choose a folder that Dropbox, OneDrive and Google Drive don't sync.** | Use a normal folder, such as `C:\SiteData` |
| **Use a folder on this PC's own disk.** | A network drive does not work. Use the disk of the computer that runs the apps |

## Tasks from other apps

Maintenance, Compliance & Safety, and Training [sign in to Workflow](setup.md#let-other-apps-send-tasks) to send a task. When that fails, nothing is lost. The task waits in the other app until it is sent.

| You see | In | What to do |
| --- | --- | --- |
| **Workflow offline**, **Workflow is not configured.** or **Manual handoffs.** … | Maintenance, Training | One of the four `WF_` variables is missing, or the app was not restarted after you set them |
| **Request failed. Check configuration and connectivity.** or **fetch failed** | Maintenance, Training | The app cannot reach Workflow. Check that Workflow is running and that `WF_URL` is right. With a web address, the app also has to [trust its certificate](setup.md#let-other-apps-send-tasks) |
| **Workflow rejected login.** … or **Workflow login returned** … | Maintenance, Training | The username or password is wrong, the account is disabled, or `WF_URL` is not exactly the address Workflow uses. Once you set a web address, the local one stops working |
| **Check the Workflow site identifier.** or **Workflow site, account or duty mismatch** | Maintenance, Training | `WF_SITE` has to match the value after `"site"` in `site.json`, and Workflow has to be [connected to that folder](setup.md#connect-the-other-apps). The account must not be **Read only** |
| **Task unconfirmed. Check Workflow settings and site before retrying.** | Compliance & Safety | One of the reasons above. This app shows the same message for all of them |
| **Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.** | Training, when it starts | Set all four, or remove all four |
| **Restore the original Workflow site, origin and account for this database.** | Training, when it starts | Training stays with the address, site and username it used first. Put the earlier values back |
| **Restore this database’s Workflow site and login.** | Maintenance, when it starts | The same, but only for the site and the username |
| **Automatic Workflow test failed** | Training, on its first page | Sign in there as a manager and select **Review test result**. It says what went wrong and tries again by itself |

Not sure whether a task arrived? Search for its number under **All work**. Sending the same record again is safe as long as nobody has changed it in between. Workflow recognizes it and does not add it twice.

## Ask Qwen

| The window says | What to do |
| --- | --- |
| **No local answer. Check Ollama and … on the app server, then retry.** | Ollama is not running on the computer that runs Workflow, the model it names is not there, or the answer took longer than three minutes. Run `ollama list` there, then compare with [the setup](setup.md#set-up-ask-qwen) |
| **Local Qwen is disabled or the model is unsupported.** | [`SUITE_QWEN_MODEL`](settings.md#the-local-assistant) is `off` or names another model |
| **Only a locally installed Qwen model is allowed.** | The model with this name runs in a cloud. Download the local one |
| **Qwen is answering another question. Try again shortly.** | It takes one question at a time. Wait a moment |
| **Sign in to use Qwen.** | Sign in to Workflow first |
| **Could not reach the app server. Try again.** | Workflow has stopped or is just restarting |

You cannot select the button while a task is open. Copy the text you need and close the task first.

## Backup messages

Open **Central Storage Backup** on Windows. It shows the result of the last backup. These are the common messages. [Its own guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/troubleshooting.md) has them all.

| The message says | What to do |
| --- | --- |
| **Previously protected projects missing** or **Previously protected databases missing** | An app or its data was moved or deleted. Put it back. If you removed Workflow on purpose, follow [these steps](uninstall.md#if-the-backup-complains) |
| **Configured site roots disagree** | Two apps point at different shared folders. Give all of them the same one |
| **Configured site.json is missing** | The shared folder was moved, or a setting has a wrong path |
| **No data in the shared folder yet:** … | This is not an error. Nobody has opened these apps yet, so they have no records to copy |
| **Missing sales/sales.sqlite**, **Missing outbox** and similar | The backup app is from before December 24, 2026, and waits until every installed app has been opened once. Open the app it names, then select **Back up now**. [More about this](backup-and-updates.md#when-the-apps-share-a-folder) |
| **More than one Sales folder:** … | Sales has an old and a new data folder. Set `SALES_HOME` to the one it uses, as the message says |
| **Multiple folders for Workflow** | There are two copies of the program next to each other. Move the old one away |
| **Workflow did not answer** | Restart Workflow and select **Back up now** |
| **Files changed during capture, retrying is required** | An app was busy. Select **Back up now** again |
| **Central backup lock unavailable.** … | Another backup is still running. Wait a few minutes |
| **Finish the interrupted suite update first** | An update was cut off, for example because the computer was switched off. It repairs itself at the next check, within 15 minutes. Then try again |

## Still stuck?

[Open an issue](https://github.com/bartytime4life/B.A.R.T.A/issues) and include:

- what you did, what you expected and what you saw,
- the exact message, copied as text,
- Windows or Linux, and how you installed Workflow.

Issues are public. Never attach `workflow.sqlite`, a backup or files from the shared folder, and cover names and prices in screenshots.

**Next:** [questions and answers](faq.md).
