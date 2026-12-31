# Moving Compliance & Safety into one suite repository

> **Done on December 25, 2026.** The app moved into [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety), and its old repository is gone. The rest of this page is kept for its reasons. Don't follow its steps again.

For whoever brings this app into a combined repository. It was rehearsed in an empty test repository on Linux on December 24, 2026. The app ran from a subfolder with no code changes, and its tests passed there.

## Before the import

1. Merge this repository's open work into `main` and wait for the checks to pass. Merging is also a release: enrolled Windows PCs receive it.
2. Settle the two open questions at the end.

## The import

The new repository needs at least one commit first. This keeps the history:

```sh
git subtree add --prefix="Compliance & Safety" https://github.com/bartytime4life/compliance-safety.git main
cd "Compliance & Safety"
TEST_CENTRAL=1 npm test
node .github/wiki/build.mjs
```

Central's `suite/build.py` expects this folder name, beside the other app folders. Central's backup finds the app under this name or `compliance-safety`.

## What needs care

| Item | Why |
| --- | --- |
| `suite-drafts.cjs`, `disk-drafts.js` | **Don't replace them with the shared copies from Central.** Same names, different arguments. Only Training has the same files. A test now catches this |
| The other shared files | `suite-restart.cjs`, `restart-client.js`, `central-backup.cjs` and `install-backup.cjs` match Central's, so one copy could serve every app. Each is loaded from the app's own folder, so change those paths too |
| `.github/workflows` | GitHub ignores workflows in a subfolder. Add a root workflow that runs the steps in `check.yml` with this folder as the working directory, on Windows and Linux |
| Wiki | A repository has one wiki, and every app has its own `Home.md`. Leave `wiki.yml` behind. The link check in `wiki/build.mjs` still works |
| Links | Badges, ZIP and issue links name `compliance-safety`. They work while this repository exists |
| `Install-Backup.ps1` | It looks for Central Storage Backup in the folder beside the app, and unpacks it there if there is none. In a combined checkout that is inside the repository |
| `WF_LOGIN`, `WF_PASSWORD` | Training and Maintenance read the same names. One shared environment means one shared Workflow account |
| Ports | 4410, and 4411 for the sample. No other app uses them as its default |

## Records don't move

They are in `Business Suite Data/Safety` in the user folder, or in `SAFETY_HOME`, never in the repository. Keep the file name `safety.sqlite`, and keep the app name `Compliance & Safety` in the code. Backups, updates and saved drafts all look for them.

## Keep this repository until updates move

Installed PCs get this app through Central, which reads this repository's `main` and checks. Before you archive or empty it, change `REPOS` in Central's `suite/updater.py`, `CHECKS` in `suite/publish.py` and `suite/demo_kit.py`, publish that, and see a PC update from the new place.

## Decisions

1. **Who may see injuries? Decided December 24, 2026: only people the owner chooses.** The app has [its own accounts](../docs/security.md#accounts), and an owner gives injury access. It still answers only `127.0.0.1`, so it refuses a request passed on under another address. Keep that.
2. **Which training record counts?** This app has Training pages, and Continuing Education & Training is a full training register that Maintenance already reads. This app can show Training's records instead of its own, with three settings. Making Training the one list is still the owner's choice.
3. **One list of employees?** This app, Training and any payroll or employee portal would each keep names. There is no shared employee number yet.
