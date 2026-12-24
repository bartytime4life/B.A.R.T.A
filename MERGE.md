# Merging the suite into Mainspring

Prepared 2026-12-24. The apps have not been imported yet.

## What goes in

Eleven apps, the same ones the Windows installer covers, each in `apps/` under its current repository name:

Operations, Sales, purchasing-manager, Accounting, bartytime4life-Shipping---Receiving, Workflow, production-demand-desk, compliance-safety, Continuing-Education-Training, Maintenance and Business-Central-storage-Backup.

The names stay the same for now because the cross-app tests look for them. Rename folders after the switch, if at all.

Not included:

- **Payroll** and **Employee-portal** are empty. Start them here as `apps/Payroll` and `apps/Employee-portal`.
- **Maintenance-** is an earlier maintenance app that the installer doesn't use. To include it, add a line to `suite.json`.

## Stage 1: bring the apps in

~~~
python tools/import_suite.py
~~~

This changes nothing for installed PCs and nothing in the app repositories. Those stay the place to make changes. Run the same command again at any time to pick up newer work, or add `--check` to see which apps are behind.

Every original commit is kept with its original ID, and `git blame` works. GitHub's **History** button on a file stops at the import, so look in the old repository for a file's earlier history.

If the import goes through a pull request, use **Create a merge commit**. Squashing would drop the apps' history and the record of which version was imported.

Commit messages that mention a pull request, such as `#18`, will link to Mainspring's own number 18. The original is in the app's repository.

## Stage 2: the switch

Do these together, on a day when nobody is changing the apps.

1. Merge, close or move every open pull request in the app repositories. An open pull request can't be moved here automatically.
2. Run the import one last time. Wait for every workflow here to pass, including Windows and Safari, which only run on GitHub.
3. Move releases here. In `apps/Business-Central-storage-Backup`:
   - `suite/build.py`, `suite/publish.py` and `suite/demo_kit.py` read each app from its own repository. Point them at `apps/`.
   - `suite/publish.py` waits for each repository's tests. Point it at the workflows here.
   - `suite/updater.py` and `suite/BusinessSuiteSetup.ps1` download from Business-Central-storage-Backup. Point them here.
   - Add the release workflow. It isn't in `.github/workflows/` yet, so nothing can publish by accident.
4. Publish one last release from Business-Central-storage-Backup that contains the new updater. Installed PCs only look there, so this release is what moves them over. It must stay the latest release in that repository, because a PC that was off for weeks will still ask for it.
5. Convert PCs that run the apps from Git checkouts. The updater only accepts a checkout of the app's own repository, so these would stop updating and report **deferred**. Look for a `.git` folder inside each app's folder.
6. Try the last release on one PC first. Check that it updates, that a backup succeeds and that every app opens.

## Stage 3: close the old repositories

Archive the app repositories once every PC has moved. Don't delete them. The old setup links, the last release, their wikis and their pull request history live there.

Links in the apps and guides still point at the old repositories, and each app publishes to its own wiki. Update the links and decide on one wiki here before archiving.

## Undoing it

Before step 4 of stage 2, the app repositories are untouched, so stopping costs nothing. After it, PCs follow Mainspring. Going back then needs another release from here that points them at the old address.

## What was tested

On 2026-12-24, in a scratch copy with all eleven apps imported, on Linux with Node 24 and Python 3.13:

| Check | Result |
| --- | --- |
| Imported files match each app repository exactly | Yes, all eleven |
| Each app's own tests | Pass |
| Orders, deliveries, returns and bills through the connected apps | Pass, six test runs |
| Updating an app after import, and stopping cleanly on a conflicting edit | Works |
| Installer package built from here compared with one built from the separate repositories | Same 1,630 files. The version lists differ, as expected, and so did one Workflow guide that changed between the two builds |

Not tested yet: the workflows in `.github/workflows/` on GitHub, anything on Windows or Safari, the browser tests, and the updater changes in stage 2, which aren't written.

## Open work to settle before the switch

Open pull requests on 2026-12-24 (run the import with `--check` and look again before the switch):

- Accounting 79
- compliance-safety 3, 4, 5, 6 and 7
- bartytime4life-Shipping---Receiving 22
- Maintenance 7
- Maintenance- 3

The iPhone and iPad Safari tests in Shipping were still queued on GitHub. The same tests run here, so they can hold up the switch too.
