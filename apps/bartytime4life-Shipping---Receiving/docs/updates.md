# Updates

If you used the suite installer, updates arrive by themselves. Your records aren't part of an update, and a backup always comes first.

![How an update reaches your PC: a new version on GitHub, a quiet look every 15 minutes, a backup, the program files are swapped, and the app restarts when its pages are idle.](images/updates.png)

> [!NOTE]
> On December 24, 2026, a clean Windows machine at GitHub updated itself from an older release, with nobody at the keyboard. Every app got its new version, the app that was open came back by itself, and its records were still there. We haven't watched one on an ordinary office PC yet. If yours doesn't go as described, please [tell us](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/issues).

## What happens

1. **A new version is prepared** when an app changes and its tests pass. An app whose tests fail, or take too long, stays at its last good version, and the others go ahead. All the programs go into one download. No PC sees it until we publish it.
2. **Your PC looks for it** when you sign in to Windows, and every 15 minutes after that. The first look is about two minutes after the install.
3. **It checks the download** against the fingerprint GitHub publishes with it.
4. **It makes a full backup.** If the backup fails, nothing is changed, and it tries again later.
5. **It replaces program files, one app at a time.** Settings, databases and anything else that's yours are left alone. If the PC loses power halfway, the old files are put back at the next look.
6. **Apps that are open restart by themselves.** Apps that are closed stay closed, and open as the new version next time.

## What people notice

For a moment, open pages say **Applying update. Your work will reopen automatically.** A form someone was filling in comes back as it was. A page that wasn't being used simply reloads. Payroll doesn't keep half-filled forms, because they hold wages. It waits until they're saved or closed, and then everyone signs in again.

After such a restart the black window is gone, and the app runs without one. Closing Windows or signing out still ends it. To stop it yourself, see [Stop an app that has no window](troubleshooting.md#stop-an-app-that-has-no-window).

A laptop that went to sleep with a page open can hold up a restart, because the app waits to hear from every page. Wake it, or close that page.

## See what happened

Paste this into the address bar of File Explorer:

```text
%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt
```

| It says | It means |
| --- | --- |
| **All enrolled apps current on suite-…** | You have the latest version of every app that was here when you last ran the installer |
| **Shipping & Receiving: updated …** | The new version is in place |
| **Shipping & Receiving: deferred - …** | That app was left alone. The reason follows, and the others carry on |
| **No changes made because backup did not complete.** | Fix the [backup](backup-and-restore.md#if-a-backup-fails) first |
| **Update deferred: …** | It couldn't reach GitHub, or the download was damaged. It tries again in 15 minutes |
| **Waiting for first update check.** | The first look hasn't happened yet |
| **…: run the latest installer once to add this app.** | The suite has an app that this PC doesn't. [Add it](#add-an-app-thats-new-in-the-suite) if you want it |

The most common reason for **deferred** is **Local edit or file conflict**: someone changed one of the app's own files, and an update never overwrites that. Move your changed file somewhere else and put the original back.

## Choose your own moment

1. Press **Start**, type **Task Scheduler**, and open it.
2. Choose **Task Scheduler Library**, and find **Business Suite Updates**. The rest of its name is a code for your Windows account.
3. Right-click it and choose **Disable**. Choose **Enable** when you're ready.

The daily backup is a separate task and carries on. Turn updates back on before you run the installer again, because the installer stops if they're off.

Switch the task off, but don't delete it. The backup keeps a copy of it too, and stops if it's gone.

## Add an app that's new in the suite

Updates bring new versions of the apps you have. They don't put a new app on your PC. On December 24, 2026, four joined the suite: Maintenance, Compliance & Safety, Continuing Education & Training, and Payroll. Payroll is the newest, and comes with every release after suite-50.

1. Look at the [status](#see-what-happened) and wait until it says **All enrolled apps current**.
2. Download and run [the installer](install.md#1-run-the-installer) once more. It adds the apps that are missing, with their place in the Start menu, and leaves the others and your records alone.

From then on they get updates too. [What the four are for](suite.md#four-more-in-the-suite)

## Without the suite

If you downloaded only this app, you update it yourself.

1. Run `npm run backup` in the app's folder, or choose **Back up now** in Central Storage Backup.
2. Close the app's black window.
3. [Download the new ZIP](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/archive/refs/heads/main.zip), and **Unblock** it as you did [the first time](install.md#only-this-app).
4. Rename the old folder, for example by adding `-old`. Extract the new one under the old name, so that the backup still finds it.
5. Start it with **Launch.cmd** and check that your latest arrival and shipment are there. Then delete the old folder.

This works because your records are in the shared folder, not in the app's folder. If the app's folder holds a file called `shipping.sqlite`, the shared folder was never set. [Set it](install.md#tell-the-apps-where-it-is) first.

If you used Git, run `git pull` in the folder and start the app again.

## If a new version causes trouble

1. [Disable the update task](#choose-your-own-moment), so that it doesn't come straight back.
2. Close the app. [Open the last backup](backup-and-restore.md#open-a-backup-of-the-whole-suite) from before the update, and find `data\projects\Shipping & Receiving` in it.
3. Rename the current program folder, and put the one from the backup in its place.
4. Start the app. If it can't read your records, put those back from the same backup too.
5. [Tell us what happened](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/issues). Leave out customer names and addresses, because issues are public.

[What changed in each version](../CHANGELOG.md)
