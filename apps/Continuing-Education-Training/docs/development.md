# Development

> [!WARNING]
> A change on `main` reaches users. Central Storage Backup checks `main` about every ten minutes and, once this repository's checks pass, publishes a new Windows installer and update. Work on a branch, and merge when the checks are green.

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

[GitHub runs them](https://github.com/bartytime4life/Continuing-Education-Training/actions/workflows/checks.yml) on Windows and Linux for every change.

| Check | Covers |
| --- | --- |
| `node --test` | Every library program, dates, hours, voiding, requirements, classes, import, roles, learner accounts, lesson answers, password resets, sign-in, conflicting saves and drafts |
| The same, with a Workflow checkout beside this one | A real Workflow server: tasks, retries, renewals, restarts and the integration test |
| `python test/central.py` | A real backup and restore with Central's bundled code |
| `node .github/wiki/build.mjs` | Every link, heading and picture in the guides |

Not covered: the Windows installer from start to finish, HTTPS through a web server, and printing. Try those yourself before going live.

## The guides, pictures and wiki

The guides in `docs` are the only copy. The wiki is built from them, so never edit it by hand. [How the pictures are made](https://github.com/bartytime4life/Continuing-Education-Training/blob/main/.github/art/README.md).

`docs/demo.html`, `docs/brief.pdf` and `docs/workspace.png` go into the suite's demo kit. If you move one, change `suite/demo_kit.py` in Central Storage Backup too.

GitHub creates a wiki only when a person saves its first page. Until then the publishing job says so and stops. Open the [Wiki tab](https://github.com/bartytime4life/Continuing-Education-Training/wiki), save any page, then run **Publish wiki** again under **Actions**.
