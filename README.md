<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Compliance &amp; Safety. Who owns the next inspection? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  11 interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/compliance-safety/actions/workflows/check.yml"><img src="https://github.com/bartytime4life/compliance-safety/actions/workflows/check.yml/badge.svg?branch=main" alt="Compliance &amp; Safety checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-it"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="#try-it">Try the sample</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/README.md">All guides</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b>
</p>

# Compliance & Safety

**The press guard inspection was due yesterday, somebody hurt a hand in the tube bender, and OSHA may have to hear about it by tomorrow. Who has each one?**

Compliance & Safety keeps that list for one site: incidents, near misses, hazards, inspections, obligations and the fixes that follow from them. Every record has one owner, one due date and a note about the evidence that closed it. It runs on one computer, with no cloud account and nothing else to install beside Node.js.

![Nine open sample records on a time line. Two are overdue and seven are due within the next 19 days. Each has one owner.](docs/images/due-dates.png)

*Fictional records from the built-in sample.*

## What it answers

| Page | What it answers |
| --- | --- |
| Register | What is open, who has it and when is it due? |
| Injury log | Was anyone hurt, does it go on the OSHA 300 log, and does OSHA have to be told? |
| Training | Who is missing training, and whose training runs out soon? |
| Chemicals | What hazardous products are here, and where is each safety data sheet? |
| Activity log | What changed, and when? |

![Fictional sample register](docs/register.png)

## Try it

Use Node.js 24 or later. Windows launchers can provision Node if needed. No npm packages are required.

| Mode | Windows | Terminal | Browser |
| --- | --- | --- | --- |
| Fictional demo | Demo.cmd | node server.mjs --demo | http://127.0.0.1:4411 |
| Persistent register | Launch.cmd | node server.mjs | http://127.0.0.1:4410 |

The Windows launchers open the browser. Stop with Ctrl+C. Demo changes disappear on exit. Demo never contacts Workflow. [Phone-width preview](docs/mobile.png)

1. Select **Overdue** and open the press guard inspection. Expand **Change owner or due date** to explain a reassignment. Add a progress note.
2. Close the inspection with a note identifying the evidence. Follow the related record to see the next inspection due 30 days after closure. Repeating inspections and obligations use fixed intervals of 7, 30, 90 or 365 days.
3. Choose **New record** to assign a follow-up. The record date identifies the event or the day an obligation was entered. Due dates can be in the past for backlogs. The computer's local calendar determines overdue status. Refresh after midnight.
4. Select **Reset** for all records, including closed ones. Search by ID, title, location, owner, reference or details. **Export CSV** downloads the current selection. Export from **Activity log** to include notes, changes and closure evidence.

5. Open **Injury log**. Choose the incident that nobody has checked and answer **Was anyone hurt?** Then open the hand injury to see the OSHA deadline and its linked action.

![Fictional injury log](docs/injuries.png)

## Injuries, actions, training and chemicals

**Injury check.** Every incident asks whether someone was hurt or made ill. The answers decide whether the case goes on the injury log under the federal rule, 29 CFR 1904. It goes on when it is work-related, a new case, and more serious than first aid. Check each incident within 7 days of hearing about it. Closed incidents can still be updated, because days away keep counting. Incidents recorded before this version show as not checked yet.

**Telling OSHA.** Add a death, hospital stay, amputation or eye loss to see the deadline: 8 hours for a death and 24 hours for the others, counted from when you learned of it. An incident cannot close until the report is recorded or you note why none is needed. The app does not contact OSHA.

**Log and totals.** The injury log shows one year with the totals needed for Form 300A, capped at 180 days a case. Enter the hours worked to see rates per 100 workers. Export or print it. It is a working list, not the official form. States with their own programs can have different rules, so check yours.

**Corrective actions.** Choose **Add action** on any open record. The first record cannot close until its actions are closed.

**Training.** Add people, then courses with the departments that need them and how many months they last. The table shows who is current, expiring within 30 days, expired or missing. This is a small safety list. The Continuing Education & Training app keeps its own records, and the two do not share data.

**Chemicals.** List each product, its label warning and where its safety data sheet is kept.

## Local operation and recovery

Use one server process and one trusted user on a private computer. There is no sign-in. Other users and programs on the same machine could access the register. Keep it on loopback. The injury log holds employee names and injuries, so limit who can use the computer, and keep medical details that the log does not need out of it. Protect exports and printed logs separately. This is a tracking tool with a local activity history. Its injury log applies the general federal rules to your answers. It does not replace advice on your case, submit regulatory filings or provide tamper-proof audit storage.

