# How it is built

For developers, and for anyone who has to look after the app. One server, one file of records and no build step.

![Browsers talk to one Node.js server, which checks every change, saves it in one SQLite file and shares copies with the other apps](images/architecture.png)

## In short

A small Node.js server runs on the PC. It hands out the pages and answers their questions as JSON. The whole workspace, from orders to stock, is **one JSON document in one row** of an SQLite database, with a number that goes up with every change. A change is a command such as `receive`. The server checks it against the rules, saves it in one transaction and writes down who did it. Every browser asks for the number again and again, and loads the workspace when it has moved on.

The server needs nothing but Node.js 24. The pages are plain JavaScript and CSS, so what you read in this repository is exactly what runs.

## The parts

| Part | Files | What it does |
| --- | --- | --- |
| **Server** | `server.mjs` | Listens on `127.0.0.1`, and on HTTPS for a team. Hands out a short list of files and nothing else. |
| **Accounts and saving** | `api.mjs` | Sign-ins, roles, transactions, the activity record and everything that happens on a schedule. |
| **Rules** | `workflow.mjs`, and one module for each area, such as `quality.mjs` or `sourcing.mjs` | What each role may do, what may follow what, and what it leads to. |
| **Calculations** | `model.mjs`, `inventory.mjs`, `forecast.mjs`, `capacity.mjs`, `desk/planning.mjs` and others | Totals, stock, forecasts and schedules. Some are shared with the browser, so both show the same figures. |
| **Screens** | `app.mjs`, `style.css`, `assets/` | Every page, the charts and the help. No framework. |
| **Other apps** | `outbox.mjs` writes. `needs.mjs`, `arrivals.mjs`, `returns.mjs` and `bills.mjs` read | The files in the shared folder. |
| **Copies** | `snapshot.mjs`, `dataroot.mjs` | Where the records live, and the daily copies. |
| **Sample** | `sample.mjs`, `demo.mjs` | The sample company. It is built through the app's own rules, so it can't show anything the app can't do. |

[Working on Purchasing Manager](../CONTRIBUTING.md#project-map) lists every file.

## From a click to the disk

1. The browser sends a command, with the number of the workspace it last saw and the ID of the person.
2. The server refuses requests from other websites, sign-ins that have ended and files that are too large.
3. It opens a transaction, reads the workspace and compares the number. If someone else was faster, the command is refused and nothing changes.
4. The rules run. They check the role, the state of the record and the limits, then change the document.
5. What follows happens in the same step: stock and demand are worked out again, automatic requests are made, and cases in the control tower open or close.
6. The document is saved under the next number, together with an entry in the activity record and the records that the other apps should get. If anything fails on the way, all of it is undone.
7. After that, the files for the other apps are written. A problem there never undoes the change. It is shown under **Settings** and tried again.
8. The other browsers notice the new number within about 1.3 seconds and load the workspace. An open form is left alone.

If a form is refused in step 3, the browser looks at what changed. If it was some other record, it saves the form again by itself. If it was the same record, it tells the person and keeps what they typed.

## What is in the file

| Table | What it holds |
| --- | --- |
| `workspace` | The one document with all purchasing records, and its number |
| `users`, `sessions` | Accounts with a scrypt hash of the password, and who is signed in |
| `audit` | Who did what, and when |
| `evidence` | Uploaded certificates and other documents |
| `outbox_record`, `outbox_file` | What was shared with the other apps, so that a lost file can be written again |
| `supplier_events` | Messages to suppliers that wait to be passed on, if that is turned on |

SQLite writes ahead to a second file, so a crash or a power cut leaves the last complete change. A daily copy is made with SQLite's own `VACUUM INTO`, loses its sign-ins and has to pass an integrity check before it counts.

## What happens by itself

| How often | What |
| --- | --- |
| Every 1.3 seconds | Each open page asks whether the workspace has moved on. |
| Every 15 seconds | Files from the other apps are read. One place that an Admin asked to watch is checked, if its last check is 15 minutes old. |
| Every minute | Files that could not be shared or copied are tried again. |
| Every hour | Today's copy is refreshed if something changed. Exchange rates are fetched, if that is turned on. |
| Once a day | Stock, expiry dates, reminders and supplier risk are worked out again. |

## Working with the other apps

No app opens another one's records. Each adds files to its own folder in `outbox` and never changes one that it has written. A `manifest.json` lists them with their size and checksum. This app checks all of that before it uses a single line, and keeps the last good figures if something is off.

The rules are a contract in [docs/alignment](alignment/README.md). Every app that shares records keeps the same copy of it, and a test fails if a file no longer matches its checksum. [Shared files in detail](reference/shared-files.md) describes what this app writes and reads.

## Why it is built like this

| Choice | What it gives | What it costs |
| --- | --- | --- |
| One document for everything | Every rule sees the whole picture, so an order, its budget and its contract can't disagree. A copy is one file. | The whole document is read and written for each change. That is fine for one team, and wrong for hundreds of users. |
| No packages on the server | Nothing to keep up to date, and no stranger's code near your records. | A few things are written by hand that a library would bring. |
| No build step | You can read and check exactly what runs. | No type checker or bundler finds mistakes for you, so the tests have to. |
| Commands instead of edited fields | Every change has a name, a rule and an entry in the activity record. | A new feature starts with a new command. |
| Files instead of calls between apps | Apps can be closed, updated or missing without stopping the others. | News from another app takes a few seconds. |

To give you an idea of the size: the [sample company](help/install.md#try-the-sample-company-first), with about 350 orders and 1,700 stock movements in a year, is 1.6 MB as a document, and saving a change took about a tenth of a second when we measured it.

## Security in the code

- The server answers only to its own address, so a page on the internet can't trick a browser into talking to it.
- Every command checks the role on the server. The screens hide what you may not do, but nothing relies on that.
- A supplier's view is put together separately from the rest and holds only that supplier's issued orders.
- Pages load nothing from other sites. The browser is told to refuse it.
- [Security and privacy](help/security.md) has the whole list, with the known limits.

## Where to start reading

1. `apply` in `workflow.mjs`, where every command is checked and carried out.
2. The end of `api.mjs`, where a command becomes a saved change.
3. `render` in `app.mjs`, where the pages are drawn.
4. `verify.mjs`, which walks through the rules one by one. It doubles as a description of what must stay true.
