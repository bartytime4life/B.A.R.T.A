# Moving the Business Suite into Mainspring

**One repository, same apps.** Each app keeps its own folder, database, sign-in and address, and still starts alone. Combining them into one program with one sign-in would be a separate, much larger project.

The trial copy on `main` holds eleven apps with their history. This is what is left before it can become the real one.

## What must not break

**Installed PCs update from the old repositories.** Every PC with the suite looks for releases in `Business-Central-storage-Backup`. That address is written into its `suite/updater.py`, and its release job reads each app's own `main` branch. Rebuilding the trial copy doesn't affect this. Archiving, renaming, making private or deleting an old repository could stop updates.

## Steps

1. **Finish open pull requests** in the old repositories. A pull request can't move across, so merge or close each one there first.
2. **Rebuild the trial copy** from the old repositories, and wait for every check to pass on Windows and Linux.
3. **Move the remaining jobs.** GitHub only runs workflows from the top folder. The tests are already there. Central's `install.yml` and `windows-suite.yml`, and the wiki publishers, are not.
4. **Switch where work happens.** Rebuild once more, stop changing the old repositories, and work only here.
5. **Switch the updates**, as below.
6. **Close the old repositories.** Point their READMEs here. Keep `Business-Central-storage-Backup` and its last release for PCs that have been off for a long time.

Steps 1 to 4 don't change how PCs update. While work is only here and step 5 isn't done, PCs get no new versions, so keep that gap short. Merging the pull requests in step 1 does send those changes to PCs.

If a rebuild or later change goes through a pull request, choose **Create a merge commit**. Squashing would drop the apps' history.

## Switching the updates

1. Change `suite/build.py`, `suite/publish.py` and `suite/demo_kit.py` to read `apps/<repository>` from one Mainspring commit instead of eleven repositories.
2. Change the release address in `suite/updater.py` and `suite/BusinessSuiteSetup.ps1` to Mainspring. The updater only accepts releases made by GitHub Actions in the repository it names, so Mainspring needs its own release job.
3. Publish a Mainspring release first, then one last release in `Business-Central-storage-Backup` carrying the new updater. PCs install that one the old way and look here from then on.
4. Test on one PC before the last release goes out to all of them.

A PC that runs an app from a Git copy instead of the installer won't follow, because the updater insists on the original repository. Reinstall those with the suite installer.

## Not in the copy

- **`Maintenance-`** is the older version of Maintenance and is not in the Windows installer.
- **`Payroll`** and **`Employee-portal`** were empty on December 24, 2026. New apps can start directly in `apps/`.

## Clean up afterwards

- **Shared files.** The setup scripts, draft recovery and restart code are copied into nearly every app. Maintenance has its own version of the draft files, and Training and Compliance & Safety share another. Each installed app needs its copy, so generate them from one place instead of deleting them.
- **Links.** The guides hold several hundred links to the old repositories. They work as long as those repositories exist. "Download ZIP" links need replacing, because this repository has no ZIP of a single app.
- **Old numbers.** Commit messages mention pull requests such as `#78`. GitHub will link those to Mainspring's own numbers.
