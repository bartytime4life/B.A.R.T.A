# Troubleshooting

## It doesn't start or open

| What you see | What to do |
| --- | --- |
| The browser can't reach the page | Is the black window still open? The address is `http://127.0.0.1:4410/`. The sample uses `4411` |
| **EADDRINUSE** | It is already running, or another program uses the port. Open the address first. After an update it may be [running without a window](uninstall.md#stop-the-app) |
| **Check SAFETY_HOME against the registered Central Storage Backup folder.** | `SAFETY_HOME` differs from the folder the backup knows. Put the old value back, or [move the folder properly](settings.md#move-the-data-folder) |
| **Use an absolute SAFETY_HOME.** | Give the full path, such as `D:\Safety` |
| **Use the local address.** | Open `127.0.0.1`, not `localhost` or the computer's name |
| The register is empty | Another account or another `SAFETY_HOME` started the app. The black window shows the folder in use |
| `'node' is not recognized` from **Demo.cmd** | Install [Node.js 24](https://nodejs.org/), or run `.\Ensure-Node.ps1 server.mjs --demo` in PowerShell, which fetches a private copy |

## While you work

| Message | Why, and what to do |
| --- | --- |
| **Create the owner account**, but you already have records | The app now has sign-in. Your records are still there. The owner account opens them |
| **Check the username and password.** | They are for this app, not for Windows or Workflow. [Forgotten?](security.md#forgotten-passwords) |
| **Check the username and recovery code.** | The code works once, and only the newest one works. [What else can help](security.md#forgotten-passwords) |
| **Wait a minute before trying again.** | Too many wrong passwords or codes |
| **Signed in. Save again.** | Your session had ended. What you typed is still in the form |
| There is no **Injury log** | [An owner decides who sees it](security.md#accounts) |
| **Register changed. Reload and review before retrying.** | Another tab saved first. Copy your text, reload the page and enter it again |
| **Another save is pending. Try again shortly.** | A task is still being sent. Wait a few seconds |
| **Close CS-… first.** | The record has an open corrective action |
| **Answer every checklist item and save the checklist first.** | The inspection has [items without an answer](user-guide.md#checklists), or answers you didn't save |
| **Settle the OSHA report first.** | [Record the report, or why none is needed](injuries.md#when-osha-has-to-be-told) |
| **Select an active record.** | The record is closed. Make a new one that refers to it |
| **Choose the employee…** | A case on the log needs a name. Add the person under **Training** first |
| **With days away, the most serious outcome is…** | The outcome and the number of days don't agree |
| **Record date cannot be in the future.** | Use today or earlier. The due date can be later |
| The record isn't in the list | Choose **Reset**. The numbers at the top also filter the list |
| The day is wrong | Check this computer's clock and refresh the page |
| A training box says **Missing**, but the course isn't needed | Open the course and list the departments that need it |

## Workflow

| What you see | What to do |
| --- | --- |
| No **Send review to Workflow** button | Set [all four settings](suite.md#connect-workflow) and restart. The button is also gone once a record was sent or closed |
| **Task unconfirmed. Check Workflow settings and site before retrying.** | Check that Workflow is running, the login works, and `WF_SITE` matches. Then send the same record again. It won't make a second task |

## Training from the Training app

| What you see | What to do |
| --- | --- |
| **Set SAFETY_TRAINING_URL…** | Set [all three settings](suite.md#show-training-from-the-training-app) and restart |
| **Training refused the sign-in.** | Check the user name and password, and that the account is active in Training |
| **Training didn't answer as expected.** | Start Training, then open the **Training** page here again after half a minute |

## Backups

Open Central Storage Backup to see its message.

| Message | What to do |
| --- | --- |
| **Missing Safety database at …** | The data folder moved or is gone. Put it back, or [move it properly](settings.md#move-the-data-folder) |
| **SAFETY_HOME differs from registered Safety folder** | The same |
| **Previously protected projects missing: ['Compliance & Safety']** | The program folder is gone. Put it back, or [finish the removal](uninstall.md#move-the-folders-away-as-well) |
| **Update Central Storage Backup … for Compliance & Safety support** | Update Central first, then run **Install.cmd** again |

Until this is fixed, **no** app on that computer is backed up or updated.

## Still stuck?

[Open an issue](https://github.com/bartytime4life/compliance-safety/issues) with the message, your system and what you did. Issues are public, so leave out names, injuries and site details.
