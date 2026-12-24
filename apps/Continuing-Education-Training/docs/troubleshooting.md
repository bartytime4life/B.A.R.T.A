# Troubleshooting

## It doesn't start or open

| What you see | What to do |
| --- | --- |
| The browser can't reach the page | Is the black window still open? The address is `http://127.0.0.1:4400/`. The sample uses `4401` |
| **EADDRINUSE** | It is already running, or another program uses the port. Open the address first. After an update it may be [running without a window](uninstall.md#stop-training) |
| **Use the local address.** | Open `127.0.0.1`, not `localhost`. With `TRAINING_ORIGIN` set, open exactly that address |
| **Create the first manager locally, then set TRAINING_ORIGIN…** | Remove `TRAINING_ORIGIN`, start, [create the manager](install.md#create-the-first-manager), then set it again. It must start with `https://` and have no slash at the end |
| **Use an absolute TRAINING_HOME.** | Give the full path, such as `D:\Training` |
| **Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.** | One of the four is missing. Set all of them or none |
| **Restore the original Workflow site, origin and account…** | `WF_SITE`, `WF_URL` or `WF_LOGIN` differs from the first time. Put the old values back. The password may change |
| It asks for a **first manager** again | Another account or another `TRAINING_HOME` started the app. The black window shows the folder in use |
| `'node' is not recognized` from **Demo.cmd** | Install [Node.js 24](https://nodejs.org/), or run `.\Ensure-Node.ps1 server.mjs --demo` in PowerShell, which fetches a private copy |

## While you work

| Message | Why, and what to do |
| --- | --- |
| **Records changed. Refresh before saving.** | Someone saved first. Copy your text, reload the page and enter it again |
| **Sign in again.** | Eight hours passed, the app restarted or your password changed |
| **Wait a minute before signing in again.** | Too many tries |
| **Check the username and password.** | They are the Training account, not the Windows or Workflow one. [Forgotten?](security.md#passwords) |
| **Manager access required.** | [Ask a manager](security.md#roles) |
| **Use today or an earlier date, in chronological order.** | There is already a later result for that course. Void it first, then enter both in order |
| **A pass already exists for this date.** | It was recorded before. Look under **History** |
| **This assignment has ended.** | A manager can set a new due date to reopen it |
| **Restore the archived learner or course first.** | Find it with the **Archived** filter |
| **That course or assignment already exists.** | Titles must be different, archived courses included. One person has each course once |
| **Start with a heading row that has Name and Role.** | The first line of the CSV needs those headings |
| **Person 12: Check role…** | That row of the import is wrong. Nothing was imported, so fix it and import again |
| A required course wasn't assigned | The role is worded differently on the person, or the assignment was ended before |
| **Open lesson** is gone from a course | The title was changed. Change it back to the one in the Library |
| Hours are missing | They count in the year of the assessment. Look at **Earlier years** on the transcript |

## Workflow

Look under **Account** for the last connection and message. The [test guide](suite.md#run-the-integration-test) checks the whole chain.

| Message | What to do |
| --- | --- |
| **Workflow login returned 401** | Check `WF_LOGIN` and `WF_PASSWORD` |
| **Workflow site, account or duty mismatch** | Check `WF_SITE` and `WF_DUTY`. Workflow may be showing its sample |
| **Workflow tasks returned 403** or **409** | Someone else owns the task. Ask them to close or release it |
| **Update Workflow to a version that supports the integration test.** | Let the Workflow update finish, then try again |
| **Automatic Workflow test failed** on Overview | Check that Workflow is running. It tries again every five minutes and clears by itself |

## Backups

Open Central Storage Backup to see its message.

| Message | What to do |
| --- | --- |
| **TRAINING_HOME differs from the registered location** | Put the old value back, or [move the folder properly](settings.md#move-the-data-folder) |
| **Review training-home.json before moving Training** | The same |
| **Previously protected … missing** with Training in the list | The program or data folder is gone. Put it back, or [finish the removal](uninstall.md#move-the-folders-away-as-well) |
| **Update Central Storage Backup … for Training support** | Update Central first, then run **Install.cmd** again |

Until this is fixed, **no** app on that computer is backed up or updated.

## Still stuck?

[Open an issue](https://github.com/bartytime4life/Continuing-Education-Training/issues) with the message, your system and what you did. Issues are public, so leave out names, passwords and training records.
