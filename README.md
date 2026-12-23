# Sales

Create a quote, confirm the order and follow it from production planning to the shipping dock. Sales runs on one Windows or Linux host. Team members use a browser on that computer, the local network or a private HTTPS site.

**Node.js 24** · **No runtime packages to install** · **One SQLite database per site** · **USD**

[Download Sales](https://github.com/bartytime4life/Sales/archive/refs/heads/main.zip) · [Connect the apps](docs/companions.md) · [Check the host](docs/companions.md#check-the-sales-host) · [Private HTTPS setup](#share-sales-with-the-team) · [Run the integration test](#verify-the-workflow)

## Try it in two minutes

1. Extract the ZIP and double-click **Demo.cmd** on Windows or run `node server.mjs --demo`. Open [the sample workspace](http://127.0.0.1:4361/).
2. Open **SO-1008**. Compare the ten units ordered with the four dispatched. Scroll down to the Demand Desk and Shipping records. Both can refer to the same four units. Under **Materials & purchasing**, follow the wheel requirement to the issued purchase order.
3. Search for **AV-0001**. Open **SO-1004** and scroll down to **Customer returns**. Two units left the dock and one came back damaged. Desk counts one fulfilled, leaving eleven of twelve outstanding.
4. Open **Customers**, choose **New quote** and enter a finished product, due date, quantity and unit price. Save it, print it or save as PDF, then select **Confirm order**. Use **Revise** if the buyer makes a change.
5. Filter the order list, search by customer or PO and export the matching rows as CSV. Stop the server with Ctrl+C.

The sample uses fictional records in memory. It ignores real connections and cannot send orders.

## Start a real workspace

1. On the server PC, run **Launch.cmd** or `node server.mjs` and open [Sales](http://127.0.0.1:4360/). Use this numeric address for local setup.
2. Create the first manager account. Under **Team**, add named users. Managers manage accounts and orders. Sales staff can quote, confirm and send. Viewers can read and export. All three can see the connected customer names, addresses and inventory. Select your username to change your password.
3. Create your first quote. Prices are USD per whole unit before tax and freight. Internal notes stay off the printout and the CSV. **Confirm order** records a booking in Sales. **Send to Desk** is a separate action, available only after the connection is configured.
4. For shared use, finish the steps below. Run one copy on the host. Keep the same operating system account or set the same `SALES_HOME` each time.

The local database is `.barta-sales/sales.sqlite` in the server user's home directory by default. Set `SALES_HOME` to a dedicated absolute directory on a local disk **before first launch** to move it. Keep it private and outside the repository, web root, synced folders and network shares. To back up, stop Sales and copy the whole directory. Restore it with the matching site and Desk records. A CSV export is a report, not a restorable database.

## Connect the order workflow

| App | How Sales works with it |
| --- | --- |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | Books each confirmed line through the authenticated POS endpoint on the same host. Matches published demand signals by Sales reference and product. |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | Shows available component stock by SKU and traces material needs to requisitions and purchase orders. Desk computes net requirements. Purchasing owns requests, approvals and receipts. |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | Use the runnable dock with `store.mjs`. Sales traces dispatches, tracking, physical returns and the return decisions published by Desk. |
| [Accounting](https://github.com/bartytime4life/Accounting) | Select a shared Ledger customer and shipping address. Ledger matches shipped units to Desk prices for human invoice review. No invoice or payment is posted by Sales. |
| [Operations](https://github.com/bartytime4life/Operations) | Reconciles the apps' published records. Sales reads the latest dated summary in `reconcile` when available. Start Operations with `--watch --report` to save one now. |
| [Workflow](https://github.com/bartytime4life/Workflow) (optional) | Open a sent order and choose **Copy reference**. After Desk publishes, paste the full reference into **Order progress** in Workflow to find the related tasks. |

Follow [the companion setup guide](docs/companions.md) to use the same existing `site.json` and `outbox` root in each service. The first configured site ID is bound to the Sales database. Outboxes are read-only here. No Sales process opens another application's database.

For example, on Windows, configure **the Sales process** in PowerShell. Replace the path and desk ID. Desk shows this ID beside the business name in the desk selector. Supply the same private `DESK_POS_TOKEN` to the standalone Desk server and Sales through your process environment. Do not put it in a script, URL or Git. The commands assume that token has already been set.

```powershell
$env:SALES_DATA_ROOT = 'C:\SiteData'
$env:SALES_DESK_ID = 'bikes'
node server.mjs
```

On Linux, the equivalent command is `SALES_DATA_ROOT=/srv/site-data SALES_DESK_ID=bikes node server.mjs`. Omit `SALES_DESK_ID` to read the feeds without sending. Set `SALES_DESK_PORT` if Desk uses a port other than 4387. The **Connections** page distinguishes a configured sender from a verified file feed. Check the site and desk carefully. The POS endpoint accepts a desk ID and does not independently verify the business or currency for Sales.

Use a USD desk with a Week 1 Monday and dates inside its horizon. Match its finished product names exactly. Use one line per product. For shipping, select a Ledger customer when possible. A manually typed name stays local. The handoff includes the optional Ledger number, delivery address, Sales reference, product, units, cents and date. The customer PO remains in Sales. Desk publishes its own records after acceptance. Select **Refresh** after publication.

**Interrupted handoff.** A multi-line order can be accepted in part. Sales remembers every acknowledged line. Retry the same order on the same desk. A lost response reuses the original source and line ID. An explicit product or calendar rejection on the first attempt allows revision. If a later line fails, correct the catalog or calendar in Desk before retrying. After a possible booking, make corrections and cancellations in Desk. Check Shipping and Ledger for downstream work. Never resend as a new order just to clear a warning.

**Check the host.** Run `node scripts/check-site.mjs` or `.\Check-Setup.cmd` in the same environment as Sales before sharing it. On the **Connections** page, expand **Host setup** to review the configuration and refresh after publishing. These checks read settings and files. Test logins, links and certificate trust separately. See [setup results and exit codes](docs/companions.md#check-the-sales-host).

**Reading totals.** Booked value is the original Sales commitment, including orders sent to Desk. Later returns, invoice credits, tax and freight are outside that figure. Due counts include overdue bookings without verified completion. Available stock covers published purchasing bins and does not reserve finished goods.

**Following returns.** Use the `AV-`, `SH-` or `DS-` number to find an order. An arrival pending a Desk decision puts the order under **Check records**. After Desk acknowledges the return, its fulfilled quantity already reflects that decision. Sales subtracts fulfillment, dispatches still awaiting Desk and packed units from the order quantity once each. It withholds the remaining quantity when records conflict or required evidence is missing. Verify corrections in the source apps. Sales never authorizes replacement goods or posts a refund.

## Share Sales with the team

Set up the first manager on loopback before using either mode. Use a trusted certificate, restrict access to authorized LAN or VPN clients, and keep the raw service ports off the public internet.

- **Private website.** Follow the [Caddy setup](docs/companions.md#same-host-https-with-caddy) using [Caddyfile.example](docs/Caddyfile.example). Set `SALES_ORIGIN=https://sales.example.internal` without a trailing slash. Leave Sales on `127.0.0.1:4360` behind the same-host proxy. Set `SALES_PURCHASING_URL`, `SALES_SHIPPING_URL`, `SALES_LEDGER_URL` and optionally `SALES_WORKFLOW_URL` to their private HTTPS origins to add launch links. Each app has its own login.
- **Direct LAN HTTPS.** Set `SALES_BIND` to the host's private IPv4 address, `SALES_PORT=4360`, `SALES_ORIGIN=https://sales.example.internal:4360`, and `SALES_CERT` and `SALES_KEY` to the full PEM certificate chain and key paths. Use the exact hostname on the certificate and point it at that address in internal DNS. Allow only the team subnet through the firewall.
- **Local-only apps.** Desk and Operations keep their loopback interfaces. Sales sends orders and reads status on the host. For their full interfaces use the server workstation or the [authorized planner instructions](docs/companions.md#local-operator-access).

Start Sales again and open the HTTPS origin from a second device. Confirm a signed-out browser receives no order data and a viewer can see a saved quote without being able to change it. Sessions expire after eight hours and on server restart.

## Verify the workflow

```sh
npm run check
node scripts/suite-smoke.mjs /path/to/parent-of-checkouts
```

The first command uses Node's test runner. The optional TLS test uses the OpenSSL CLI. An additional real-adapter test runs if `SALES_TEST_DESK` and `SALES_TEST_PURCHASING` point to the corresponding trusted checkouts. Browser tests use Python Playwright and Chrome via `python scripts/browser-smoke.py`, separately from the app runtime.

The second command needs Node 24, Python 3.11+ with Ledger dependencies and trusted sibling checkouts named `production-demand-desk`, `purchasing-manager`, `Accounting`, `Operations` and `bartytime4life-Shipping---Receiving`. The script also recognizes `Purchasing Manager` for Purchasing and either `Shipping---Receiving` or `Shipping & Receiving` for Shipping. It uses the first folder for each app that contains all required files. Override the Python executable with `SALES_SMOKE_PYTHON` if needed.

The test creates an isolated temporary site. Three kits at $123.45 need six tubes. One in stock leaves a request for five. Shipping dispatches two kits, Operations sees one remaining, and Ledger previews two units to invoice. The test dispatches the last kit and follows a return through acknowledgement and reversal. It removes its test data when finished.

With an additional `Workflow` checkout, run `node scripts/suite-smoke.mjs /path/to/parent-of-checkouts --workflow`. This also verifies the same order in Workflow, the links to its documents, the open tasks and stable task IDs after refresh. On versions with [optional CSV reminders](docs/companions.md#optional-checks-before-desk-publishes), the test checks that an older confirmation triggers review and the matching sent export clears that reminder.

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. The normal server also handles live copy requests through its open SQLite connection. Demo runs skip backups.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
