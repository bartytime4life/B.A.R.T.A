# Settings

Operations needs one setting: the site folder it should read. Everything on this page is optional after that.

[Start options](#start-options) · [Which folder it reads](#which-folder-it-reads) · [Commands](#commands) · [Variables](#variables) · [Files and folders](#files-and-folders) · [Ports](#ports) · [Exit codes](#exit-codes) · [What cannot be changed](#what-cannot-be-changed)

## Start options

`node server.mjs` accepts these. **Launch.cmd** starts it with `--open`, and **Demo.cmd** with `--open --demo`.

| Option | Effect |
| --- | --- |
| `--demo` | Shows the built-in sample and reads no site folder. Saves nothing and requests no backup |
| `--root <path>` | Reads this site folder |
| `--port <n>` | Uses this port instead of 4350 |
| `--open` | Opens the page in your browser (Windows) |
| `--watch` | [Saves one summary a day](reports.md#the-daily-summary) after 2 AM site time while Operations runs |
| `--report` | Prints the full report as JSON and stops. With `--watch` it also saves a summary now |
| `--help`, `-h` | Lists the options |

## Which folder it reads

The first of these that is set wins:

1. `--root` on the command line
2. The `OPERATIONS_DATA_ROOT` variable
3. The path in `operations-root.txt`, beside `server.mjs`

With none of them, Operations shows the sample. With one that is wrong, it stops and says why.

## Commands

Run these in the Operations folder.

| Command | Result |
| --- | --- |
| `node server.mjs --demo` | The sample at [127.0.0.1:4350](http://127.0.0.1:4350/) |
| `node server.mjs --root /srv/site-data` | Your site |
| `node server.mjs --watch --root /srv/site-data` | Your site, with a saved summary each day |
| `node server.mjs --watch --report --root /srv/site-data` | Saves a summary now and prints the full report |
| `node server.mjs --report --root /srv/site-data` | Prints the full report, record history included |
| `node server.mjs --demo --report` | Prints the sample report |
| `npm run preview` | Writes two sample reviews to `dist`, each a single file that opens without a server |
| `npm test` | Runs the automated tests. They need no network and no site |
| `npm run test:browser` | Checks the screens in Chrome at five sizes. [Preparation](development.md#run-the-tests) |

On a Windows PC that uses the private Node.js, put this in front of the options instead of `node`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 server.mjs --open --watch
```

> [!CAUTION]
> The full report holds order details and record history. Keep it private. [What each output holds](reports.md#what-you-can-save)

## Variables

| Variable | Effect |
| --- | --- |
| `OPERATIONS_DATA_ROOT` | The site folder. On Windows it also tells Central Storage Backup to include that folder |
| `OPERATIONS_PORT` | The port, when `--port` is not given |
| `OPERATIONS_DRIVE_INTAKE` | Optional absolute path to a private Drive export. Overrides operations-drive.txt. Ignored with --demo or explicit --root |
| `CENTRAL_BACKUP_ON_START` | Set it to `0` to skip the backup setup and the backup request, for example on a test PC |

Windows user variables take effect in windows you open afterwards, so close and start Operations again. `CI=true` also skips the backup steps. Test services set that by themselves.

The backup app has [one setting of its own](backups.md#if-you-do-not-use-sales-or-workflow), for PCs that do not use Sales or Workflow.

### Addresses of the other apps

**Other apps** opens each app at its usual address on this PC. If one is somewhere else, set its variable to an HTTPS address, or to one on this PC, with no slash at the end. For example, `OPERATIONS_LEDGER_URL=https://ledger.example.com`.

The names are `OPERATIONS_` + `BARTA`, `SALES`, `DESK`, `PURCHASING`, `SHIPPING`, `LEDGER`, `SUPPORT`, `WORKFLOW`, `MAINTENANCE`, `SAFETY`, `TRAINING`, `PAYROLL` or `PORTAL` + `_URL`.

## Files and folders

**In the Operations folder**

| File | Purpose |
| --- | --- |
| `Launch.cmd` | Starts Operations and opens the page |
| `Demo.cmd` | Starts the sample |
| `Install.cmd` | Sets up or repairs the backup on Windows |
| `operations-root.txt` | The site folder for this installation. You create it. Updates leave it alone |
| `operations-drive.txt` | Optional local path to the [Drive intake](connect.md#check-a-google-drive-export) |

**In the shared site folder**

| File or folder | Written by | Operations |
| --- | --- | --- |
| `site.json` | You, once | Reads it. [All its rules](alignment/data-root.md#sitejson) |
| `outbox/desk`, `outbox/purchasing`, `outbox/shipping`, `outbox/ledger` | Each source app | Reads `manifest.json` and the files it lists. In `outbox/ledger` also `books.json` |
| `reconcile/operations-<date>-<fingerprint>.json` | Operations, only with `--watch` | Writes. Never replaces or deletes one |
| Each app's database | That app | Never opens it |

**Elsewhere on a Windows PC**

| Place | What is there |
| --- | --- |
| Browser data for `127.0.0.1:4350` | Your last view, filters and search text. Suite installations only |
| `%USERPROFILE%\Central Storage Backups\Drafts` | A copy of the same, so it survives an update or a restart |
| Your Downloads folder | Reviews you exported, named `operations-<site>-<date>` as `.csv` or `.json`. Sample ones start with `operations-sample-` |

[What gets put on the PC](install.md#what-gets-put-on-the-pc) lists the programs, tasks and shortcuts as well.

## Ports

Each app in the suite has its own, so all of them can run together.

| App | Port | Sample port |
| --- | --- | --- |
| Purchasing | 4320 | |
| Shipping & Receiving | 4340 | |
| **Operations** | **4350** | 4350 |
| Sales | 4360 | 4361 |
| Workflow | 4370 | 4371 |
| Demand Desk | 4387 | |
| Ledger, online edition | 8766 | |
| Ledger, single user | 8765 | |

Operations answers only on `127.0.0.1`. It uses no other port and needs no firewall rule.

## Exit codes

For [scripts that run `--report`](reports.md#use-a-report-in-a-script):

| Code | Meaning |
| --- | --- |
| `0` | The report was made. It can still hold items and missing feeds, so read it |
| `1` | A setting is wrong or the site folder could not be used |
| `2` | The report was made, but an app's files were rejected or configured Drive intake fell back to local feeds |

## What the page can request

| Address | Answer |
| --- | --- |
| `/` | The review |
| `/help` | The help page |
| `/api/report` | The same report the page shows, as JSON |

Everything is `GET`. The one exception is `/api/suite-drafts`, which stores your view and filters on this computer. On suite installs the page also reports whether it is idle, so an update knows when it can restart. Other programs on the same PC can read `/api/report` too. It is not a public or versioned interface, so do not build on it.

## What cannot be changed

- The [limits behind the checks](checks.md#limits-in-numbers), such as 10 days without a bill. They are part of the contract every app shares.
- The currency. Amounts are in US dollars.
- The address. It is always this computer.
- The size of the history it reads. It is always all of it.

**Next:** [security and privacy](security.md) or [development](development.md).
