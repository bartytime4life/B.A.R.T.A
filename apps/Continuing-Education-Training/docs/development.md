# Development

> [!WARNING]
> After a merge to `main`, the suite's release job collects the change into a **draft** once this app's checks have passed. Windows PCs get it only after the owner [publishes that draft](https://github.com/bartytime4life/B.A.R.T.A/blob/main/docs/releases.md). Work on a branch, and merge when the checks are green.

## Run it

```sh
node server.mjs --demo
node --test
```

There is nothing to install. On Windows, `npm install` sets up the backup app, so set `CENTRAL_BACKUP_ON_START=0` first on a development computer.

| File | What it holds |
| --- | --- |
| `server.mjs` | Startup, sign-in checks and requests. It serves only the files it lists |
| `store.mjs` | The database and every rule for saving |
| `accounts.mjs` | Accounts, roles, passwords and sessions |
| `workflow.mjs` | Tasks sent to Workflow |
| `integration-*.mjs` | The connection test and its retries |
| `suite.mjs` | Links to the other apps and backup status |
| `demo.mjs` | The sample records |
| `public/domain.js` | Dates, statuses, hours and CSV, shared by the server and the pages |
| `public/programs.js` | The library of programs and lessons |
| `public/` | The pages |

New features keep their data in new tables, so an older release can still open the file after an update is rolled back.

These come from Central Storage Backup, so change them there: `suite-*.cjs`, `restart-client.js`, `disk-drafts.js`, `central-backup.cjs`, `install-backup.cjs`, `Install*.*`, `Ensure-*.ps1` and `CentralStorage.zip`.

## What the checks cover

[GitHub runs them](https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/training-checks.yml) on Windows and Linux for every change.

| Check | Covers |
| --- | --- |
| `node --test` | Every library program, dates, hours, voiding, requirements, classes, import, roles, learner accounts, lesson answers, password resets, sign-in, conflicting saves and drafts |
| The same, with a Workflow checkout beside this one | A real Workflow server: tasks, retries, renewals, restarts and the integration test |
| `python test/central.py` | A real backup and restore with Central's bundled code |
| `node .github/wiki/build.mjs` | Every link, heading and picture in the guides |

Not covered: the Windows installer from start to finish, HTTPS through a web server, and printing. Try those yourself before going live.

## The guides, pictures and wiki

The guides in `docs` are the only copy. [How the pictures are made](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/.github/art/README.md).

`docs/demo.html`, `docs/brief.pdf` and `docs/workspace.png` go into the suite's demo kit. If you move one, change `suite/demo_kit.py` in Central Storage Backup too.

B.A.R.T.A publishes no wiki. `node .github/wiki/build.mjs` builds the pages in `dist/wiki` and checks every link in the guides on the way.
