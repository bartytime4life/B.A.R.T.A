# Connect the other apps

Run one copy of each service on the same computer. The team uses browsers on the LAN or VPN. The databases stay on the server. Sales, Purchasing, Shipping and Ledger can each have a private HTTPS address. Standalone Demand Desk and Operations expect a browser on the host.

## Prepare one site

1. Reuse the existing site folder. For a new installation create a folder such as `C:\SiteData` or `/srv/site-data` outside every checkout, web root and synced folder. Copy the [site example](https://github.com/bartytime4life/Operations/blob/main/docs/alignment/site.example.json) to `site.json` there. Set a unique site ID, business name, USD and the business time zone. Use the same settings in each app.
2. Before moving existing records, stop the apps, take backups and follow the [migration guide](https://github.com/bartytime4life/Operations/blob/main/docs/alignment/data-root.md#moving-an-existing-installation-into-a-data-root). Check for older database overrides. Avoid starting a second empty set of books or changing the site ID of existing feeds.
3. Set each variable below to the **same absolute folder** in the corresponding server process. Start each from its own repository with Node 24 or, for Ledger, its Python 3.11+ virtual environment and requirements. Configure Sales using the [Sales guide](../README.md). Give Sales read access to the site file and published data. Keep the outboxes, credentials, books and backups off the web server's static paths.

| Service | Folder variable | Start command | Local port |
| --- | --- | --- | --- |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | `PURCHASING_DATA_ROOT` | `node server.mjs` | 4320 |
| [Ledger online](https://github.com/bartytime4life/Accounting#online-edition) | `LEDGER_DATA_ROOT` | `python src/online.py` | 8766 |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | `DESK_DATA_ROOT` | `node server.cjs` | 4387 |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT` | `node server.mjs` | 4340 |
| [Operations](https://github.com/bartytime4life/Operations#connect-an-existing-site) | `OPERATIONS_DATA_ROOT` | `node server.mjs` | 4350 |

The shorter `Shipping---Receiving` repository contains a plan on its main branch. Use the runnable dock linked by [Demand Desk](https://github.com/bartytime4life/production-demand-desk#shipments-from-shipping--receiving) if you have access. Without it, leave shipments unverified. Avoid copying a sample feed into a live site.

## Enable the feeds

- Create the first Purchasing and Shipping administrators locally **before** setting `PUBLIC_ORIGIN`. Purchasing demo workspaces do not publish.
- In Ledger online, set up the company and owner. Under **Settings → Shipping & Receiving**, enable customer sharing and shipment reading only if the team may see all customer names and addresses. Under **Settings → Purchasing Manager**, enable order reading for vendor bills. Follow [Ledger's instructions](https://github.com/bartytime4life/Accounting#invoices-for-shipments-from-shipping--receiving) for multiple companies.
- In standalone Demand Desk, turn on sign-in, set Week 1 Monday and check the product names, units and planning horizon. Under **Settings → Export files**, select the correct desk before turning on publication. **Only one desk can publish per site and this choice is permanent.** Use **Publish now** for the first check. The planner bundled with Purchasing has a separate workflow.
- For the [Desk POS connector](https://github.com/bartytime4life/production-demand-desk#pos-connector), keep `DESK_POS_TOKEN` private to the server processes that need it. Leave it unset when unused. Keep tokens out of browser settings, URLs and Git.
- In Operations, check the site name and **Checks & feeds**. Refresh after publication. A sample dashboard indicates that Operations opened without the intended site. A damaged feed needs repair in its source app. Never edit a published batch by hand.

## Private access

Create separate internal DNS names pointing to the server. Use a same-host HTTPS reverse proxy with certificates trusted by team devices. Restrict the listener to authorized LAN or VPN clients, preserve the original browser `Host` and `Origin`, and keep the upstream ports on loopback. Replace these example names and configure the variables per service, without a trailing slash.

| Private address | Upstream | Settings for that process |
| --- | --- | --- |
| `https://sales.example.internal` | `127.0.0.1:4360` | `SALES_ORIGIN=https://sales.example.internal` |
| `https://buy.example.internal` | `127.0.0.1:4320` | `PUBLIC_ORIGIN=https://buy.example.internal` |
| `https://dock.example.internal` | `127.0.0.1:4340` | `PUBLIC_ORIGIN=https://dock.example.internal` |
| `https://books.example.internal` | `127.0.0.1:8766` | `LEDGER_URL=https://books.example.internal`, `LEDGER_SIGNUP=invite` after owner setup |

For Ledger, set `LEDGER_PROXY` to the trusted proxy address only if it supplies the correct client IP. Each app manages its own accounts and roles. Confirm a signed-out browser on another device cannot read records.

### Same-host HTTPS with Caddy

1. Copy [Caddyfile.example](Caddyfile.example) to a private configuration directory as `Caddyfile`. This example assumes a dedicated Caddy 2 instance on the app server. Replace `192.168.50.10` with its fixed private IP and `192.168.50.0/24` with the authorized client subnet. Add a routed VPN subnet to the same `remote_ip` line if needed. Remove blocks for unused apps.
2. Point the four names above at that IP in internal DNS. If you rename them, update the Caddyfile and app settings together. Finish local account setup, apply the settings in the table and restart each app. Caddy passes the incoming `Host` and `Origin` to these loopback backends. Leave header rewriting off.
3. Allow TCP 443 only from the chosen subnet on the server firewall. Leave router port forwarding off. Keep the Caddy admin interface and all application ports local. This example requires explicit `https://` links and uses no HTTP redirect.
4. From the private directory, run `caddy validate --config Caddyfile --adapter caddyfile`. After validation, start Caddy with that file under a dedicated account allowed to bind port 443. For a foreground trial use `caddy run --config Caddyfile --adapter caddyfile`. Keep the same account and persistent data directory for subsequent runs.
5. Caddy issues certificates with its internal authority. Automatic trust installation is disabled. Have the administrator verify and distribute **only** `pki/authorities/local/root.crt` from Caddy's data directory through a trusted channel. Keep all private keys on the server. Install the verified root as a trusted authority on each authorized device, including any separate browser trust store. See [Caddy's trust instructions](https://caddyserver.com/docs/running#local-https-with-systemd).
6. From a second device, open Sales by its HTTPS name, check for a valid certificate, sign in and verify the correct site. Stop on certificate warnings. Check each other app separately. A 403 can indicate the wrong client subnet or a mismatch between the hostname and the configured app origin.

### Local operator access

Keep ports 4387 and 4350 private. Both servers check the numeric loopback host and browser origin. Operations has no login. For an authorized planner with existing SSH access to the host, this optional command forwards both interfaces for the duration of the session. Use it on a trusted workstation with those ports free.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4387:127.0.0.1:4387 -L 127.0.0.1:4350:127.0.0.1:4350 planner@server.example.internal
```

Open [Desk](http://127.0.0.1:4387/) and [Operations](http://127.0.0.1:4350/) on that workstation. Close the session with Ctrl+C. Other local users may reach these ports while the session runs.

## Check one order

On a **separate test site**, use a fictional customer and product. Hand off one confirmed sale to Desk, publish, and find its `DS-` ID in Operations. If the product has a material shortage, check Purchasing **Requisitions** after Desk publishes the requirement. Ship part of the sale in Shipping. Refresh **Outbound** in Operations and check the remainder. Desk may require a stock location before it counts the shipment. Avoid manually fulfilling the same units twice. Review the shipped quantity and price in Ledger **Invoices → Shipments** before anyone posts an invoice.
