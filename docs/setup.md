# Connecting a site

Run one Workflow process on the host that can read the published files. Each team member uses a browser. The SQLite database stays on a local disk. Keep the site folder, databases, configuration, exports and backups out of Git and web roots.

## 1. Check the existing site

Use the site you already operate. For a first installation, follow the [Operations site guide](https://github.com/bartytime4life/Operations/blob/main/docs/operating-guide.md) and [Sales connection guide](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md). Back up existing apps before changing a data root. Some settings move the expected location of the app's database.

The selected folder should have a valid `site.json` for an alignment 0.2.x site and an `outbox` directory. The four possible subfolders are `desk`, `purchasing`, `shipping` and `ledger`. Each published stream has a manifest and numbered batches. Operations verifies them. A missing stream can mean publishing has yet to start. Check the publisher before interpreting missing data.

| App | On the host | What reaches the queue |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) | `SALES_DATA_ROOT`, port 4360 | Sends confirmed lines to Desk using its own setup. Workflow follows full order references in Desk. An optional export shows confirmed or interrupted bookings. |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | `DESK_DATA_ROOT`, port 4387 | Enable exports for the correct desk. Publishes demand, material needs, shipment acknowledgments and supported returns. |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | `PURCHASING_DATA_ROOT`, port 4320 | Requests, order lines, delivery commitments and receipts. Purchasing owns stock posting. |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT`, port 4340 | Arrivals, packed units, departures and any supported returns. Use the runnable dock project with `store.mjs`. |
| [Accounting](https://github.com/bartytime4life/Accounting) | `LEDGER_DATA_ROOT`, port 8766 | Use the online edition and connect the correct company under **Settings → Purchasing Manager**. Ledger publishes linked vendor bills. Customer billing needs human verification. |
| [Operations](https://github.com/bartytime4life/Operations) | `OPERATIONS_DATA_ROOT`, port 4350 | Supplies the reader and report code. The Operations web server can stay stopped unless you want to open its dashboard. |
| Workflow | `WORKFLOW_DATA_ROOT`, port 4370 | Reads the same site and saves its own assignments, notes, dates and decisions. |

For a read-only trial, use an isolated copy of the site definition and complete outboxes. Give the trial a separate `WORKFLOW_HOME`. Do not copy live databases, attachments or credentials. Workflow needs no Desk token or publisher logins.

## 2. Start locally

Use Node 24 or later. Extract Workflow and a complete trusted copy of Operations. The [tested Operations revision](https://github.com/bartytime4life/Operations/tree/963b0aa6a29fc9d51699d5ec93e35128062023a5) includes multi-product Sales orders. If you used ZIP downloads, their folders may be called `Workflow-main` and `Operations-main`.

Run **Launch.cmd** from the Workflow folder on Windows, or open PowerShell in that folder and adjust the paths.

```powershell
$env:WORKFLOW_DATA_ROOT = 'C:\SiteData'
$env:WORKFLOW_OPERATIONS = 'C:\Apps\Operations-main'
$env:WORKFLOW_HOME = 'C:\Private\Workflow'
node server.mjs --open
```

On Linux the equivalent settings can be passed to the process.

```sh
WORKFLOW_DATA_ROOT=/srv/site-data \
WORKFLOW_OPERATIONS=/opt/apps/Operations \
WORKFLOW_HOME=/srv/workflow-private \
node server.mjs
```

1. Open [the local address](http://127.0.0.1:4370/) on the server PC. Use the numeric address. The first person to complete setup becomes the administrator. Do this before enabling a proxy.
2. Open **Connections**. Check the site name, source timestamps, published types and reconciliation coverage. A verified manifest can still be old or omit a type. Verify one known order ID against its source app.
3. Under **My account** add named accounts. Viewers can see and export the entire workspace. Operators can also change tasks. Admins can add and disable accounts. Give starting passwords privately and have users change them. Retain a second admin for recovery. A disabled account's previous changes stay in history.
4. Test an assignment with one operator and a second browser. Refresh the second view. A stale form cannot overwrite another user's work. Reopen the current task before applying changes.
5. Stop with Ctrl+C. Reuse the same paths and OS account at the next start. Shell variables last for the current session. Use the host's normal service configuration for persistent settings.

`WORKFLOW_OPERATIONS` names trusted **application code**. Its default is the sibling folder `../Operations`. The `--operations` and `--root` arguments override their environment counterparts. `WORKFLOW_HOME` defaults to `.barta-workflow` within the server user's home. Keep this directory private, on a local disk outside the site and application folders. The database is bound to the site ID. If the host reports a different site, restore the original configuration or use a separate home for the new site.

## 3. Optional Sales export

For confirmed orders awaiting a handoff and interrupted bookings, export the original order list from Sales as CSV. Use a fresh export for this site only. On the host set `WORKFLOW_SALES_CSV` to its absolute file path and restart Workflow. Replace the file after new exports and press **Refresh**. Protect it because it contains customer and pricing information.

Sales exports can be filtered. They contain no site key or guaranteed export time. Workflow can check the 13-column structure and IDs but cannot establish the business or freshness. A matching Desk reference can indicate a partial send. Check every line in Sales before trying again. The queue discards customer names, customer POs and totals from the export. Only the review stage, review flag, due date and order identification are used.

The reader accepts up to 10,000 rows, 8 MiB and 16,384 characters per cell in the original quoted UTF-8 format. It refuses missing files, links, sample-prefixed filenames, duplicate orders and malformed exports. Other published feeds stay available. Leave this setting empty by removing the variable if you only need orders already on Desk.

## 4. Optional private HTTPS

Use a private DNS name and a same-host HTTPS reverse proxy restricted to your LAN or VPN. Keep raw app ports off the public internet. The [Caddy example](Caddyfile.example) uses a local certificate authority. Use an already trusted certificate or arrange trust for that authority on each authorized device.

1. Complete local setup, stop Workflow and set `WORKFLOW_ORIGIN=https://workflow.example.internal` using the exact origin, without a trailing slash or path. Set `WORKFLOW_PORT` if another service uses 4370 and update the proxy target to match.
2. Restart Workflow and configure the proxy to preserve the original Host header and forward to the loopback listener. Serve Workflow at the root of its own origin. Avoid a shared URL prefix.
3. Set any of `WORKFLOW_SALES_URL`, `WORKFLOW_DESK_URL`, `WORKFLOW_PURCHASING_URL`, `WORKFLOW_SHIPPING_URL`, `WORKFLOW_LEDGER_URL` and `WORKFLOW_OPERATIONS_URL` only for separately authorized HTTPS origins. Local shortcuts disappear in proxy mode. These are launch links. Each companion retains its own access policy and login. Keep host-only apps on their workstation.
4. From a second device verify the certificate and sign-in screen, then sign in as a viewer. Confirm the queue opens and no editing form is available. Sign out. Check that operator changes appear after a refresh. Sessions end after eight hours or on restart.

## 5. Backup and recovery

Stop Workflow and copy the complete private home, including `workflow.sqlite`, to protected backup storage. Retain the matching site version and publisher backups through each app's backup process. To recover, stop the service, preserve a copy of its current home, restore the matching backup and restart with the original site. Check a sample task history and the feed dates. CSV files are reports and omit account and revision history.

If a feed fails verification, check the corresponding app's publication status. Wait for any active publication to finish and refresh. Never edit manifests, repair batches by hand, or assume a disappeared task has been resolved. An invalid site blocks live reads and saves. Demo mode always runs separately on port 4371.
