# Operations

A shift lead can start with a shortage or disputed bill and follow it back to the sale, material requirement, order and delivery. Operations reads the four apps’ published files on one computer. The team makes corrections and approvals in the app that owns each record.

**Node.js 24+** · **No package installation** · **Windows and Linux** · **Local use**

## Try the sample

[Download the source ZIP](https://github.com/bartytime4life/Operations/archive/refs/heads/main.zip), extract it, and double-click **Launch.cmd** on Windows. Or open a terminal in the extracted folder and run the following command.

```sh
node server.mjs --demo
```

Open [Operations on this computer](http://127.0.0.1:4350/). Stop it with Ctrl+C. Without a configured root the dashboard opens the same clearly labeled sample. To create a portable demo that needs no server, run `npm run preview` and open `dist/Operations-Demo.html`. It always uses fictional records.

### A two-minute review

1. In **Overview**, select **Bill needs a three-way review**. For PO-4002, Purchasing ordered 48 wheels at $87. The dock recorded 36. Purchasing posted 36. Ledger shows 42 billed at $98. Check the six units and the price before deciding what to do.
2. Open the order line, then **MR-1002**. Its history shows that the planner revised the need from 48 to 60 after ordering. The extra need and the bill discrepancy are separate questions.
3. Open **Dock arrivals**. AV-5003 has no published receipt link. Check for an existing receipt in Shipping and Purchasing before recording another.
4. In **Outbound**, open **DS-2002**. Of 30 units sold, 10 have shipped and 2 are packed. Demand Desk already counts 6 of those 10. That leaves 18 to pack.
5. Search for **SH-8004** in **Outbound**. Open the sale, then the billing reminder. Shipping cancelled a departure. Check the original shipment and any credits in Ledger before shipping or billing again.
6. Open **Returns**. Search **SH-8005** to compare a two-bike return acknowledged by Desk with one still awaiting review. Open **SH-8006** under vendor returns to trace two racks back to their original order.
7. Search for **SO-1002** in **Outbound**, **Orders** or the queue. Open DS-2002 and select the Sales order to see both of its lines, the purchases behind them and the findings on linked records.
8. In **Orders**, search **PAY-9001**. Open PO-4001 and look under **Correction history** for the voided payment. Select VI-7001 to see the original $672 payment and its replacement, PAY-0001. Only one counts.
9. Open **Checks & feeds** for the inputs and limits behind each check. Export the filtered queue as CSV or all current findings and coverage as JSON. Keep exports private.

For a second shift, run `npm run preview` and open `dist/Operations-Pickup-Review.html`. Search for **SH-8003** to investigate a sale reduced after packing, then **SH-8006** for a cancelled vendor return. Follow the order to compare the original shipment with the cancellation. Both examples work offline.

## Connect an existing site

Use the local folder that already contains `site.json` and `outbox`. Point Operations there without moving any app databases. Never put the site data in this repository.

To configure only this installation, save the absolute site folder path as a single line in `operations-root.txt` beside `server.mjs`. Git ignores that file. This setting applies to the launcher and reports without changing other apps or Central's backup settings. Back up the site separately until it is part of Central's shared site backup. An explicit `--root` takes priority over `OPERATIONS_DATA_ROOT`, which takes priority over the file. Use `--demo` for sample data.

```powershell
# Windows PowerShell — substitute the actual existing folder.
$env:OPERATIONS_DATA_ROOT = 'C:\SiteData'
node server.mjs
```

```sh
# Linux — substitute the actual existing folder.
node server.mjs --root /srv/site-data
```

Select **Refresh** after a source app publishes. Operations rejects an invalid configured folder instead of falling back to the sample. For first-time setup, use the [site example](docs/alignment/site.example.json) and follow [the connection guide](docs/operating-guide.md) before changing any producer settings.

| App | Shared folder setting | Records to expect |
| --- | --- | --- |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | `DESK_DATA_ROOT` | Sales, forecasts, net material requirements and acknowledged returns |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | `PURCHASING_DATA_ROOT` | Vendors, items, stock by bin, requests, purchase orders, receipts |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT` | Arrivals and shipments. Customer and vendor returns require a producer that publishes the 0.2.3 return links. |
| [Ledger / Accounting](https://github.com/bartytime4life/Accounting) | `LEDGER_DATA_ROOT` | Order-linked vendor bills, their payment status and each recorded payment. Customer sharing is optional on supporting versions. |

### Work with Sales

[Sales](https://github.com/bartytime4life/Sales) has no outbox. It sends each confirmed order line to Demand Desk, and Desk publishes the line with the Sales order number. Operations reads that number, so searching for `SO-1001` finds the sale, its shipments, the purchases behind it and any findings on them. Order references typed in Desk or sent by another POS are not shown. In return, Sales shows the finding count from the latest summary in `reconcile`. Run Operations with `--watch` to keep it current. To set up all six apps, follow [the Sales companion guide](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md).

### Work with Workflow

[Workflow](https://github.com/bartytime4life/Workflow) turns the shared records into a task list for the team. It reads the summary Operations saves in `reconcile` and lists the findings as tasks. It also bundles a copy of the Operations reader and quantity rules, so after a change under `src` or `docs/alignment`, update that copy and run Workflow's tests.

```mermaid
flowchart TD
  S0[Sales] -->|Confirmed order lines| D
  D[Demand Desk] -->|Sales and requirements| R[Verified outboxes]
  P[Purchasing] -->|Orders and receipts| R
  S[Shipping] -->|Dock and dispatch| R
  L[Ledger] -->|Linked bills and payments| R
  R --> Q[Operations review]
  Q --> A[Trace an order]
  Q --> B[Investigate a finding]
  Q --> C[Export a report]
  Q -->|Saved summary| S0
  Q -->|Saved summary| W[Workflow]
```

## Reports and tests

| Command | Result |
| --- | --- |
| `npm test` | Node tests including a replay of the four apps’ synthetic outboxes, no network or live site required |
| `npm run test:browser` | Chrome checks at five screen sizes after `npm ci --ignore-scripts` and `npm run preview`. Requires local Google Chrome. |
| `node server.mjs --demo --report` | Print the sample report as JSON |
| `node server.mjs --report --root /srv/site-data` | Print a detailed local snapshot including operational record history |
| `node server.mjs --watch --root /srv/site-data` | Serve the dashboard and save a summary after 02:00 site time while running |
| `node server.mjs --watch --report --root /srv/site-data` | Save a summary now and print the detailed report |

The default server is loopback-only. It has no sign-in, so use it on a trusted workstation. Anyone with local access may be able to read the review. The server never edits stock, orders, shipments, approvals or books. Only `--watch` writes summaries to the site's `reconcile` folder.

[Four-app verification](docs/verification.md) · [Operating guide and rule coverage](docs/operating-guide.md) · [Shared file contract](docs/alignment/README.md) · [Reconciliation definitions](docs/alignment/reconciliation.json)

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. Normal server startup requests a backup, including the sample fallback. Explicit --demo and report-only runs skip this step.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
