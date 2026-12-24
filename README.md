<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Maintenance. What did the repair cost? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  11 interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/Maintenance/actions/workflows/checks.yml"><img src="https://github.com/bartytime4life/Maintenance/actions/workflows/checks.yml/badge.svg?branch=main" alt="Maintenance checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-a-shift"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/demo.html">Interactive example</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b> ·
  <b><a href="#try-a-shift">Run the sample app</a></b> ·
  <b><a href="docs/compact.png">Phone view</a></b>
</p>

# Maintenance · Industrial plant desk

**What does one bearing change?** Change the number of bearings issued and compare the job cost with the stock left.

[Try the offline example](docs/demo.html). Choose **Download raw file** on GitHub and open the saved HTML in your browser. It uses fictional records and needs no account or installation.

![Sample plant shift overview with the overdue press inspection and low stock count](docs/workspace.png)

Track equipment, work orders, spares and downtime for one plant. Node.js 24 with built-in SQLite. No package installation, external fonts or hosted inference required.

This repository builds on the [original industrial plant app](https://github.com/bartytime4life/Maintenance-/tree/7f5e8817883da315b7f214f7aea83bbe341a9fac/plant). The standalone facilities walkthrough remains in that repository.

## Try a shift

Run **Demo.cmd** on Windows or `node server.mjs --demo` and visit [the sample plant](http://127.0.0.1:4389/). Stop with Ctrl+C. Demo work disappears on exit and cannot send Workflow tasks.

1. Open the overdue press inspection. Issue one bearing and check that the cost increases by $18.50. Assign a technician, mark Complete, enter a note, minutes down and labor in cents. Look in History for the result.
2. Open Equipment and choose CV-02 on the floor map. Review the rising vibration readings and print a QR label. The QR opens that asset in the phone’s normal browser. A loopback demo label works only on the server machine.
3. Open Parts. Prepare a purchasing review for the low bearing stock. Inspect the draft in Business apps. Receive stock using a unique receipt line reference per SKU.
4. Register your own equipment. X increases to the right and Y downwards on the 3–97 schematic grid. Give each tag its own location. Move equipment from its service plan. Use the equipment list when labels overlap.
5. In **Work orders**, filter by status and search by technician, priority, equipment, task, note or suite ID. Urgent work comes first, followed by High and Normal, then earliest due within each group. Save cumulative minutes and labor while waiting for parts. The dashboard includes costs and downtime from open work.
6. In **History**, select **Export all orders** for a CSV of open and completed jobs, including repair notes and costs in dollars. Store exports with the same care as the database.

## Start a private pilot

On Windows, **Launch.cmd** starts the persistent app. It uses CMMS_USERS if set. Otherwise it prompts you to define a user and password for this run. Anyone able to launch the app under the same Windows account can set new credentials and access the same database. Restrict access to the account and data folder.

Use a dedicated OS account and a protected local data folder. Run this in PowerShell from the extracted folder with Node 24 installed.

```powershell
$credential = Get-Credential -Message 'Choose a Maintenance user and a new 14+ character password'
$users = @{}
$users[$credential.UserName] = $credential.GetNetworkCredential().Password
$env:CMMS_USERS = $users | ConvertTo-Json -Compress
node server.mjs
```

Visit [Maintenance](http://127.0.0.1:4388/). For more users supply a JSON object mapping distinct usernames to passwords through the service environment. Names use 2–36 letters, digits, underscores, hyphens or periods. Keep secrets out of source control, logs and shared files. All users can edit all records, see Workflow data and send prepared tasks. Sessions expire after eight hours. Restart to change access. Use only with a small trusted team.

- CMMS_HOME defaults to .maintenance-desk under the server user's home. Set it outside repositories, shared publication folders and sync drives. Stop the server before copying the entire folder for backup. Test a copy with a separate home and port and all integrations disabled. Verify equipment counts and a completed order before recovery.
- CMMS_ZONE defaults to America/Chicago. CMMS_PORT defaults to 4388. For phones use a private HTTPS reverse proxy on the same host. Set CMMS_ORIGIN to the exact HTTPS origin without a trailing slash, preserve the public Host and Origin, and proxy to 127.0.0.1:4388. Restrict access to the plant network. Verify sign-in on a phone before printing permanent labels.
- SQLite holds one versioned JSON document per installation. Conflicting updates are rejected. Refresh and review before retrying. The full history loads into memory. Benchmark before expanding beyond a pilot.

## Build and recover

Run `npm run build` to syntax-check and copy the application into `dist/Maintenance`. Windows also creates `dist/Maintenance.zip`. Extract before starting. Node.js 24 is required on the destination computer.

### Central Storage Backup on Windows

1. If you already have [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup), update it to a version supporting Maintenance. Setup preserves existing installations and schedules. Otherwise the bundled installer verifies and extracts CentralStorage.zip beside Maintenance. Setup may download Node 24 and Python 3.13+ if needed.
2. Run **Install.cmd** under the Windows account that runs Maintenance. Direct `npm install` also requests setup. Start **Launch.cmd** with the intended CMMS_HOME. A normal server launch requests a suite backup after the server starts listening. Setup failures leave Maintenance running. Check Central before relying on coverage.
3. In Central, run `python live.py check` and look for both `projects/Maintenance` and `maintenance/desk.sqlite`. Confirm a verified archive under `%USERPROFILE%\Central Storage Backups`. Central remembers the active data folder for scheduled backups. Keep one active plant per account and store credentials outside the project. Central includes the project files in the archive.
4. For a drill, use Central to restore into a new folder. Set `$env:CENTRAL_BACKUP_ON_START='0'` before launching the recovered server so the drill cannot change the registered home. Point CMMS_HOME at the recovered `data\maintenance` directory, use a separate port and leave Workflow disconnected. Check a known order, its parts and its cost.

Demo mode skips registration and backup. Setting `CENTRAL_BACKUP_ON_START=0` or `CI=true` skips Windows setup and launch requests. Existing scheduled tasks continue independently.

### Standalone snapshots

For an additional snapshot, run the following under the server account with the same CMMS_HOME. Choose a protected location on a separate drive.

```powershell
npm run backup -- "E:\Plant backups"
```

Each run writes a new folder with a consistent SQLite snapshot, even while the app is running. Use only copies reported as verified. Keep the server configuration separately. Follow the drill above using the snapshot folder as CMMS_HOME. Stop both servers before switching the live CMMS_HOME to a verified copy. Preserve the old folder and reconcile any outstanding Workflow handoffs before resuming sends.

## Automatic restarts and draft recovery

The [Windows Business Suite installer](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.exe) enrolls Maintenance for updates. If Maintenance was already running before this feature was installed, save your work and relaunch once. Subsequent revisions restart the enrolled server after requests finish and open tabs acknowledge the update. A suspended tab can delay that restart. Closed apps stay closed. The demo and standalone copies outside the enrolled folder do not restart automatically.

After a restart, sign back in with the same username on the same plant database. Open **Drafts** to review unsaved work orders, repair notes, equipment, readings, stock movements or handoff selections. If the plant revision or form changed, copy the recovered values into a current form after reviewing them. Nothing is submitted automatically. Saving the form or discarding its draft clears that copy.

Drafts use browser storage and Central’s local Drafts folder. To mirror them, open **Central Storage Backup → Draft recovery → Connect Google Drive** and select the private My Drive folder managed by Google Drive for desktop. Use **Google Drive draft sync → Check now** to confirm upload. For recovery on a different host, connect the same Drive workspace and use the same plant database and username. A new empty plant has a different ID. Drive drafts do not move posted records or provision accounts.

Use a private Windows account and browser profile. Draft files contain readable form data. Login fields, passwords, hidden inputs, local AI prompts and the demo are excluded. Keep secrets out of notes. When Drive is offline the app keeps local drafts and retries. Select **Use local drafts only** in Central to stop future mirroring.

## Connect Workflow

Configure [Workflow](https://github.com/bartytime4life/Workflow/blob/main/docs/setup.md) with its shared site folder and optional Sales export first. Use a dedicated non-viewer Workflow account with permission to create manual tasks. Supply these environment values to Maintenance before starting.

| Setting | Value |
| --- | --- |
| WF_URL | http://127.0.0.1:4370 on the same server or the exact private HTTPS origin |
| WF_SITE | The site identifier from site.json |
| WF_LOGIN and WF_PASSWORD | Dedicated Workflow account credentials from the service environment |

Confirm the site and login before starting. The database pins this pair at first configuration to protect retries. Preserve them across restores. Use **Business apps → Refresh Workflow** to read the six feeds, tasks and sales document chains. Refresh runs Workflow's own normal board reconciliation. Configure Workflow's HTTPS app URLs for phone links. Review missing and stale feeds there. A snapshot lasts until the next refresh or reload.

Enter a published order or document ID in a work order's Suite record ID field, save and refresh Workflow to see matching records. Prepare a draft from the order or low stock list. Review the frozen text before **Send to Workflow**. The task includes the Maintenance author and is created by the dedicated account. Retry the same draft after a timeout. Review the task number and refresh for status. Changed records require a new draft.

| Destination | Workflow duty | Review |
| --- | --- | --- |
| Purchasing Manager | buyer | Parts and sourcing |
| Shipping & Receiving | receiver | Arrival or shortage |
| Production Demand Desk | planner | Downtime and schedules |
| Sales | requester | Order commitments |
| Accounting | payables_clerk | Labor and material costs |
| Operations | site_admin | Exceptions |

Workflow reads the suite's published records. Maintenance keeps its own records locally and creates no new outbox type. Continuing Education & Training and Compliance & Safety have no configured Workflow feed here. Assignment does not verify technician qualifications.

These are manual review tasks. Each business app owns its transactions. No automatic ordering, receipt posting, journal entries, production changes, payments or machine commands. Closing a task and closing a work order are separate decisions. Maintenance stock changes only on local issue or receipt.

## Scheduling and local assistance

Opening or refreshing the desk and saving changes checks for due work in the next seven days. PM recurs from completion. Vibration readings use whole mm/s, one per date in increasing date order. A reading at the site limit triggers review. Three strictly rising readings project the limit from the first-to-last slope, rounded up to whole days within a year. A review remains open until completed. This is a simple trend estimate, with no sensor polling or failure probability. Have a qualified person choose equipment-specific limits and verify alerts.

Optional local analysis uses an already installed Ollama model on 127.0.0.1:11434. Use a local-only Ollama installation with cloud features disabled. Set CMMS_MODEL to the installed tag, for example qwen3:8b. Only an explicit request submits the selected machine name, symptoms, last five readings and up to five completed jobs. Answers are advisory and are never executed. Follow approved plant procedures and manufacturer guidance.

## Verification

Run `python test_central.py` with Python 3.13+ and Node 24 for the bundled backup drill. It uses temporary servers, a simulated startup request and a real Central archive and restore. No scheduled task is created. To refresh the bundled installer, run `python bundle.py Maintenance ../Maintenance` from a current sibling Central checkout, then rebuild and rerun the drill.

Run `npm test`. To include the real Workflow integration test, set WORKFLOW_SOURCE to an absolute path to a trusted Workflow checkout before running tests. It creates a temporary fictional site and board, checks six feeds, retries each task and rejects a wrong site. It never needs real account credentials. Local AI tests use a simulated response.

For deployment acceptance, check phone and desktop layouts, scan a printed label over private HTTPS, verify a real local model response, test backup restoration and reconcile a fictional handoff in each configured app.

QR rendering uses the bundled QRCode sources from qrcode-terminal 0.12.0. See QR-LICENSE.txt for notices.
