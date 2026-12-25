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

**Next:** [backups and updates](backup-and-updates.md).
