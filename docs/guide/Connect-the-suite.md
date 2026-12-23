# Connect the suite

[Field guide](Home.md) / Site administration · [Troubleshooting](Troubleshooting.md)

Four applications publish files. Operations reads those files when you request a report. Sales supplies order references through Demand Desk. Workflow consumes the saved review. Central protects data independently of those handoffs.

![Four apps publish into local outboxes. Operations verifies records, displays findings and optionally saves summaries.](../images/suite.svg)

## Before changing paths

**Existing business** — verify a backup and a test restore. Locate each running service's actual database and any older overrides such as `DESK_DB`, `PURCHASING_DB`, `SHIPPING_DB` and `LEDGER_DATA`. A specific override can win over the shared root or bypass publishing. Stop writers before migration. Use the owning app's supported migration procedure and verify identities, counts and history before cutover. Retain the original until recovery is proven.

**New business** — choose a private, local folder outside the repositories, network shares and automatic sync folders. Copy [the example](../alignment/site.example.json) to `site.json` there, replace the sample ID and name, confirm USD and the correct IANA time zone, and create `outbox`. Use a stable lowercase ID. Confirm the same business, settings and supported contract versions across the apps. See the [directory specification](../alignment/data-root.md).

```text
SiteData/
  site.json
  outbox/
    desk/          manifest.json + published batches
    purchasing/    manifest.json + published batches
    shipping/      manifest.json + published batches
    ledger/        manifest.json + published batches
  reconcile/       optional review summaries
```

The tree shows the exchange surface. Databases and attachments stay under the owning apps' control. Never create artificial manifests to turn an indicator green.

## Set each app's root

Use the same absolute path for every row. For a trial in PowerShell, set a variable in the shell that launches that app, for example `$env:SHIPPING_DATA_ROOT = 'C:\SiteData'`. For a persistent Windows installation, set the variables for the account that runs the apps, then reopen the launchers and restart their processes. A second browser tab cannot change a running server's environment.

| Publisher and default local address | Setting | Verify in Operations |
| --- | --- | --- |
| [Demand Desk](https://github.com/bartytime4life/production-demand-desk) · [4387](http://127.0.0.1:4387/operations.html) | `DESK_DATA_ROOT` | A sale or current material need |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) · [4320](http://127.0.0.1:4320/) | `PURCHASING_DATA_ROOT` | A purchase order and posted receipt |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) · [4340](http://127.0.0.1:4340/) | `SHIPPING_DATA_ROOT` | A dock arrival or departure |
| [Ledger](https://github.com/bartytime4life/Accounting) · [8766](http://127.0.0.1:8766/) | `LEDGER_DATA_ROOT` | An order-linked vendor bill or payment |
| [Operations](https://github.com/bartytime4life/Operations) · [4350](http://127.0.0.1:4350/) | `OPERATIONS_DATA_ROOT` | Correct site and four source cards |

Local addresses work only on the host while the corresponding server is running. Ports can be overridden.

## Enable publishing

1. **Purchasing** · For a new site, create the first administrator on the host, confirm company and approval rules, choose **Empty workspace** and submit **Create workspace**. A demo workspace does not publish. Check Settings for export failures. Preserve an existing workspace instead of initializing a second one.
2. **Desk** · Check the active monitor's database, currency, time zone and planning Monday. As site admin enable **Export files** for the intended desk. Confirm that its publisher reports no waiting batches or errors.
3. **Shipping** · Confirm its site matches Purchasing. Create the first administrator for a new installation. Check published arrivals and departures separately. A valid empty manifest may exist before an administrator or shipment does.
4. **Ledger** · Open the online edition. On Windows use `Launch.cmd online` from Accounting. The standalone books on port 8765 are separate. Sign in or create the owner account, then add or select the correct company. Confirm that it is listed before linking. In **Settings → Purchasing Manager**, choose **Read orders**. For multiple companies, the server operator selects exactly one in the Accounting folder using the online server's environment and Python runtime.

```powershell
.\.venv\Scripts\python.exe src\online.py connect-purchasing "Exact company name"
```

This command changes which company can see the shared orders. Confirm its identity and current assignment before running. Use the company code if names repeat. Customer sharing with Shipping is separate and optional. Do not enable it just to see vendor bills.

## Prove the connection

- [ ] The dashboard shows the intended business and no **Sample data** badge.
- [ ] **Checks & feeds** shows four **Verified** cards. Compare counts and the latest published evidence with each source.
- [ ] For populated feeds, follow a known line from need to purchase order, arrival, receipt, bill and payment. Confirm a correction’s latest revision after **Refresh**.
- [ ] For empty feeds, document **transport verified, transactions untested**. Run the fictional replay separately. Never post invented orders into live books.
- [ ] Confirm a verified [Central backup](Backups-and-drafts.md) and a restore into an isolated folder.

## Sales, Workflow and Central

[Sales](https://github.com/bartytime4life/Sales) submits confirmed lines to Desk. Search for a number such as `SO-1002` after Desk publishes it. A quote or an unaccepted line will not appear. [Workflow](https://github.com/bartytime4life/Workflow) can list findings from saved summaries as tasks. Sales can display their count. Use [watch mode](Metrics-and-reports.md) if these handoffs are needed. See [Sales companion setup](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md).

[Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) manages backups and optional draft recovery. A working Drive connection cannot supply a missing outbox. For sites that have the four publishers but no provisioned Sales or Workflow homes, see [four-publisher backups](Backups-and-drafts.md).
