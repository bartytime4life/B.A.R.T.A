# Connect the business suite

Purchasing can run alone. Add the other apps when their teams are ready. A link opens a screen. A shared site exchanges records. Test both independently.

```mermaid
flowchart LR
  S[Sales] -->|Order demand| D[Production Demand Desk]
  D -->|Material needs| P[Purchasing Manager]
  P -->|Stock and open orders| D
  P -->|Expected deliveries| R[Shipping and Receiving]
  R -->|Arrivals and returns| P
  P -->|Orders and receipts| L[Ledger]
  L -->|Bill status| P
  P -->|Published records| O[Operations]
  P -->|Open work| W[Workflow]
  P -->|Available stock| S
  style P fill:#073b48,color:#fff,stroke:#09977d,stroke-width:3px
```

Arrows show business information flows. Separate apps read published files. No app needs to write to another app’s database.

## Choose the right Demand Desk

- **Bundled** — Open **Demand Desk** in Purchasing. The `/desk/` client uses this server and workspace. An Admin or Planner loads a plan. Keep the same material IDs across plan changes.
- **Separate suite app** — The standalone Desk normally opens at port 4387. It publishes requirements through the shared site. Choose **Purchasing → Use Purchasing Manager** there to account for stock and issued orders.
- **Older connected checkout** — The optional [connector](../../connect-desk.mjs) modifies a compatible Desk checkout, using ports 3000 and 4320. Back up that checkout first. It is unnecessary for the shared-folder route. [Connector details](../../REFERENCE.md#live-production-demand-desk).

## Set up a test site

Use a **fresh copy** of the application with no database beside `server.mjs`. For an existing business, first follow [migration and recovery](Recovery.md). Production sites should use the approved site file from the suite administrator. The example below uses the fictional Prairie Test Cycles site.

```powershell
$root = Join-Path $env:LOCALAPPDATA "PurchasingPilot"
if (Test-Path -LiteralPath $root) { throw "Choose a new pilot folder" }
New-Item -ItemType Directory -Path $root | Out-Null
Copy-Item .\docs\alignment\site.example.json -Destination (Join-Path $root "site.json")
$env:PURCHASING_DATA_ROOT = $root
$env:PURCHASING_DB = ""
$env:PURCHASING_BACKUPS = ""
$env:CENTRAL_BACKUP_ON_START = "0"
$env:PORT = "4396"
node server.mjs
```

Open [the test host](http://127.0.0.1:4396/). Choose **Empty workspace**, use fictional records and match the example currency. Demo workspaces intentionally skip sharing. Unlike the in-memory tour, this pilot persists on disk. Close the terminal after stopping the server. Keep the site separate from production.

For each participating app, set its own root variable to the same full folder path in that app’s launch environment. Restart after changes. A custom `PURCHASING_DB` takes precedence and bypasses the shared root. A root without `site.json` can hold a database but does not activate exchange.

| Project | Default local port | Setup or expected result |
| --- | ---: | --- |
| [Sales](https://github.com/bartytime4life/Sales) | 4360 | Check the sales reference on a production need and verify Sales can see shared stock. |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | 4387 | `DESK_DATA_ROOT`. Use matching item IDs. Look in **Requisitions** for the requirement. |
| [Purchasing Manager](../../README.md) | 4320 | `PURCHASING_DATA_ROOT`. Check **Settings → Other apps** and the publication status. |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | 4340 | `SHIPPING_DATA_ROOT`. Compare an expected order with a dock arrival. |
| [Ledger](https://github.com/bartytime4life/Accounting) | 8766 | `LEDGER_DATA_ROOT`. Choose **Settings → Purchasing Manager → Read orders**. |
| [Operations](https://github.com/bartytime4life/Operations) | 4350 | Investigate discrepancies here. Make corrections in the originating app. |
| [Workflow](https://github.com/bartytime4life/Workflow) | 4370 | Follow a task back to its source order, request or receipt. |
| [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) | Windows panel | Check archive time and registered project path. Backup is separate from record exchange. |

### Verify one complete exchange

1. Create a fictional supplier and a matching SKU in the participating apps. Confirm a new manifest in `outbox/purchasing` and look for errors in Settings. The first live publication includes existing eligible records.
2. Publish one material need from the Desk. In **Requisitions**, check the order-by date and remaining quantity. **Create requisition** lets you review it. **Request all** groups requirements by supplier and date and rounds to ordering multiples.
3. Approve and issue the test order. Check Shipping sees it. An approved but unissued PO is shared as `pending_approval`. Verify the actual issue step.
4. Post a partial arrival in Shipping. Open **Receiving** and [match or record it once](Receiving.md). Compare the remaining PO balance and the receipt ID across apps.
5. In Ledger use **Bills → Orders**. Check the bill appears under **Invoices**. Correct or void it in Ledger. Do not pay a real vendor during a test.
6. Check Operations for mismatches and Workflow for follow-up. Mark intentional nonproduction items in Purchasing. Record the IDs and result of each check.

### When a link works but data is old

Purchasing checks the Desk, Shipping and Ledger feeds about every 15 seconds. A failed publication retries about once a minute. Files include checksums and revisions. Preserve a damaged feed for diagnosis and have its owner republish. Editing a manifest by hand can invalidate the exchange.

Supplier numbers such as `VEN-0001` identify suppliers. Shared quantities use whole units and amounts use cents. A fractional line can leave the last published version visible. Choose a smaller stocking unit before entering the order. Review Settings for skipped records.

For a custom navigation address set `PURCHASING_DESK_URL`, `PURCHASING_SHIPPING_URL`, `PURCHASING_LEDGER_URL`, `PURCHASING_SALES_URL`, `PURCHASING_OPERATIONS_URL` or `PURCHASING_WORKFLOW_URL`. Use an HTTPS origin or local HTTP origin without a trailing slash. When `PUBLIC_ORIGIN` is set, links require explicit addresses.

[Site file and layout](../alignment/data-root.md) · [Exchange format](../alignment/outbox.md) · [Troubleshooting](Help.md)
