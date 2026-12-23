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

3. Open **Connections**. Each app should say **Files verified**. If one says **No files**, turn on its publishing. If one says **Check files**, repair it in that app. Never edit a published file.
4. To list problems as tasks, keep Operations running with `node server.mjs --watch --root <the same folder>`. It saves a check each night after 02:00. Add `--report` to save one now.
5. Under **Team**, add people and tick their duties.

The first site you connect is tied to this Workflow database. Workflow checks the files every five minutes, when someone opens a page, and when someone selects **Refresh**.

## Orders not yet sent from Sales

Sales does not share quotes or orders until they are sent to Demand Desk. To see confirmed orders that still need sending:

1. In Sales, open the order list, clear its filters and export it as CSV.
2. Save it on the server, outside the shared folder, and set `WORKFLOW_SALES_CSV` to its full path. Restart Workflow.
3. Save each new export over the same file, then select **Refresh**.

The list is only as current as the last export. **Connections** shows when the file was saved. An order missing from a newer export keeps its task open, because exports can be filtered. The file holds customer names and prices, so limit who can open it. Workflow keeps only the order number, reference, stage, due date and review flag. It refuses sample exports, links, damaged files, and files over 8 MiB or 10,000 orders.

## Settings

| Setting | Meaning |
| --- | --- |
| `WORKFLOW_DATA_ROOT` | The shared site folder. Leave it out to use Workflow alone |
| `WORKFLOW_SALES_CSV` | Full path to an exported Sales order list. Optional |
| `WORKFLOW_HOME` | Where Workflow keeps its database. The default is `.workflow` in the server user's home folder |
| `WORKFLOW_PORT` | Default 4370. The sample uses 4371 |
| `WORKFLOW_ORIGIN` | The HTTPS address people use, without a trailing slash |
| `WORKFLOW_BIND`, `WORKFLOW_CERT`, `WORKFLOW_KEY` | Serve HTTPS directly on a private IPv4 address |
| `WORKFLOW_PURCHASING_URL`, `WORKFLOW_SHIPPING_URL`, `WORKFLOW_LEDGER_URL`, `WORKFLOW_SALES_URL`, `WORKFLOW_DESK_URL`, `WORKFLOW_OPERATIONS_URL` | HTTPS addresses for the **Open** links. On the server itself the usual local ports are used |

Keep `WORKFLOW_HOME` on a local disk, outside this repository, synced folders and the shared site folder. To back up, stop Workflow and copy the whole folder.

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