The default file is **Business Suite Data/Safety/safety.sqlite** under the user's home folder. Set SAFETY_HOME to a dedicated local directory outside source control and sync folders. SAFETY_PORT overrides the default port. A version check rejects stale writes from another tab. Copy any unsaved note before reloading. The full register and activity history load together, so use this edition for a small site.

Stop the server before copying the entire data folder to protected backup storage. Test recovery by setting SAFETY_HOME to a separate restored copy, disabling Workflow settings and starting on an unused port. Verify record counts, a closed record and its notes before switching folders. CSV downloads omit internal state. Keep the SQLite backup.

## Business Suite

Use **Related reference** for a Maintenance equipment tag or work order, Training course, Sales order, Production schedule, Purchasing order, Shipping receipt, Ledger document or Operations finding. These are manual references. This app owns its register and leaves the shared site feeds and neighboring databases untouched.

### Business Suite installation and backup

Download the [Windows suite setup script](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**. Do this once to add the Start menu shortcut and enroll in updates. If Central is already installed, let it update first. For a standalone copy run **Install.cmd**. An older Central installation without Safety support needs updating before registration.

On Windows a normal start requests a Central Storage Backup in addition to scheduled backups. Demo mode skips registration and backup. Set CENTRAL_BACKUP_ON_START=0 to disable startup requests, including during recovery tests. Scheduled tasks run independently. Central archives include the injury log and any sensitive notes, and copy them to configured sync destinations. Check those destinations before entering real data.

Use an absolute SAFETY_HOME for a custom location. On startup Central registers the location in **Central Storage Backups/safety.json** under your profile so scheduled tasks can find it. Check Central's **python live.py check** output for **safety/safety.sqlite** and verify a new archive. Recover into a new directory, then point SAFETY_HOME at a private copy of **data/safety** with startup backups disabled. Check the activity log before returning to service. Unsaved edits are stored separately from the posted register.

### Optional Workflow handoff

Configure a dedicated Workflow account with permission to create manual tasks. Set these values in the persistent server's environment before starting. Keep credentials outside the repository.

| Variable | Value |
| --- | --- |
| WF_URL | Exact origin without trailing slash, such as http://127.0.0.1:4370 or a trusted private HTTPS origin |
| WF_SITE | Expected site identifier from site.json |
| WF_LOGIN | Workflow account login |
| WF_PASSWORD | Workflow account password |

Open an active record and choose **Send review to Workflow**. Confirm the destination. The server checks the site and creates a site admin review task with a generic title, CS reference, due date and urgency. High priority sets urgent. Names, locations, notes and descriptions stay local. Check the task number in the activity log. Later changes and closure are independent in each app.

If delivery is uncertain, check Workflow for the CS reference before editing or retrying. Retry with the same account and unchanged record. Workflow uses the stored request ID to recognize a duplicate.

## Development

Run **node --test** for storage, upgrade, injury rule, training, recurrence, HTTP and simulated Workflow tests. Run **node scripts/layouts.mjs** to walk every page in a browser at three widths. It needs Playwright. Add **--screens** to renew the pictures. People, courses, chemicals and hours are stored in the library table beside the register, so an older version can open the same file without losing them. Run **node --check public/app.js** to check browser syntax. CI runs on Windows and Linux. The launcher, local HTTP serving pattern and date helpers follow Continuing Education & Training. The optional handoff follows Maintenance and Workflow's manual task contract.

## Updates and draft recovery

Save your work and relaunch once when upgrading from a version without restart support. After that, enrolled Business Suite installations restart automatically after updates when requests finish and open tabs are ready. Bring suspended tabs to the foreground if an update waits. Restart standalone servers manually.

New records, notes, revisions, people, courses and chemicals can be recovered in the same Safety register. Injury details are never kept as drafts, so finish those in one go. Safety uses a shared local register without individual logins. Anyone using that register can see its drafts.

Open **Central Storage Backup > Draft recovery** to mirror local drafts to a private Google Drive for desktop folder. Anyone with folder access can read these files. Offline edits retry when the folder returns. Use **Drafts** to resume or discard an edit. When saved data has changed, copy the draft text into a fresh form after reviewing the current record. Recovery never submits a form. Demo edits are excluded.
