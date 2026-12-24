# Moving the Business Suite here

The apps in `apps/` are a trial copy. The separate repositories are still the real ones, and installed PCs still
update from [Business-Central-storage-Backup](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest).
This page is the order to change that in without a PC losing its updates.

Written December 24, 2026. Check it against the code before you start.

## Until the switch

Keep changing each app in its own repository. To bring the copy up to date, on a new branch:

```sh
node tools/sync.mjs --check   # which apps are behind, or were edited here by mistake
node tools/sync.mjs           # bring in what is new, with its history
```

Merge the pull request with **Create a merge commit**. A squash or rebase drops the app's history, and the next
sync would then bring the same changes in again.

This needs Node.js 24 or newer and a full clone, not a shallow one.

## 1. Finish the open work

GitHub can't move pull requests between repositories, so merge or close them where they are. Then sync.

| Pull request | Note |
| --- | --- |
| [compliance-safety 7](https://github.com/bartytime4life/compliance-safety/pull/7) | Contains 3, 4, 5 and 6. Merge it instead of them, with a merge commit |
| [Accounting 79](https://github.com/bartytime4life/Accounting/pull/79) | |
| [Maintenance 7](https://github.com/bartytime4life/Maintenance/pull/7) | |
| [Shipping 22](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/22) | |

Merging in an app's repository is also a release. PCs receive it once its checks pass.

## 2. Make releases from here

This work is in `apps/Business-Central-storage-Backup/suite`. Nothing in this repository publishes a release yet.

| File | What has to change |
| --- | --- |
| `updater.py` | `PROJECT` is the repository PCs ask for updates. `git_plan` also expects each app to have its own repository, so PCs that run an app from a Git checkout need a decision: move them to the installed copy, or leave them on their last version |
| `BusinessSuiteSetup.ps1` | `$project`, the same address for new installs |
| `publish.py`, versions | Each app's version is its latest commit on its own main branch. Here one commit covers every app. The folder's tree ID (`git rev-parse HEAD:apps/Sales`) changes only when that app does, and has the 40 characters the updater requires |
| `publish.py`, checks | It looks for a test run on the exact commit. The checks here run only for the apps a commit touched, and their file names differ from `CHECKS`. Look up the latest commit that touched the app or its checks |
| `publish.py`, first run | It reads the previous release, and here there is none |
| `build.py`, `demo_kit.py` | They read each app from its own checkout, in a folder with the installer's name, such as `Purchasing Manager`. Here they need the commit and the folder under `apps/` |
| `.github/workflows` | Add `windows-suite.yml` and `install.yml` at the root. The ten-minute schedule exists because the apps are in other repositories. Here a push to main is enough |

Keep the installer's app names, the release tag format and the list of files in a release. Installed updaters check them.

Only suite releases may be marked **latest** here, because that is the one PCs download.

## 3. Move the PCs

The old repository has to send them, because that is the only place they look.

1. Publish a release here and install it on a test PC.
2. In the old repository, publish one last release whose `updater.py` and `BusinessSuiteSetup.ps1` point here. A PC that installs it replaces its own updater, and from then on asks this repository.
3. Stop the release schedule in the old repository, so nothing replaces that last release.
4. On a PC that had the earlier version, read `Updates\status.txt` in the Business Suite folder. Wait for it to name a release from here.

The updater refuses a release whose GitHub ID is lower than the last one it installed. The first release here must therefore
be published again after the last one in the old repository.

**To go back** before step 2, do nothing: PCs never left the old repository. After step 2, publish a release here whose
`updater.py` points to the old repository again, then a newer one there.

## 4. Move the copies the updater doesn't reach

Step 3 moves only PCs set up with Business Suite setup. These copies have no link to it. If the old repositories are
archived first, they keep getting the last old version, and nothing says so.

| Copy | How it updates today | Before archiving |
| --- | --- | --- |
| Ledger on a Windows server | Someone downloads the Accounting ZIP again and runs setup from it | Change `docs/server-windows.md` to download this repository and run setup from `apps/Accounting` |
| Ledger on a Linux server | `git pull` in a clone of Accounting | Change `docs/server.md`. The owner clones this repository, copies `deploy/.env` into `apps/Accounting/deploy` and starts Ledger from there |
| One app from a ZIP or a clone | Each app's README and install guide link to its own repository | Change those links with the ones in step 5 |

Rehearse both server moves with made-up books and a fresh backup first. Neither has been tried from this repository.
Tell anyone who already runs a Ledger server, because an archived repository can't tell them.

## 5. Retire the old repositories

- **Don't delete, rename or make private Business-Central-storage-Backup.** A PC that was off during the switch still needs its last release. Archiving keeps downloads working.
- Archive the other ten once PCs update from here. Put a link to this repository in each README first.
- The guides, badges and in-app help link to the old repositories and their wikis. Those links work while the old ones exist, and can be changed app by app.
- A repository has one wiki, and ten apps publish their own. Leave the old wikis in place until the guides have a new home. The `wiki.yml` files under `apps/` don't run here.

## What stays the same

- **Business records don't move.** They are in the user's folders and the shared folder, not in the repositories.
- **Folder names under `apps/`** are the old repository names. The backup app and the whole-suite tests look for them.
- **`suite-drafts.cjs` and `disk-drafts.js` differ between some apps** on purpose. Don't replace them all with one copy.

## Not included

- **Maintenance-** is an earlier version of Maintenance. The installer uses Maintenance. Its open [pull request 3](https://github.com/bartytime4life/Maintenance-/pull/3) adds GoDaddy hosting, which Maintenance doesn't have.
- **Payroll** and **Employee-portal** are empty. New apps can start here, in `apps/`.
