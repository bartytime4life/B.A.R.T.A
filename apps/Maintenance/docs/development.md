# Development

> [!WARNING]
> A change on `main` reaches users. Central Storage Backup checks `main` about every ten minutes and publishes a new Windows installer and update. Work on a branch, and merge when the checks are green.

## Run it

```sh
node server.mjs --demo
npm test
```

There is nothing to install, except `npm install` for the MySQL checks. On Windows, `npm install` sets up the backup app, so set `CENTRAL_BACKUP_ON_START=0` first on a development computer.

| File | What it holds |
| --- | --- |
| `model.mjs` | The rules: orders, stock, service dates, the vibration estimate, the sample |
| `server.mjs` | Sign-in, requests and the database |
| `web.mjs` | The MySQL database of a copy on a web host |
| `bridge.mjs` | Workflow handoffs and local AI |
| `training.mjs` | The training check |
| `report.mjs`, `backup.mjs`, `build.mjs` | CSV export, extra copies, a ZIP of the app |
| `local-qwen.cjs`, `qwen.js`, `qwen.css` | Ask Qwen |
| `index.html`, `app.js`, `style.css` | The pages |
| `qr.cjs` | The bundled QR code library |

These come from Central Storage Backup, so change them there: `suite-*.cjs`, `restart-client.js`, `disk-drafts.js`, `central-backup.cjs`, `install-backup.cjs`, `Install*.*`, `Ensure-*.ps1` and `CentralStorage.zip`. To refresh the bundle, run `python bundle.py Maintenance ../Maintenance` in a current Central checkout beside this one, then run the checks.

## What the checks cover

[GitHub runs them](https://github.com/bartytime4life/Maintenance/actions/workflows/checks.yml) on Windows and Linux for every change.

| Check | Covers |
| --- | --- |
| `npm test` | The rules, sign-in, address checks, conflicting changes, export and copies. Local AI uses a pretend answer |
| The same, with `WORKFLOW_SOURCE` set to a Workflow checkout | A real Workflow server with a made-up site: six feeds, repeated sends and a wrong site |
| The same, with `TRAINING_SOURCE` set to a Training checkout | A real Training server: passes, ended assignments, a refused sign-in and a stopped server |
| The same, with `TEST_MYSQL` set to a database it can empty | A copy on a web host. MySQL 8 also needs its public key in `TEST_MYSQL_KEY` |
| `python test_central.py` | A real backup and restore with Central's bundled code. Needs Python 3.13 |
| `node .github/wiki/build.mjs` | Every link, heading and picture in the guides |

Not covered: the Windows installer from start to finish, printing and scanning a label, HTTPS through a web server, and answers from a real model. Try those yourself before going live.

## The guides, pictures and wiki

The guides in `docs` are the only copy. The wiki is built from them, so never edit it by hand. [How the pictures are made](https://github.com/bartytime4life/Maintenance/blob/main/.github/art/README.md).

`docs/demo.html`, `docs/brief.pdf` and `docs/workspace.png` go into the suite's demo kit. If you move one, change `suite/demo_kit.py` in Central Storage Backup too.

GitHub creates a wiki only when a person saves its first page. Until then the publishing job says so and stops. Open the [Wiki tab](https://github.com/bartytime4life/Maintenance/wiki), save any page, then run **Publish wiki** again under **Actions**.
