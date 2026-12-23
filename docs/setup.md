# Set up Workflow

Run one copy, on the same computer as the other apps. The team uses it from a browser.

## Connect the other apps

1. Set up the shared site folder first. If Sales or Operations already runs there, it exists. Otherwise follow [the Sales companion guide](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md).
2. Point Workflow at that folder and start it. Workflow only needs to read it.

   ```powershell
   # Windows PowerShell. Use your actual folder.
   $env:WORKFLOW_DATA_ROOT = 'C:\SiteData'
   node server.mjs
   ```

   ```sh
   # Linux
   WORKFLOW_DATA_ROOT=/srv/site-data node server.mjs
   ```

3. Open **Connections**. Check the four publishers, the Sales references and the Operations summary. **Files verified** describes the files present. Confirm the site and latest publication date in each app. **Check files** means the original publisher needs attention. Never edit published batches by hand.
4. Workflow can run the [included Operations checks](operations.md) in memory when a saved report is missing or its inputs have changed. To keep a nightly report, run `node server.mjs --watch --root <site-folder>` from Operations. An invalid saved summary is flagged for replacement. During an outage, use **All work → Unavailable** to see tasks waiting on evidence.
5. Under **Team**, give people duties. Assign **Sales / requester** for pending bookings and delivery promises. A duty controls **My work**. Only the owning app can authorize a purchase, shipment or payment.

The first site you connect is tied to this Workflow database. Workflow checks the files every five minutes, when someone opens a page, and when someone selects **Refresh**.

## Optional Sales export

Sales sends confirmed order lines to Desk. Workflow groups the full Sales reference across products and keeps the shipped, packed and remaining counts separate. For orders that have yet to reach Desk, export the order list from Sales as CSV and set `WORKFLOW_SALES_CSV` to its absolute path before starting Workflow.

Use a current export from the same site. The CSV has no site identifier or guaranteed export date. A filtered-out order cannot prove completion. A booking clears when someone confirms the review, when the same reference is cancelled, or when a sent order also appears in Desk. Replace the export and press **Refresh** when Sales changes. The queue omits the CSV’s private customer, pricing and PO fields. Customer names already shared through other apps may appear on their records.

Keep exports private. The reader accepts the original quoted 13-column format, up to 10,000 rows and 8 MiB. It rejects malformed or duplicate rows, symbolic links and sample-prefixed exports. Remove the setting to turn off CSV checks.

## Settings

| Setting | Meaning |
| --- | --- |
| `WORKFLOW_DATA_ROOT` | The shared site folder. Leave it out to use Workflow alone |
| `WORKFLOW_HOME` | Where Workflow keeps its database. The default is `.workflow` in the server user's home folder |
| `WORKFLOW_SALES_CSV` | Optional absolute path to the Sales order list for this site |
| `WORKFLOW_PORT` | Default 4370. The sample uses 4371 |
| `WORKFLOW_ORIGIN` | The HTTPS address people use, without a trailing slash |
| `WORKFLOW_BIND`, `WORKFLOW_CERT`, `WORKFLOW_KEY` | Serve HTTPS directly on a private IPv4 address |
| `WORKFLOW_PURCHASING_URL`, `WORKFLOW_SHIPPING_URL`, `WORKFLOW_LEDGER_URL`, `WORKFLOW_SALES_URL`, `WORKFLOW_DESK_URL`, `WORKFLOW_OPERATIONS_URL` | HTTPS addresses for the **Open** links. On the server itself the usual local ports are used |

Keep `WORKFLOW_HOME` on a local disk, outside this repository, synced folders and the shared site folder. To back up, stop Workflow and copy the whole folder. Keep the site’s publisher backups separately. Restore the same home and site together and verify a known task’s history. The filtered CSV is a report and omits account and note history.

The earlier [site-bound queue](https://github.com/bartytime4life/Workflow/tree/c28fc0f32892b15e4faf5098c5c5baf9b79889e2) used a separate `.barta-workflow` database. Workflow refuses incompatible files before adding tables. Keep that database intact and use the current `.workflow` home. There is no automatic account or history migration between these formats.

## Share it with the team

Create the first manager on the server **before** setting `WORKFLOW_ORIGIN`. Then choose one:

- **Behind the same Caddy server as Sales.** Add this block to [the Sales Caddyfile](https://github.com/bartytime4life/Sales/blob/main/docs/Caddyfile.example), add the name to internal DNS, and set `WORKFLOW_ORIGIN=https://work.example.internal`.

  ```text
  https://work.example.internal {
  	import team
  	reverse_proxy 127.0.0.1:4370
  }
  ```

- **Direct HTTPS.** Set `WORKFLOW_BIND` to the server's private IPv4 address, `WORKFLOW_ORIGIN=https://work.example.internal:4370`, and `WORKFLOW_CERT` and `WORKFLOW_KEY` to the certificate chain and key.

Keep the port off the public internet. Demand Desk and Operations only open on the server itself, so leave their links unset for other computers. Sessions end after eight hours and when Workflow restarts.
