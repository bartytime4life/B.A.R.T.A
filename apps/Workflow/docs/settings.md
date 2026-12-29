# Settings

Workflow works without any settings. You need them to connect the other apps, to share Workflow with the team, or to keep its data somewhere else. Each one is an environment variable, read when Workflow starts.

**On this page:** [Make a setting stick](#make-a-setting-stick) · [Connect the other apps](#connect-the-other-apps) · [Share it with the team](#share-it-with-the-team) · [Links to the other apps](#links-to-the-other-apps) · [Where the data is kept](#where-the-data-is-kept) · [The local assistant](#the-local-assistant) · [What cannot be changed](#what-cannot-be-changed)

## Make a setting stick

### Windows

Search the Start menu for **Edit environment variables for your account**. Under **User variables**, select **New**, enter the name and the value, and choose **OK**.

Or use PowerShell:

```powershell
# Save a setting
[Environment]::SetEnvironmentVariable('WORKFLOW_DATA_ROOT', 'C:\SiteData', 'User')

# Show the settings you have
[Environment]::GetEnvironmentVariables('User').GetEnumerator() | Where-Object Name -like 'WORKFLOW_*'

# Remove a setting
[Environment]::SetEnvironmentVariable('WORKFLOW_DATA_ROOT', [NullString]::Value, 'User')
```

Then [stop Workflow](uninstall.md#stop-workflow) and start it again. The restart after an automatic update keeps the old settings, so do this yourself.

> [!WARNING]
> A setting made with `$env:NAME = 'value'` only lasts until you close that window, and the daily backup cannot see it. Use it for a quick test, never for `WORKFLOW_DATA_ROOT` or `WORKFLOW_HOME` on a computer you rely on.

### Linux

Add one `Environment=` line for each setting to [the service file](install.md#start-it-with-the-computer), below `[Service]`:

```ini
Environment=WORKFLOW_DATA_ROOT=/srv/site-data
Environment=WORKFLOW_ORIGIN=https://work.example.internal
```

Then restart it:

```sh
systemctl --user daemon-reload
systemctl --user restart workflow
```

Without a service, put the setting in front of the command: `WORKFLOW_DATA_ROOT=/srv/site-data node server.mjs`.

## Connect the other apps

| Setting | Usual value | What it does |
| --- | --- | --- |
| `WORKFLOW_DATA_ROOT` | Not set | The full path of the shared site folder. Without it, Workflow only has the tasks you type in |
| `WORKFLOW_SALES_CSV` | Not set | The full path of an order list exported from Sales. It needs `WORKFLOW_DATA_ROOT` as well. Only for an older Sales that does not share its own list. See [add a Sales export](setup.md#add-a-sales-export) |

On Windows, **Connect the apps** in the Start menu [saves `WORKFLOW_DATA_ROOT` for you](setup.md#on-windows-with-one-shortcut), together with the matching setting of every other app.

The first site you connect is saved in Workflow’s database. If the setting later points at another site, Workflow refuses to start, so two businesses never mix.

Maintenance, Compliance & Safety, and Training do not use the folder. They have [settings of their own](setup.md#let-other-apps-send-tasks) for sending tasks to Workflow.

## Share it with the team

| Setting | Usual value | What it does |
| --- | --- | --- |
| `WORKFLOW_ORIGIN` | Not set | The address people type, such as `https://work.example.internal`. It has to start with `https://` and must not end with a slash |
| `WORKFLOW_PORT` | `4370` | The port Workflow listens on. The sample always uses 4371 |
| `WORKFLOW_BIND` | `127.0.0.1` | The server’s private IPv4 address, only when Workflow serves HTTPS itself |
| `WORKFLOW_CERT` | Not set | The certificate chain for that, as a PEM file |
| `WORKFLOW_KEY` | Not set | Its private key, as a PEM file |

- Create the first manager before you set `WORKFLOW_ORIGIN`.
- Behind Caddy, set only `WORKFLOW_ORIGIN`. Leave the last three out.
- Without Caddy, set all of them, and include the port in the address: `https://work.example.internal:4370`.
- Workflow refuses public addresses. It accepts `10.x.x.x`, `172.16.x.x` to `172.31.x.x` and `192.168.x.x`.

[Share it with the team](setup.md#share-it-with-the-team) has the steps in order.

## Links to the other apps

These decide where the **Open** links lead. Without `WORKFLOW_ORIGIN`, they lead to the usual address on the same computer. With it, only the links you set here are shown, because other computers cannot open the usual ones.

| Setting | App | Usual address on the same computer |
| --- | --- | --- |
| `WORKFLOW_SALES_URL` | Sales | `http://127.0.0.1:4360` |
| `WORKFLOW_DESK_URL` | Production Demand Desk | `http://127.0.0.1:4387` |
| `WORKFLOW_PURCHASING_URL` | Purchasing Manager | `http://127.0.0.1:4320` |
| `WORKFLOW_SHIPPING_URL` | Shipping & Receiving | `http://127.0.0.1:4340` |
| `WORKFLOW_LEDGER_URL` | Ledger | `http://127.0.0.1:8766` |
| `WORKFLOW_OPERATIONS_URL` | Operations | `http://127.0.0.1:4350` |
| `WORKFLOW_MAINTENANCE_URL` | Maintenance | `http://127.0.0.1:4388` |
| `WORKFLOW_SAFETY_URL` | Compliance & Safety | `http://127.0.0.1:4410` |
| `WORKFLOW_TRAINING_URL` | Continuing Education & Training | `http://127.0.0.1:4400` |
| `WORKFLOW_PAYROLL_URL` | Payroll | `http://127.0.0.1:4420` |
| `WORKFLOW_PORTAL_URL` | Employee Portal | `http://127.0.0.1:4430` |
| `WORKFLOW_BARTA_URL` | B.A.R.T.A, the page that starts every app | `http://127.0.0.1:4300` |

A value has to be an HTTPS address without a path or a slash at the end.

## Where the data is kept

| Setting | Usual value | What it does |
| --- | --- | --- |
| `WORKFLOW_HOME` | `.workflow` in your user folder | The folder with Workflow’s own database: accounts, tasks, notes and history |
| `CENTRAL_BACKUP_ON_START` | Not set | Set it to `0` to stop Workflow from asking for a backup each time it starts. It also stops Workflow and **Install.cmd** from setting the backup up |

Keep `WORKFLOW_HOME` on a local disk. It must be outside the program folder, the shared site folder and any folder that OneDrive, Dropbox or Google Drive syncs. To move an existing folder, stop Workflow, move it, change the setting and start Workflow again.

> [!CAUTION]
> `CENTRAL_BACKUP_ON_START` applies to every app in the suite that runs under your account, not only to Workflow. The daily backup task keeps running if it is already set up.

## The local assistant

| Setting | Usual value | What it does |
| --- | --- | --- |
| `SUITE_QWEN_MODEL` | `qwen4:latest` | The model behind [Ask Qwen](setup.md#set-up-ask-qwen). Use `qwen2.5-coder:latest` for a smaller one, or `off` to switch the assistant off. Anything else is refused |

This setting counts for every app in the suite that runs under your account. Restart each one after a change. When the assistant is off, its button stays on the page and says so.

## What cannot be changed

| What | Value |
| --- | --- |
| Checking the shared files | Every 5 minutes, when someone opens a page, and on **Refresh** |
| Updating an open page | Every minute |
| Staying signed in | 8 hours, or until Workflow restarts |
| Wrong passwords | 8 tries a minute for one name, 50 a minute in total |
| Finished tasks shown | The latest 200. Older ones stay in the database |
| Note length | 1,200 characters |
| Password length | 12 to 256 characters |
| Ask Qwen | One question at a time, up to 3 minutes for an answer. 800 characters for the question and 2,400 for the excerpt |

## Templates, signatures and email

In **Paperwork**, a manager can create, edit or delete a plain-text template. Insert fields with the buttons under the editor. For example, a shipping confirmation could read "Please confirm shipment {{refs}} for sale {{sales}}. {{outcome}}". Up to 100 templates are supported, each with up to 6,000 characters. Missing fields display as (none). Check the completed document before signing. Submitted copies keep their original wording after a template changes.

The assignee or a manager selects a template on the task and submits the review sheet. Managers sign by typing a name and accepting the signing statement. Workflow saves the account, time, typed name, statement and a SHA-256 digest of the submission. All Workflow users can read the internal sheet. Use **Print / Save PDF** for an internal copy, which includes review details.

### Optional email

Set these environment variables for the Workflow server and restart it. Use a dedicated sending account. Keep its password outside shared files and source control. The demo always has mail turned off.

| Setting | Value |
| --- | --- |
| `WORKFLOW_MAIL_HOST` | SMTP server hostname. Leave unset to disable email |
| `WORKFLOW_MAIL_PORT` | 465 for implicit TLS (default) or 587 for STARTTLS |
| `WORKFLOW_MAIL_USER` and `WORKFLOW_MAIL_PASSWORD` | SMTP credentials |
| `WORKFLOW_MAIL_FROM` | Approved sender address |
| `WORKFLOW_MAIL_RECIPIENTS` | JSON mapping lowercase Workflow logins to addresses, for example `{"alex":"alex@example.test","sam":"sam@example.test"}` |
| `WORKFLOW_PYTHON` | Python 3.11+ executable for SMTP. Defaults to python.exe on Windows and python3 elsewhere |
| `WORKFLOW_EXTERNAL_SIGNING` | Set to 1 to allow managers to send signing links. Requires SMTP and `WORKFLOW_ORIGIN` |

Mapped active managers receive review requests. The mapped submitter receives decisions and external signature receipts. Notifications contain the sheet number and status. Workflow queues them in its database and retries failed deliveries up to five total attempts. Check **Paperwork** for mapped users, queue counts and manual retry. An unmapped account receives no notification. A restart or restore after delivery can repeat a message.

### Invite a signer

From a signed custom sheet, check the document name and filled text, enter one email address, confirm sharing and send. Only those fields and the sheet number are available through the link. Any internal details you inserted into the template will be visible. The recipient needs access to the configured HTTPS address through your private network or VPN. Keep Workflow off the public internet.

Anyone holding the link can sign once within 72 hours. The link identifies access to an invitation. It does not establish a person's legal identity. Workflow records the invited address, typed name, consent, timestamp and document digest. This is a typed electronic signature without a certificate or independent identity check. The invitation is sent immediately. If delivery fails, send a new invitation. Reissuing replaces the previous link. **Revoke link** cancels an outstanding invitation. Signed copies cannot be invited again.

Before upgrading, back up Workflow. On startup it adds nullable columns to the events table. Templates, invitations and the queue use the existing settings table. After a restore, check for outstanding invitations and queued messages before enabling mail. To roll back, stop Workflow and restore the previous application and matching database backup. Retain a copy of newer records first.

**Next:** [backups and updates](backup-and-updates.md).

## Local equipment feed

`WORKFLOW_PULSE` is optional. Set it only for a trusted local Maintenance SQLite desk on the same host. Grant the Workflow process read-only access to that database. This grants the host process access to sensitive records. Use a dedicated service account and restrict access to the host. Never point it at a network share, backup copy or uploaded file.

Example value with fictional identifiers

```json
{"path":"/srv/example/desk.sqlite","source":"maintenance-site-id","site":"workflow-site-id","assets":{"HP-01":"SLN-A"}}
```

Use the Maintenance state site ID for source and Workflow site ID for site. Map each reported asset to a distinct machine in the planning file. Verify both IDs independently. A different existing Maintenance Workflow binding blocks the connection. Restart after changes. Only managers can read the projection. Disable the reader by removing the setting and restarting. No credentials belong in this value.

## Supplier ETA planning

Set `WORKFLOW_SUPPLY` to `1` and restart Workflow to allow managers to record revised arrivals in Workflow. Default is off. Independent of Maintenance. Use a trusted local workspace with verified Purchasing publications. Confirm every inbound lot in a future twin file against the latest issued or partially received PO. Include the PO ID in `po`, numeric `line` and `rev`, vendor ID in `vendor`, item ID in `part`, and exact `unit`. Total confirmed quantity per line must fit ordered quantity less receipts. Use the same item IDs for component demand. The planned minute remains the earliest usable time. A revised ETA may defer that time, never release stock early.

Open Orders → Operations Pulse, load the snapshot and expand Review supplier ETAs. Choose a line, enter an arrival in UTC and confirm. Correct it with another notice or withdraw it to return to the file plan. Check physical availability and update the snapshot after receipt. A past ETA alone never establishes receipt. Recheck supplier evidence after restoring an older database. Keep exported reviews private because they contain manager names and planning data.

## Reviewed crew planning

Set `WORKFLOW_CREW_POLICY` to the absolute path of a private JSON policy on the Workflow host. Restart Workflow and use Executive → Production → Check crew and lot. Omit this setting to retain the original manager-recorded single-operator pilot. A blank or unreadable setting blocks new managed assignments. Do not change modes mid-run.

Use only a trusted local Training database with read-only permissions. Keep the policy, personnel mappings and database outside the repository, published folders and backups exposed to other users. The Workflow host needs access to sensitive records. Restrict this option to approved hosts and test with isolated workspaces first. Review role courses, the full shift window, equipment release, restrictions and stock independently. Reservations and consumption are local projections. No stock or payroll transactions are posted. The policy contract and synthetic examples are in the Workflow source guide at docs/research/crew-planning.md.

## Order recovery pilot

`WORKFLOW_ORDER_RECOVERY` defaults off. In an isolated synthetic workspace only, set it to `1` and restart to allow managers to transfer reviewed order evidence to the adjacent Operations module. No background delivery. Workflow home must be private. Include both workflow.sqlite and operations-reviews.sqlite in a matched recovery copy. See [Order recovery](research/order-recovery.md) before testing. Do not enable on a live workspace.

## Optional display experiment

Set `WORKFLOW_REPORT_AHEAD` to `1` only in a test installation to prepare an Operations report during the last half-second of a busy Workflow display cache. This uses an extra worker and may increase memory and disk reads. The owner reads the source again before using any result. Manual refresh and business actions still follow the full verification path. Leave this setting unset for ordinary operation.

Set `WORKFLOW_ADAPTIVE_OBSERVER` to `1` in a test installation to enable an adaptive budget when a manager explicitly starts observation at five seconds. Under backlog this permits an interval as short as 1.5 seconds. CPU, free memory, timer delay and recent display processing time can reduce the batch allowance. The policy returned in the manager observer status estimates deadline risk. It cannot guarantee an hourly audit. The 15- and 60-second choices remain fixed. Unset both experimental settings and restart to return to the normal path.

Set `WORKFLOW_COMPACT_OBSERVER` to `1` in a test installation to keep new publisher monitor histories in a smaller table of their own. Workflow versions from before this table refuse to open a database that has it, so going back to one would need the backup from before the change. While it is unset, new histories stay in the older layout. A history that already uses the table keeps using it.
