# Backups

- [When it runs](#when-it-runs) · [Check that it works](#check-that-it-works) · [Read the panel](#read-the-panel)
- [Keep a second copy](#keep-a-second-copy) · [Make room](#make-room) · [Change the time](#change-the-time-or-pause)

## When it runs

| When | What starts it |
| --- | --- |
| Every day at 9 AM | Windows, while you are signed in. A missed run catches up when possible |
| When an app starts | The app asks for one after it has opened. Samples don't |
| Before an update | The updater |
| Any time | **Back up now** in the panel |

Requests wait for each other. If one fails, Windows tries twice more, 15 minutes apart.

## Check that it works

1. Open **Start > Business Suite > Central Storage Backup**.
2. Choose **Back up now**. You can keep working.
3. Look for **Local backup verified** with the current time.
4. Read **Databases in last verified set** and **Projects**. Is every app there?

**No data in the shared folder yet** and **Empty project folders** name apps that have no records so far. If you do use one of them, find out why before you rely on the backup. To see the exact folders and files that will be copied, run [`live.py check`](../README.md#app-setup).

Once a month, [practice a recovery](recovery.md#recover-to-a-new-folder).

## Read the panel

![The Backups tab with a verified set, its three databases and a copy in OneDrive](images/backups.png)

| It says | It means |
| --- | --- |
| **Ready for first backup** | Nothing has been saved yet |
| **Running** | Wait |
| **Local backup verified** | A new ZIP was made, unpacked and checked |
| **Employee Portal: … attached file(s) … are not on this computer** | The backup was made, but the portal's records name files that are gone from its `files` folder. Put them back from an earlier backup, then back up again |
| **Failed: …** | No new ZIP. The older ones are untouched. [Look up the message](troubleshooting.md) |
| **Verified in sync folder** | The second copy is complete on this PC. It may still be uploading |

The ZIPs are in `Central Storage Backups` in your user folder. A name such as `Central-20261224T150000Z-1a2b3c4d.zip` contains the date and time in **UTC**, not your local time.

## Keep a second copy

The first copy is on the same PC as the records. For a lost or broken PC you need another one.

1. Install the Windows app of Dropbox, Google Drive or OneDrive, and pick a **private** folder in it.
2. In the panel, tick the service, choose **Browse** and select that folder.
3. Choose **Save destinations**, and confirm.
4. Choose **Back up now**, wait for **Verified in sync folder**, then check in the service itself that the upload finished.

Central knows only the folder. It never asks for your cloud password. Turning a service off stops new copies and leaves the old ones.

> [!WARNING]
> The ZIPs are not encrypted. Anyone who can open that folder can read your books, customers and notes. Don't use a shared folder.

The launcher databases are included in new local verified archives once created. Existing secondary destinations do not imply approval to transfer these newly included records. When a ZIP contains them, Central verifies the local copy but reports a failed secondary copy until the operator explicitly approves the expanded scope with the Windows user variable `CENTRAL_LAUNCHER_SECONDARY=1` (sign out and in after setting it). Review the destination and confidentiality first; unset the variable to revoke approval. Existing secondary archives remain untouched. This can also defer an update if it requires successful secondary copies. The variable is intentionally not restored with old configuration.

An external disk works too, if you copy ZIPs to it yourself.

## Make room

Central never deletes a backup. When space runs low:

1. Make sure that the newest ZIP is verified, and that you have a second copy.
2. Decide what to keep. One a day for two weeks and one a month after that is a common choice. Check how long you must keep business records.
3. Delete older `Central-*.zip` files, here and in the second copy. Leave everything else in the folder alone.

Making a backup needs free space for about three copies: the working files, the ZIP and the test.

## Change the time or pause

Open **Task Scheduler**, choose **Task Scheduler Library** and then **Central Storage Backup**.

- **Another time:** edit its trigger. Updates and later installs keep your choice.
- **Pause:** disable the task. App starts then no longer make backups either, and the suite installer won't run until you enable it again.

## On Linux

There is no installer, panel or schedule for Linux. From a copy of the source, `python3 live.py run` in Central's folder makes one checked records backup. It leaves out the Windows settings and tasks. Nobody has signed off a recovery from one, so [test yours](recovery.md) before you rely on it.

## More than one volume, or a stricter copy

The daily backup copies each database at its own moment, a few seconds apart. For one instant across everything, an administrator can run `Schedule.ps1 -Snapshots`, which uses Windows volume snapshots. All sources must be on one local disk. Test it on your own PC first.

**Next:** [practice a recovery](recovery.md) or [see how a backup is made](how-it-works.md).
