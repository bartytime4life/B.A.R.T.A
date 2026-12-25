# Settings

Sales runs without any settings. Add these when you connect the other apps or share Sales with the team. Each is an environment variable for the account that runs Sales. Restart Sales after a change.

**Windows.** Search Start for **Edit environment variables for your account** and add them under **User variables**. Settings typed into a PowerShell window last only for that window, and the backup task cannot see them.

**Linux.** Put them in the service's environment file, as in the [systemd example](install.md#install-sales-on-linux).

## Storage

| Setting | Default | Use |
| --- | --- | --- |
| `SALES_HOME` | `.sales` in your user folder, or the [older folder](backup.md) if you already have one | A private folder on a local disk for the database. Full path. Set it before the first start |
| `SALES_DATA_ROOT` | Not set | The shared site folder. Full path, on a local disk, outside synced folders. The database remembers the first site it connects to |

## Demand Desk

| Setting | Default | Use |
| --- | --- | --- |
| `SALES_DESK_ID` | Not set | The ID of the desk that receives orders. **Send to Desk** stays off without it |
| `DESK_POS_TOKEN` | Not set | A private password shared by Sales and Demand Desk. Required with `SALES_DESK_ID` |
| `SALES_DESK_PORT` | `4387` | Demand Desk's port, if you changed it |

Never put the token in a script, a web address or Git.

## Ask AI

| Setting | Default | Use |
| --- | --- | --- |
| `SUITE_QWEN_MODEL` | The first supported model it finds | The local model for [Ask AI](assistant.md), or `off` |

## Address and HTTPS

| Setting | Default | Use |
| --- | --- | --- |
| `SALES_PORT` | `4360` | The port Sales listens on. The demo always uses 4361 |
| `SALES_ORIGIN` | Not set | The exact HTTPS address people use, such as `https://sales.example.internal`. No slash at the end. Create the first manager before you set it |
| `SALES_BIND` | `127.0.0.1` | Only for direct HTTPS. A private IPv4 address of the host |
| `SALES_CERT`, `SALES_KEY` | Not set | Only for direct HTTPS. Paths to the full certificate chain and key in PEM format |

There are two ways to share Sales. [HTTPS through Caddy](companions.md#same-host-https-with-caddy) needs only `SALES_ORIGIN` and is the one to pick if you run several apps. [Direct HTTPS](companions.md#direct-https-without-a-proxy) needs all four.

## Launch links

Optional buttons on the **Connections** page. Each needs an HTTPS address without a path.

`SALES_PURCHASING_URL` · `SALES_SHIPPING_URL` · `SALES_LEDGER_URL` · `SALES_WORKFLOW_URL` · `SALES_DESK_URL` · `SALES_OPERATIONS_URL`

Without `SALES_ORIGIN`, the links point to each app's usual port on the same computer. Leave Desk and Operations unset for colleagues on other devices, because those two open only on the host.

## Backup

| Setting | Default | Use |
| --- | --- | --- |
| `CENTRAL_BACKUP_ON_START` | On, for Windows | Set to `0` on test machines to skip backup setup and startup backups |

## Commands

| Command | Does |
| --- | --- |
| `Launch.cmd` or `node server.mjs` | Starts Sales. Add `--open` to the second to open the browser |
| `Demo.cmd` or `node server.mjs --demo` | Starts the demo |
| `Check-Setup.cmd` or `node scripts/check-site.mjs` | [Checks the settings](companions.md#check-the-sales-host) without changing anything |
| `Install.cmd` | Windows. Sets up or repairs Central Storage Backup |
