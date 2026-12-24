# Shipment feed setup

## Direct connections without shipment exports

Start the server with Node 24. The desk continues checking linked orders while the server is running, even with the browser closed. In **Settings**, save the planning Monday and time zone. Then use **Purchasing → Carrier tracking & supplier ETAs**, select an open PO and a connector, enter its reference and choose **Link shipment**. Linking replaces any previous connector for that source on the PO. Use one PO per separately arriving shipment.

Connection settings are read from the environment at server startup. Keep credentials outside the workspace and OneDrive. Restart the desk after changing environment settings. The server never prompts for carrier passwords or sends service-account credentials to the browser.

### DHL Express / Parcel

Request a [DHL Shipment Tracking – Unified API key](https://developer.dhl.com/api-reference/shipment-tracking) and set DESK_DHL_KEY for the server process. Link the DHL tracking number exactly as issued. The server reads the official tracking endpoint directly. It groups duplicate numbers, checks one distinct number every six minutes across desks and remembers the last request across restarts. With N distinct active numbers the normal refresh period per number is about 6 × N minutes. See [DHL's access and quota information](https://support-developer.dhl.com/support/solutions/articles/47001249492-is-the-dhl-shipment-tracking-unified-api-free-of-charge-).

The connector expects one matching shipment with a recognized status and timestamp. Ambiguous or missing matches leave the schedule unchanged. An absent ETA on a routine scan keeps the previous estimate. Times without an explicit zone are interpreted in the desk time zone. Date-only estimates use 23:59 local time. Check the provider's ETA when origin and destination zones differ.

### Supplier table

The supplier maintains one row per shipment or appends a new row per update. The desk selects the newest observedAt for the linked reference. Use unique references within each table, plain text for all four columns and ISO timestamps with UTC offsets. Update observedAt on every change, including an ETA correction. Download an empty CSV from Purchasing by selecting either supplier connector.

```csv
reference,status,observedAt,eta
ORDER-764,in_transit,2026-03-10T14:00:00Z,2026-03-17T09:30:00-05:00
```

**Google Sheets** — Enable the [Sheets API](https://developers.google.com/workspace/sheets/api/quickstart/nodejs) in a Google Cloud project and configure a dedicated [service account](https://developers.google.com/identity/protocols/oauth2/service-account). Set DESK_GOOGLE_CREDENTIALS to the absolute path of its private credential file. This is a one-time authentication setup. Share only the intended supplier spreadsheet with that account's email as Viewer. Use a tab named Shipments with the four headers above in columns A through D. In Purchasing, paste the sheet URL or spreadsheet ID and enter the shipment reference. The desk requests read-only access and checks each distinct sheet once per minute. Keep the sheet private. See [Google's API limits and pricing](https://developers.google.com/workspace/sheets/api/limits).

**OneDrive-synced CSV** — Each supplier gets a blank shipments.csv under feeds/suppliers/desk-<id>/supplier-<name>-<hash>/ when added or at startup. DESK_SUPPLIER_DIR changes the root. Purchasing shows each exact path. Ready confirms local readability only. Existing desk-wide files are preserved and no longer polled. Before switching, split any existing rows by supplier and remove old desk-wide grants.

### Google Drive options

Choose **Purchasing → Suppliers → Shipment folder** for each supplier. OneDrive uses the existing folder above. Google Drive uses `G:\My Drive\Production Demand Desk` on Windows. For another mount, set `DESK_GOOGLE_DRIVE_DIR` to a separate absolute folder under the synced drive and restart the server. Ensure the parent folder exists. Keep the database and credentials outside supplier folders. The private Google Sheets connector is independent of CSV storage.

**Save supplier** redirects existing synced CSV links to the selected drive. The desk creates a blank file if needed and preserves any existing file. It does not copy history or change permissions. Review the old folder's access and give the supplier the new path shown under **Synced supplier file**. The desk polls every five seconds. Cloud propagation can take longer. Ready indicates local readability only. If a drive goes offline the desk does not fall back to another drive.

Enable the Google Drive API in the desk's Google Cloud project. Create a Desktop app OAuth client with only `drive.metadata.readonly` and install its JSON as `%LOCALAPPDATA%\ProductionDemandDesk\google-desktop.json`. Keep it and the local `desk-google-drive.conf` outside synced folders. Add the mounted account as a test user while the app is in Testing. [Google limits testing refresh tokens to seven days](https://developers.google.com/identity/protocols/oauth2#expiration) for this scope.

Under **Purchasing → Suppliers**, choose **Connect Google Drive**, then **Continue to Google**. Use the account mounted on this PC and approve only read-only file metadata access for Production Demand Desk. The server checks the client ID, requested scope and callback before showing the link. A ten-profile audit runs after sign-in. **Retry saved connection** reuses a previous grant. Drive for desktop syncs files independently of this authorization. **Disconnect Google Drive** removes the local connection and retains the desktop client JSON. To revoke the app's Google access, use your Google account settings.

The default My Drive mount is `G:\My Drive`. If different, set `DESK_GOOGLE_MY_DRIVE` and `DESK_GOOGLE_DRIVE_DIR` together. The supplier root must be a dedicated subfolder of My Drive. Shared drives and shortcuts are unsupported. Connection setup creates and removes an empty test folder to match the desktop account to the cloud. The desk checks the supplier folder and its shipment CSV for owner-only access. Any additional access triggers a warning, including editors listed on the local roster. The monitor never changes permissions.

Use **Check all Google Drive profiles** for a temporary ten-profile cloud audit and **Check Google Drive now** for registered suppliers. A successful profile audit does not clear a supplier incident. If you switch drives, an existing alert on the old drive remains until verified there.

Each scheduled Google Drive check compares the access token expiry before and after the metadata requests. rclone renews access as needed. **Purchasing** shows the current expiry and the latest renewal observed since startup. A normal expiry needs no action. A successful renewal also appears in the full **Drive alerts** history.

If Google rejects the saved grant or the refresh token is missing, Windows sends one sign-in alert for the account across all profiles. Choose **Connect Google Drive** in **Purchasing** and use the same account. Monitoring retries automatically and reports recovery after verification. For a network outage, restore connectivity and wait for the next check. No new sign-in is needed just because the network is down.

For a live test, run `npm run test:google-drive` on Windows. Override `DESK_TEST_GOOGLE_DRIVE` if My Drive is mounted elsewhere. Open the printed temporary folder in Drive web using the desktop account. After all three folders sync, rename `suppliers` to `original` and `late` to `suppliers`. Wait for the ten week 2 results, then rename `suppliers` to `processed` and `early` to `suppliers`. The test checks week 1 at 10:00, supplier isolation and an unchanged control desk before cleaning up its files. Use only the printed test folder.

### Private monitoring

Open **Drive alerts** from any Operations desk page, or use [the alert history](http://127.0.0.1:4387/operations.html#permissions). The banner covers every desk and both providers. The server records connection checks, supplier checks and temporary profile tests separately in desk.sqlite. Filter history by profile, desk or **Alerts and recoveries**. Active alerts stay visible across filters. Each history page contains up to 50 records.

While the server runs, the cloud monitor uses the Windows tray check interval (five minutes by default). A lost connection, unexpected sharing, or an incomplete cloud check opens an alert. A privacy warning remains open during a disconnect and through Windows-only checks. Check **Manage access** on the affected folder and shipment file. After correcting access in OneDrive, use **Check access** or wait for the next check. For temporary profile test alerts, repeat **Check all profiles**.

**Acknowledge** records that the alert was seen. It stays open until a successful cloud check for that same subject. Repeated failures update the existing alert. Confirmed sharing escalates an incomplete check. An issue that returns after recovery opens a fresh alert.

Browser notifications are optional. Choose **Enable browser alerts** and allow notifications for the local desk. Keep the Operations page open for browser notifications. When the page is closed the running server still records events. No email, invitations or permission changes are sent. The local history includes supplier and desk names, so keep the database private.

In **Purchasing → Suppliers**, choose **Connect OneDrive in browser** and follow **Continue to Microsoft**. Sign in to the account syncing this workspace. The official rclone OneDrive connector requests Files.Read and offline_access. There is no device code. Only accept a read-only request. The desk uses a dedicated configuration under %LOCALAPPDATA%/ProductionDemandDesk, outside OneDrive. Keep the configuration private. On a new PC, install rclone and set DESK_RCLONE to its executable path. The default path is %LOCALAPPDATA%/ProductionDemandDesk/rclone-v1.76.1-windows-amd64/rclone.exe.

After authorization the desk checks a temporary supplier folder and blank CSV for each profile. The checker requires explicit owner permissions for both and flags sharing links, additional recipients or unavailable evidence for review. It then launches a fresh client to check that the same synced project folder is accessible. **Check all profiles** repeats the test. The desk stores a hash of the connected folder identity in SQLite. On restart it checks that identity before resuming. It probes the connection and checks enrolled suppliers at the selected interval while running. A failed connection is retried. Disconnect removes the dedicated local configuration. Microsoft can still require fresh consent.

**Check Windows status** uses the OneDrive desktop client and Windows Shell indicators without a cloud authorization. This only checks local status. For authoritative permissions, use the cloud check or OneDrive Manage Access. Do not share a parent folder. The app never creates links or sends invitations. Email edits update only the local roster. Manage actual access changes in OneDrive.

### Optional standalone script

The older script uses a separate CSV. It does not update the app's saved editor lists or track grants for automatic removal.

Keep the roster outside supplier folders. Copy [the empty roster](templates/editors.csv) to feeds/editors.csv if missing. Enter one authorized address per row with the exact desk ID and supplier name. Include every intended editor for each listed folder. Adding a supplier alone grants no permissions.

Run the preview from the project root in PowerShell. The apply command requires Microsoft.Graph.Authentication and an interactive sign-in to the same OneDrive account. It supports the default local server and OneDrive path only.

```powershell
.\feeds\Set-SupplierAccess.ps1
# After reviewing every folder and recipient
.\feeds\Set-SupplierAccess.ps1 -Apply
```

The tool requests delegated Files.ReadWrite, checks folder contents and existing folder grants, and requests named editor access without notification emails. It stops on unexpected permissions or identities it cannot verify. Review inherited and file-level access in OneDrive separately. It never revokes grants. If a run stops, earlier grants may already be active. Review Manage access before retrying.

### Cloud retrieval test

For a live remote publication test, use `DESK_TEST_ONEDRIVE=remote` with the same test command below. Wait until the temporary directory printed by the test appears online with three folders, each containing 11 desks. Use only that temporary directory. In OneDrive online rename `suppliers` to `original` and `late` to `suppliers`. After the terminal reports the delayed schedules, rename `suppliers` to `processed` and `early` to `suppliers`. The server watches the local sync directory. The test checks ten profiles, a control desk and a second supplier with the same reference. It cleans up the temporary files at the end. This verifies remote publication by the owner. Editor grant and removal tests require a separate authorized account.

On Windows with OneDrive Files On-Demand active, run the following from the project. Both live tests put OneDrive fixtures in `DESK_TEST_ONEDRIVE_ROOT` if set, then fall back to the Windows `OneDrive` folder or the checkout if neither variable is set. Use a synced folder. The OneDrive test creates disposable folders, uses an in-memory database and marks only its synthetic shipment CSV online-only before each poll. A pass verifies retrieval and schedule changes. An independent supplier sign-in and edit is a separate access test.

```powershell
$env:DESK_TEST_ONEDRIVE="1"
try { node --test --test-name-pattern="automatic desk" feeds.test.cjs }
finally { Remove-Item Env:DESK_TEST_ONEDRIVE }
```

When recording a PO, enter the supplier's unique shipment reference in **Synced CSV reference (optional)** to link it immediately. For a previously recorded PO use **Supplier · synced CSV**. The reference must match the CSV exactly and be unique within that supplier and desk. The server checks linked shipments every five seconds while running. Cloud sync adds latency. Use UTF-8 and keep the file under 2 MB.

Use the [supplier instructions](templates/Supplier-instructions.md), [blank template](templates/shipments.csv) and [example rows](templates/example.csv). Keep example rows out of production. Leave the active CSV header in place when adding updates. Check parent folders for inherited access first. In OneDrive, share only the individual supplier subfolder with specific approved email addresses as editors. Verify Manage access for that folder and check that no public link exists. Test from an authorized supplier account using a separate test order. Confirm that another supplier folder is inaccessible. Do not share the whole application folder or database.

**Verification** — Check the connector status and update history in Purchasing. Setup required means server credentials are missing. No external accounts are included. A failed read retains the previous plan and retries on the next cycle. Delivered events stop polling, but only Receive posts warehouse stock. An automatic plan uses confirmed supply for tracked materials. A simulation you edited stays untouched.

## Optional custom integrations

The following alternatives support providers with existing JSON feeds or local relays. They are independent of the direct connections above.

1. Open **Settings** and save the desk’s calendar. Record the purchase order in **Purchasing**.
2. Choose **Existing carrier feed** or **Existing supplier feed** in Purchasing. Copy the exact desk ID, PO number and reference. Each source can have one reference per PO.
3. Choose any input below. Keep the Node server running. Check the source state and latest updates in Purchasing.

## Free local file input

Have your connector export a UTF-8 JSON array into this folder as `carrier.json` or `supplier.json`. The server checks both files every two seconds. Use a completed file replacement to avoid partial reads. Set DESK_FEED_DIR to a different local folder before startup if required. The filename determines the source. Files are ignored by Git but may sync through OneDrive. Only trusted writers should have access.

Example carrier file for the bicycle example, after linking PO 1 to tracking number WHEELS-1. Replace the dates and IDs with your own.

```json
[
  {
    "desk": "bikes",
    "po": 1,
    "reference": "WHEELS-1",
    "eventId": "scan-764",
    "observedAt": "2026-03-10T14:00:00Z",
    "status": "delayed",
    "eta": "2026-03-17T09:30:00-05:00"
  }
]
```

## HTTPS polling

Configure DESK_CARRIER_URL or DESK_SUPPLIER_URL on the server for a trusted HTTPS endpoint that returns the same array. Optional DESK_CARRIER_TOKEN and DESK_SUPPLIER_TOKEN supply separate bearer tokens. Use the server environment for credentials. The server reads each endpoint every 60 seconds by default. DESK_FEED_SECONDS changes the interval from 15 to 86400 seconds. Redirects are disabled. Limit each snapshot to 2 MB and 2,000 events. A failed poll retains the last schedule and retries at the next interval.

## Immediate push

Set DESK_DELIVERY_TOKEN in the server environment before launch. Send one JSON object per POST to `http://127.0.0.1:4387/api/deliveries` using `Content-Type: application/json` and `Authorization: Bearer <token>`. Include all event fields above plus `"source":"carrier"` or `"source":"supplier"`. This token is for a trusted local connector serving all desks. The server listens on loopback only. External webhook services need a local relay. Push is disabled without the token.

## Event behavior

Use a unique eventId per source and a strictly increasing observedAt across both sources for the PO. Timestamps require an explicit UTC offset or Z. The planner rounds arrivals up to the next whole minute. Accepted statuses are scheduled, in_transit, out_for_delivery, delayed, exception and delivered.

- An ETA replaces the old expected arrival. A delay or exception without an ETA suspends availability until a new ETA or receipt. Other status-only scans preserve the previous estimate.
- For delivered, observedAt must be the actual delivery timestamp. It becomes the availability time and ends tracking updates for that shipment. Use Receive to post physical stock. Partial receipts leave the remaining units subject to the feed.
- Stale timestamps, duplicate IDs in the retained history, and closed orders are ignored. The desk retains the last 100 events per PO. A manual ETA correction supersedes older observations. Unlinking stops that source and retains the last known ETA. Correct an unknown ETA in Purchasing.
- Run `node feeds.test.cjs` from the project root to test file ingestion, simulated HTTPS polling and authenticated push without external services.
