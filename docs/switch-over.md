# Moving the Business Suite here

The apps used to live in separate repositories, and PCs updated from
[Business-Central-storage-Backup](https://github.com/bartytime4life/Business-Central-storage-Backup/releases).
Since December 25, 2026, `apps/` here is the real copy and PCs update from
[this repository](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).

| Part of the move | State |
| --- | --- |
| Steps 1 to 3: publish here and move the PCs | Done December 25, 2026. The old repository's last release is Build 71, and its **Windows suite installer** workflow is off. Build 76 is the first one that PCs took from here |
| Step 4: copies the updater doesn't reach | Open |
| Step 5: retire the old repositories | Open |

## Changing an app now

Change it here, in `apps/`, with a pull request. Merging makes a draft release once the app's checks have passed, and PCs
receive it after you publish the draft. **Never publish another release in the old repository**, because PCs don't look there.

Run `node tools/verify-imports.mjs` in a full clone to check the recorded imports without contacting the old repositories. Read the [retirement review](retirement.md) before retiring a source.

Only if an old main branch actually advanced, use the historical importer for that specific app on a review branch. A difference in the suite folder alone is expected after migration. Never replace newer suite changes with an old snapshot.

```sh
node tools/sync.mjs --check Sales   # example legacy comparison
node tools/sync.mjs Sales           # only after reviewing upstream changes
```

Merge the pull request with **Create a merge commit**. A squash or rebase drops the app's history, and the next
sync would then bring the same changes in again.

This needs Node.js 24 or newer and a full clone, not a shallow one.

## 1. Finish the open work

GitHub can't move pull requests between repositories, so merge or close them where they are. Then sync.

[List the open ones](https://github.com/pulls?q=is%3Aopen+is%3Apr+user%3Abartytime4life).

What you merge in an app's own repository reaches PCs only after it is brought in here and released from here.

## 2. Check that releases can come from here

`release/publish.py` builds the same release files as the job in Business-Central-storage-Backup, using its own
packaging code from `apps/`. It changes three things:

- The setup script and the updater in the package look for releases here.
- An app's version is the commit on `main` that last changed its folder.
- The package also holds [`front-door/`](../front-door), the page that opens every app. Setup puts it under **Start > Business Suite > B.A.R.T.A**. The old repository's releases don't have it, so PCs get it by running the setup from here once. In normal mode its built-in helpdesk and campaign planner have separate databases, included in Central's verified local archives once created. See the [launcher backup notes](../front-door/README.md).

An app whose checks here fail, or don't finish within 20 minutes, keeps its last released version. Without Central's own checks nothing goes out.

**It is switched on.** The **Suite release** workflow builds and tests the package, and makes a draft release
while the repository variable `SUITE_RELEASES` is `on`. PCs never see a draft until you publish it. These were checked before the switch:

- Every check on `main` is green, including Suite release.
  Shipping's Safari jobs need GitHub's Macs, which are often busy. If those jobs were cancelled, re-run them. The first release waits for them, so check this before step 3.
- `node tools/sync.mjs --check` finds no differences, and nobody is still changing the old repositories.

Try the package yourself with `python release/publish.py`. It writes to `dist/` and publishes nothing.

Before publishing a draft, record the Windows **install** job evidence from the relevant pull request or an approved manual run. A green scheduled or main-branch release run alone is not proof of installation or restore: those runs intentionally skip the full install job. Verify both **Install every app twice** and **Back up and recover with a shared folder** completed successfully. Check that the selected app revisions in the draft correspond to the tested candidate; a draft can contain held-back versions when app checks have not passed. If the evidence does not match, leave the draft unpublished until the candidate has been verified. This is a manual review requirement, not an automatic publishing gate.

The shared-folder restore check is not proof of every data store: it excludes Accounting with shared-folder sign-in, and launcher helpdesk and marketing recovery requires passing the dedicated record-and-history assertions in the Windows check.

## 3. Move the PCs

Done. The steps stay here for the record, and for a PC that was off during the move.

The old repository has to send them, because that is the only place they look. Steps 1 and 2 reach no installed PC.

1. Set the variable `SUITE_RELEASES` to `on` under **Settings > Secrets and variables > Actions > Variables**. Then run **Suite release** from the Actions tab and publish the draft it makes. The first one needs every app's checks to have passed. No PC looks here yet.
2. Install that release on a test PC with its own `BusinessSuiteSetup.ps1`. Open every app and make a backup.
3. In Business-Central-storage-Backup, put the new address in the two lines below by reverting its [pull request 24](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/24). Merge that only now, after steps 1 and 2, and publish the first draft built after it. That sends it to every PC, and each PC then looks here from its next check on. The revert stays unopened until then, so that it can't be merged early.

   | File | New line |
   | --- | --- |
   | `suite/updater.py` | `PROJECT = OWNER + '/B.A.R.T.A'` |
   | `suite/BusinessSuiteSetup.ps1` | `$project = 'bartytime4life/B.A.R.T.A'` |

4. When that release is out, disable **Windows suite installer** in the old repository's Actions tab, so nothing replaces it.
5. Run **Suite release** here once more, with **Make a draft even if no app changed** ticked, and publish the draft. The updater refuses a release made before the last one it installed, so PCs wait for this one. GitHub numbers a release when its draft is made, so use a new run, not a draft that was already waiting.
6. Tell people to run `BusinessSuiteSetup.ps1` from the new release once if they want the B.A.R.T.A page, or an app that their PC doesn't have. Updates don't add programs.
7. On a PC that had the earlier version, read `Updates\status.txt` in the Business Suite folder. It should list every app as current, under a release from here. Open apps restart once, when their pages are idle.

**To go back** before step 3, set the variable to `off`. PCs never left the old repository, except the test PC.
After step 3, the way back is a release from here whose updater has the old address again, so `ADDRESS` in
`release/publish.py` has to change first.

**PCs that run an app from a Git checkout** stop updating that app after the move and show it as **deferred**, because
the updater expects the app's own repository. Its files and records stay as they are. Move those PCs off Git before
step 3: let the PC finish an update, close the apps, and run [`release/leave_git.py`](../release/leave_git.py) there. Without
`--go` it only checks. With `--go` it makes a backup and moves each `.git` folder to `Business Suite Git folders` in the
user folder. Branches with unfinished work are still in there.

## 4. Move the copies the updater doesn't reach

Step 3 moves only PCs set up with Business Suite setup. These copies have no link to it. If the old repositories are
archived first, they keep getting the last old version, and nothing says so.

| Copy | How it updates today | Before archiving |
| --- | --- | --- |
| Ledger on a Windows server | Someone downloads the Accounting ZIP again and runs setup from it | Follow [Move a Ledger server](move-ledger-server.md#windows), then use the [Windows guide](../apps/Accounting/docs/server-windows.md) |
| Ledger on a Linux server | `git pull` in a clone of Accounting | Follow [Move a Ledger server](move-ledger-server.md#linux), then use the [Linux guide](../apps/Accounting/docs/server.md) |
| One app from a ZIP or a clone | Each app's README and install guide link to its own repository | Change those links with the ones in step 5 |

The Linux move was tried with made-up books. On Windows, only installing and updating from here was. Make a fresh backup first.
Both server guides now use the suite source. Confirm each existing installation separately.
Tell anyone who already runs a Ledger server, because an archived repository can't tell them.

## 5. Retire the old repositories

- **Don't delete, rename or make private Business-Central-storage-Backup.** A PC that was off during the switch still needs its last release. Archiving keeps downloads working.
- Archive the other apps' repositories once PCs update from here. Put a link to this repository in each README first.
- The guides, badges and in-app help link to the old repositories and their wikis. Those links work while the old ones exist, and can be changed app by app.
- A repository has one wiki, and ten apps publish their own. Leave the old wikis in place until the guides have a new home. The `wiki.yml` files under `apps/` don't run here.

## What stays the same

- **Business records don't move.** They are in the user's folders and the shared folder, not in the repositories.
- **Folder names under `apps/`** are the old repository names. The backup app and the whole-suite tests look for them.
- **`suite-drafts.cjs` and `disk-drafts.js` differ between some apps** on purpose. Don't replace them all with one copy.

## Not included

- **Maintenance-** is an earlier version of Maintenance. The installer uses Maintenance, which now has its GoDaddy hosting and Ask Qwen.
- **Product Support** is in the installer and the updater, but not in the customer demo kit yet.
- The daily backup includes Payroll's records, with names and wages, and Employee Portal's, with requests and reports. It is not encrypted.
