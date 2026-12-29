# The move to this repository

Each app started in its own repository. On December 25, 2026, they moved here with their history, and Windows PCs began to update from [this repository's releases](https://github.com/bartytime4life/B.A.R.T.A/releases/latest).

| Part | State |
| --- | --- |
| Releases come from here | Done December 25, 2026 |
| The last release of the older backup repository, Build 71, sent PCs here | Done December 25, 2026. Build 76 was the first they took from here |
| Links in guides, in-app help and briefs lead here | Done December 27, 2026 |
| The older repositories | Gone from GitHub since December 28, 2026 |

## If a computer still looks in the old place

| Copy | What happens | What to do |
| --- | --- | --- |
| A Windows PC that hasn't updated since December 25, 2026 | Its apps work, but it finds no more updates and doesn't say so | Run `BusinessSuiteSetup.ps1` from the [latest release](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) |
| An Accounting server | It can't update from the old address | [Move a Ledger server](move-ledger-server.md) |
| One app from an old ZIP | It never updated itself | Install it again from here |
| A Windows PC that runs an app from a Git checkout | The updater leaves that app alone and shows **deferred** | Close the apps and run [`release/leave_git.py`](../release/leave_git.py). Without `--go` it only checks. With `--go` it makes a backup and turns the folders into normal installations, which updates can reach |

## What was brought along

- **Every app's full history.** `node tools/verify-imports.mjs` in a full clone confirms it for the 14 imports listed in [`suite.json`](../suite.json), without contacting anyone.
- **The guides**, from which the older wikis were built.
- **Folder names.** `apps/` still uses the older repository names, because the backup and the tests look for them.

**What wasn't:** the older pull request pages, wikis and release files. Links to them in some app histories no longer open. A separate, earlier version of Maintenance isn't here either, except for its [facilities walkthrough](../apps/Maintenance/docs/facilities-demo.md).

Two reviews, on December 25 and 27, compared every branch and closed pull request with this repository before the older ones were retired. Their full notes, with each branch, are in [this page's earlier version](https://github.com/bartytime4life/B.A.R.T.A/blob/b301d107cb68cbe06e0ee6de711368a901893f55/docs/retirement.md).

## Turning releases off and on

The repository variable `SUITE_RELEASES`, under **Settings > Secrets and variables > Actions > Variables**, has to be `on` for the release job to make drafts. If `release/publish.py --publish` stops with "Releases from this repository are off", this is why. [How releases work](releases.md).
