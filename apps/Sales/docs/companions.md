# Connect the apps

This guide is for the person who sets up the host. It links Sales to the rest of [the Business Suite](suite.md) and opens the apps to your team over a private network. Installing the suite puts the programs in place. These steps connect them.

<img src="images/suite-map.png" alt="Sales sends orders to Demand Desk, which feeds Purchasing and Shipping, which feed Accounting" width="860">

**Work through it in order:** [1. Prepare one site](#prepare-one-site) · [2. Check the host](#check-the-sales-host) · [3. Enable the feeds](#enable-the-feeds) · [4. Check one order](#check-one-order) · [5. Open private access](#private-access)

Run one copy of each service on the same computer. Keep the databases and shared files on its local disk. Team members can open Sales, Purchasing, Shipping, Ledger and optional Workflow through private HTTPS on the LAN or VPN. Standalone Demand Desk and Operations use a browser on the host.

## Prepare one site

1. Reuse the existing site folder. For a new installation create a folder such as `C:\SiteData` or `/srv/site-data` outside every checkout, web root and synced folder. Copy the [site example](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/alignment/site.example.json) to `site.json` there. Set a unique site ID, business name, USD and the business time zone. Use the same settings in each app.
2. Before moving existing records, stop the apps, take backups and follow the [migration guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/alignment/data-root.md#moving-an-existing-installation-into-a-data-root). Check for older database overrides. Avoid starting a second empty set of books or changing the site ID of existing feeds.
3. Set each folder variable below to the **same absolute path** in the corresponding server process. Use a separate terminal or service configuration for each app. Start each from its own repository with Node 24 or, for Ledger, its Python 3.11+ virtual environment and installed requirements. The Ledger command runs the online edition directly on the host.
4. Keep `SALES_HOME` and `WORKFLOW_HOME` separate from one another and from the shared folder. They default to `.sales` and `.workflow` under the server user's home directory. Both apps remember the first connected site ID. Give them read access to the site file, published outboxes and saved reports, and let Sales write to the folder `sales` in the site folder. Keep data, credentials and backups outside the web root.

| Service | Folder variable | Start command | Local port |
| --- | --- | --- | --- |
| [Sales](install.md) | `SALES_DATA_ROOT` | `node server.mjs` | 4360 |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | `DESK_DATA_ROOT` | `node server.cjs` | 4387 |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | `PURCHASING_DATA_ROOT` | `node server.mjs` | 4320 |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT` | `node server.mjs` | 4340 |
| [Ledger online](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting#online-edition) | `LEDGER_DATA_ROOT` | `python src/online.py` | 8766 |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations#connect-an-existing-site) | `OPERATIONS_DATA_ROOT` | `node server.mjs --watch` | 4350 |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/setup.md) (optional) | `WORKFLOW_DATA_ROOT` | `node server.mjs` | 4370 |

Use the runnable dock linked above. A checkout with only the Shipping integration plan cannot produce dispatch records. Never copy sample feeds into a real site.

For example, start Workflow from its own directory with one of these commands. Repeat the pattern for the other apps using the variable and command from their row.

**Windows PowerShell**

```powershell
$env:WORKFLOW_DATA_ROOT = 'C:\SiteData'
node server.mjs
```

**Linux**

```sh
WORKFLOW_DATA_ROOT=/srv/site-data node server.mjs
```

## Check the Sales host

Run `node scripts/check-site.mjs` or `npm run check:site` from Sales with the same account and environment as the Sales server. On Windows, run `.\Check-Setup.cmd` from that PowerShell session. For a first check of the shared folder, use the appropriate example below.

```powershell
$env:SALES_DATA_ROOT = 'C:\SiteData'
.\Check-Setup.cmd
```

```sh
SALES_DATA_ROOT=/srv/site-data node scripts/check-site.mjs
```

Repeat after enabling the feeds or changing private access. The check reads the configuration, site file and published data. It writes nothing, opens no databases and makes no network requests. It cannot confirm the database's saved site ID, Desk token, server availability or certificate trust. Verify these separately before sending orders.

- **OK** means the indicated setting or file passed. A feed count covers distinct records across all published types, including inactive records. The Operations count comes from its latest saved summary. Run Operations again to check current data.
- **Advice** identifies optional setup, such as a missing publication. Standalone use and missing optional apps give exit code `0`.
- **Error** gives exit code `2`. Check the named setting or source. If publication was in progress, retry after it finishes. Repair persistent errors in the app that owns those files.

For automation use `node scripts/check-site.mjs --json`. It emits one object with `ok`, `mode` and `checks`. Each check includes a name, state and note. Source rows also identify the app and include a count when files load successfully. Output omits private settings, site names, addresses and order amounts.

## Enable the feeds

- **First accounts.** Visit each app locally at `http://127.0.0.1` with its port. Create the first Sales and Workflow managers before setting their HTTPS origins. Create the first Purchasing and Shipping administrators before setting `PUBLIC_ORIGIN`. Purchasing demo workspaces do not publish.
- **Ledger.** Set up the company and owner. Under **Settings → Shipping & Receiving**, choose **Share customers and read shipments** only if the team may see customer names and addresses. Under **Settings → Purchasing Manager**, choose **Read orders** for vendor bills. Follow [Ledger's instructions](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting#invoices-for-shipments-from-shipping--receiving) for multiple companies.
- **Demand Desk.** Enable sign-in, set Week 1 Monday and check the USD currency, product names, units and planning horizon. Under **Settings → Export files**, select the correct desk. **Only one desk can publish per site and this choice is permanent.** Use **Publish now** for the first check. The planner bundled with Purchasing has a separate workflow.
- **Sales.** Set `SALES_DESK_ID` to the publishing desk's ID shown beside its name. Supply the same private `DESK_POS_TOKEN` to Sales and standalone Desk, then restart both. Leave sending off until the [Desk connection](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk#orders-from-sales) is ready. Keep the token out of browser settings, URLs and Git.
- **Operations.** Check the site name and **Checks & feeds**. With the folder variable set, `node server.mjs --watch --report` saves a summary immediately, prints a detailed private report and exits. Use `node server.mjs --watch` for the dashboard and daily reports from 02:00 site time. Refresh after publication. Repair damaged feeds in the source app.
- **Workflow.** Open **Connections**, refresh, and assign duties under **Team**. **Order progress** gets the Sales reference from Desk after publication. Duties affect task lists, while approval permissions stay in the source apps. Confirm customer invoice and credit tasks manually after checking Ledger.

### Connect Sales to Demand Desk

Do this after Demand Desk is publishing. For a permanent setup on Windows, save these as [user variables](configuration.md). To try it in one PowerShell window, set `DESK_POS_TOKEN` privately first, then run the following. Replace the folder and desk ID with yours.

```powershell
$env:SALES_DATA_ROOT = 'C:\SiteData'
$env:SALES_DESK_ID = 'bikes'
node server.mjs
```

On Linux, set `DESK_POS_TOKEN` in the service's private environment file and use `SALES_DATA_ROOT=/srv/site-data SALES_DESK_ID=bikes node server.mjs`.

Before you send a real order, check that:

- the desk uses US dollars, has a Week 1 Monday, and its plan covers the due dates
- product names in Sales and Demand Desk match exactly
- you have the right site and the right desk. Demand Desk accepts the desk ID it is given and does not check the business name or currency for Sales
- customers are picked from the shared list where possible. A typed name stays in Sales

Each line carries the Sales reference, product, units, price and due date, plus the Ledger customer number and delivery address if you entered them. The customer PO and internal notes stay in Sales.

Leave out `SALES_DESK_ID` to read the other apps without sending orders. **Connections** shows sending and reading separately. Demand Desk publishes after it accepts an order, so refresh Sales after that. If a send is interrupted, see [Sending an order](how-it-works.md#sending-an-order).

### Optional checks before Desk publishes

Workflow reminds the team of confirmed orders and interrupted handoffs by itself when both apps use the same site folder. Sales [lists those orders](how-it-works.md#what-sales-shares) in the folder `sales` there, so its account needs permission to write to that folder.

The CSV described here is only for a Workflow that cannot read that file, such as one on an older version. Export the order list from Sales. Save the original CSV in a private local folder outside the repositories, shared site and web root. Set `WORKFLOW_SALES_CSV` to that file’s absolute path in the Workflow process. It contains customer details and prices. Limit access to the appropriate users and use only the matching site’s export.

Workflow can flag confirmed orders and interrupted handoffs from this snapshot. Export again after changes and refresh Workflow. A filtered export can leave orders out, so verify each order in Sales and Desk before sending or retrying. Shared order progress after publication works without a CSV.

## Private access

<img src="images/private-access.png" alt="Office PCs and phones reach Sales, Workflow, Purchasing, Shipping and Ledger through private HTTPS on the host. The public internet is refused. Demand Desk and Operations stay on the host" width="860">

Choose separate internal DNS names pointing to the same host. Configure a single HTTPS reverse proxy there with certificates trusted by team devices. Restrict access to authorized LAN or VPN clients. Preserve the browser's `Host` and `Origin` and keep the upstream services on loopback. Replace these example names and omit trailing slashes.

| Private address | Upstream | Settings for that process |
| --- | --- | --- |
| `https://sales.example.internal` | `127.0.0.1:4360` | `SALES_ORIGIN=https://sales.example.internal` |
| `https://work.example.internal` | `127.0.0.1:4370` | `WORKFLOW_ORIGIN=https://work.example.internal` |
| `https://buy.example.internal` | `127.0.0.1:4320` | `PUBLIC_ORIGIN=https://buy.example.internal` |
| `https://dock.example.internal` | `127.0.0.1:4340` | `PUBLIC_ORIGIN=https://dock.example.internal` |
| `https://books.example.internal` | `127.0.0.1:8766` | `LEDGER_URL=https://books.example.internal`, `LEDGER_SIGNUP=invite` after owner setup |

Keep `PUBLIC_ORIGIN` specific to each process. Purchasing and Shipping need different values. Several apps also use `PORT`, so avoid setting it globally. For proxy mode leave the direct HTTPS bind, certificate and key overrides unset. For Ledger, set `LEDGER_PROXY` only to a trusted proxy address that supplies the correct client IP.

### Links between apps

Set each link variable in the app that displays the link. Use the matching private HTTPS address above. A link opens a page. Data sharing uses the site folder and the Sales connector independently. Omit unused apps and leave Desk and Operations URLs unset for remote browsers.

| Destination | In Sales | In Workflow | In Purchasing |
| --- | --- | --- | --- |
| Sales | — | `WORKFLOW_SALES_URL` | `PURCHASING_SALES_URL` |
| Workflow | `SALES_WORKFLOW_URL` | — | `PURCHASING_WORKFLOW_URL` |
| Purchasing | `SALES_PURCHASING_URL` | `WORKFLOW_PURCHASING_URL` | — |
| Shipping | `SALES_SHIPPING_URL` | `WORKFLOW_SHIPPING_URL` | `PURCHASING_SHIPPING_URL` |
| Ledger | `SALES_LEDGER_URL` | `WORKFLOW_LEDGER_URL` | `PURCHASING_LEDGER_URL` |

### Same-host HTTPS with Caddy

1. Copy [Caddyfile.example](Caddyfile.example) to a private configuration directory as `Caddyfile`. Replace `192.168.50.10` with the server's fixed private IP and `192.168.50.0/24` with the authorized client subnet. Add a routed VPN subnet to the same `remote_ip` line if needed. Remove blocks for unused apps. The example already includes Workflow. If Caddy already serves Ledger on port 443, integrate the private host blocks into the existing configuration and apply the same access restrictions. Only one listener can use that address and port.
2. Point the selected names at that IP in internal DNS. If you rename them, update the Caddyfile, app settings and launch links together. Finish local account setup, apply the settings and restart each app. Caddy passes the incoming `Host` and `Origin` to the loopback backends. Leave header rewriting off.
3. Allow TCP 443 only from the chosen subnet on the server firewall. Leave router port forwarding off. Keep the Caddy admin interface and application ports local. This example requires explicit `https://` links and uses no HTTP redirect.
4. Run `caddy validate --config Caddyfile --adapter caddyfile` from the private directory. For a new foreground instance use `caddy run --config Caddyfile --adapter caddyfile` after validation. Keep a dedicated account allowed to bind port 443 and a persistent data directory for subsequent runs.
5. Caddy issues certificates with its internal authority. Automatic trust installation is disabled. Have the administrator verify and distribute **only** `pki/authorities/local/root.crt` from Caddy's data directory through a trusted channel. Keep private keys on the server. Install the verified root on each authorized device, including any separate browser trust store. See [Caddy's trust instructions](https://caddyserver.com/docs/running#local-https-with-systemd).
6. From a second device, open Sales by its HTTPS name. Check for a valid certificate, confirm signed-out users cannot see records, sign in and verify the correct site. Test each link separately. Each app keeps its own accounts. Stop on certificate warnings. A 403 can indicate a different client subnet or a mismatch between the hostname and configured app origin.

### Direct HTTPS without a proxy

If Sales is the only app you share, it can serve HTTPS itself. You need a certificate your team's devices trust.

1. Create the first manager, then set `SALES_BIND` to the host's private IPv4 address and `SALES_PORT` to `4360`.
2. Set `SALES_ORIGIN` to the full address with its port, such as `https://sales.example.internal:4360`. Use the exact hostname on the certificate.
3. Set `SALES_CERT` and `SALES_KEY` to the full paths of the PEM certificate chain and key.
4. Point the hostname at that address in internal DNS and allow only the team's subnet through the firewall.
5. Start Sales and open the address from a second device. Confirm that a signed-out browser sees no orders and that a viewer cannot change a quote.

### Local operator access

Keep ports 4387 and 4350 private. Both servers check the numeric loopback host and browser origin. Operations has no login. For an authorized planner with existing SSH access to the host, this optional command forwards both interfaces for the duration of the session. Use a trusted workstation with those ports free.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4387:127.0.0.1:4387 -L 127.0.0.1:4350:127.0.0.1:4350 planner@server.example.internal
```

Open [Desk](http://127.0.0.1:4387/) and [Operations](http://127.0.0.1:4350/) on that workstation. Close the session with Ctrl+C. Other local users may reach these ports while the session runs.

## Check one order

On a **separate test site**, use a fictional customer and product.

1. Confirm a quote in Sales and send it to Desk. Publish in Desk. Check the Sales reference and `DS-` number in Operations and, if installed, Workflow **Order progress**.
2. If Desk publishes a material requirement, compare the `MR-` number in Purchasing **Requisitions** with the order's materials in Sales. In Workflow, check **Request parts** before a buyer opens a request.
3. Ship part of the sale in Shipping. Refresh Sales and Operations **Outbound**. Check the dispatch and the remaining quantity. Desk may require a stock location before it counts the shipment. Avoid manually fulfilling the same units twice.
4. Check the shipped quantity and price in Ledger **Invoices → Shipments** before posting any invoice. Use Ledger to verify billing before closing Workflow's invoice reminder.
