# Troubleshooting

## It doesn't start or open

| What you see | What to do |
| --- | --- |
| **Set CMMS_USERS with passwords of 14+ characters, or remove it** | A name or password in the setting doesn't fit [the rules](install.md#the-first-sign-in) |
| **Set CMMS_USERS … for the first owner** | Nobody has an account, and other computers can reach this copy. Start it once with [the setting](settings.md), or create the owner account before you set `CMMS_ORIGIN` |
| The browser can't reach the page | Is the black window still open? The address is `http://127.0.0.1:4388/`. The sample uses `4389` |
| **EADDRINUSE** | It is already running, or another program uses the port. Open the address first. After an update it may be [running without a window](uninstall.md#stop-maintenance) |
| **Use a private HTTPS origin** | `CMMS_ORIGIN` must start with `https://` and have no slash or path at the end |
| **Restore this database's Workflow site and login** | `WF_SITE` or `WF_LOGIN` differs from the pair this database was first used with. Put the old values back |
| `'node' is not recognized` from **Demo.cmd** | Install [Node.js 24](https://nodejs.org/), or run `.\Ensure-Node.ps1 server.mjs --demo` in PowerShell, which fetches a private copy |

## While you work

| Message | Why, and what to do |
| --- | --- |
| **Records changed. Refresh before trying again.** | Someone saved first. Copy your text, reload the page and enter it again |
| **Sign-in failed.** | Names count capital letters. An owner can set a new password under **People**. [If the only owner forgot theirs](install.md#a-forgotten-password) |
| **Wait one minute.** | Too many sign-in attempts |
| **Use the configured address.** | Open the exact address in `CMMS_ORIGIN`, or `127.0.0.1` rather than `localhost` |
| **Add repair notes to complete the order.** | Write a note first |
| **Check stock and open work order.** | There isn't enough stock, or the order is finished |
| **Receipt already recorded for this part.** | This delivery was counted before. If it is a different one, use its own reference |
| **Use a later reading date through today.** | Readings go in date order, one a day, and not in the future |
| **Check the submitted values.** | A field is out of range. Readings are whole numbers, map positions 3 to 97 |
| A service order hasn't appeared | It opens seven days ahead, when someone opens or refreshes the app |
| The day is wrong | Set [`CMMS_ZONE`](settings.md) |

## Workflow

| Message | What to do |
| --- | --- |
| **Workflow is not configured.** | Set [all four settings](suite.md#connect-workflow) and restart |
| **Workflow rejected login.** | Check the name and password of the Workflow account |
| **Check the Workflow site identifier.** | `WF_SITE` doesn't match the connected site, or Workflow is showing its sample |
| **Workflow rejected tasks.** | The account may only view. It must be able to create tasks |
| **Unconfirmed task. Retry the same handoff.** | Send the same draft again. It won't make a second task |

## Training

These appear on an order under **Qualifications**. Work orders keep working.

| Message | What to do |
| --- | --- |
| **Not checked. Training isn't connected.** | Set [all three settings](suite.md#check-training) and restart |
| **Training refused the sign-in.** | Check the name and password of the Training account, and that it is active |
| **Training didn't answer as expected.** | Start Training, and check the address in `CMMS_TRAINING_URL` |
| **Choose it again on the equipment page.** | The course came from another Training database. Save the machine's qualifications again |
| **No learner with this name in Training** | Pick the technician from the suggestions, or add the person in Training |

## Backups

Open Central Storage Backup to see its message.

| Message | What to do |
| --- | --- |
| **Missing Maintenance database at …** | The data folder moved or is gone. Put it back, or [tell the backup it moved](settings.md#move-the-data-folder) |
| **Previously protected projects missing: ['Maintenance']** | The program folder is gone. Put it back, or [finish the removal](uninstall.md#delete-the-folders-as-well) |
| **CMMS_HOME disagrees with the registered Maintenance folder** | [Tell the backup it moved](settings.md#move-the-data-folder) |
| **Update Central Storage Backup … for Maintenance support** | Update Central first, then run **Install.cmd** again |

Until this is fixed, **no** app on that computer is backed up or updated.

## Still stuck?

[Open an issue](https://github.com/bartytime4life/B.A.R.T.A/issues) with the message, your system and what you did. Issues are public, so leave out names, passwords and plant details.
