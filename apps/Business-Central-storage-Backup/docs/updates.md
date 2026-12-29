# Updates

![Look for a release, verify it, back up, replace program files and restart. A failed backup means nothing changes.](images/update-cycle.png)

Apps installed with the suite installer update themselves. Windows checks at sign-in and every 15 minutes while you are signed in. A single app that you installed from its own ZIP doesn't.

## Is it up to date?

Open `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt`.

| It says | It means |
| --- | --- |
| **All enrolled apps current** | Nothing to do |
| **updated** or **current**, with a short code | That app has the release |
| **deferred - Local edit or file conflict** | Someone changed a program file. The app keeps your version and waits |
| **deferred - Installation moved** | Its folder is gone or moved. [Removed on purpose?](uninstall.md) |
| **No changes made because backup did not complete** | [Fix the backup](troubleshooting.md) and updates carry on |
| **run the latest installer once to add this app** | [Add the newer apps](install.md#add-the-newer-apps) |

## What an update does and doesn't touch

It replaces program files that you haven't changed. It leaves databases, `data` folders, settings, exports, logs and keys alone. If the PC loses power midway, the next check puts the old files back before trying again.

## Restarts

A running app restarts when its requests are done and its open tabs are ready. A tab with unsaved work keeps it. Payroll, Employee Portal and Product Support store no unsaved forms, so they wait until open forms are saved or closed, and then ask everyone to sign in again. A tab that is asleep can hold up the restart, so bring it to the front. Apps that were closed stay closed. After an update an app can run without its black window.

## Pause or go back

- **Pause:** in Task Scheduler, disable **Business Suite Updates**. The daily backup continues. Enable it again before you rerun the installer.
- **Go back:** there is no button for this. A backup ZIP holds the program files from before, under `data\projects`. Newer programs may have changed the records, so [recover both together](recovery.md).

## Where releases come from

GitHub runs release checks after a push to main. With suite releases enabled, it also checks hourly for apps that finished testing later. A maintainer can request a run manually. PCs get nothing until the owner publishes that draft. A new version of an app is included only after its own tests have passed. If they fail or take too long, the draft keeps that app at its published version and still updates the others. Each release lists the exact version of every app. The updater accepts only releases published that way, with a matching fingerprint.
