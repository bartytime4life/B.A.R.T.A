# Compliance & Safety

A local register for incidents, near misses, hazards, inspections and ongoing obligations. See who owns each follow-up, what is overdue and what evidence closed the record.

![Fictional sample register](docs/register.png)

## Try it

Use Node.js 24 or later. No package installation is required.

| Mode | Windows | Terminal | Browser |
| --- | --- | --- | --- |
| Fictional demo | Demo.cmd | node server.mjs --demo | http://127.0.0.1:4411 |
| Persistent register | Launch.cmd | node server.mjs | http://127.0.0.1:4410 |

The Windows launchers open the browser. Stop with Ctrl+C. Demo changes disappear on exit. Demo never contacts Workflow. [Phone-width preview](docs/mobile.png)

1. Select **Overdue** and open the press guard inspection. Expand **Change owner or due date** to explain a reassignment. Add a progress note.
2. Close the inspection with a note identifying the evidence. Follow the related record to see the next inspection due 30 days after closure. Repeating inspections and obligations use fixed intervals of 7, 30, 90 or 365 days.
3. Choose **New record** to assign a follow-up. The record date identifies the event or the day an obligation was entered. Due dates can be in the past for backlogs. The computer's local calendar determines overdue status. Refresh after midnight.
4. Select **Reset** for all records, including closed ones. Search by ID, title, location, owner, reference or details. **Export CSV** downloads the current selection. Export from **Activity log** to include notes, changes and closure evidence.

## Local operation and recovery

Use one server process and one trusted user on a private computer. There is no sign-in. Other users and programs on the same machine could access the register. Keep it on loopback. Avoid sensitive personal or medical information. Protect exports separately. This is a tracking tool with a local activity history. It does not determine reporting requirements, submit regulatory filings or provide tamper-proof audit storage.

The default file is **Business Suite Data/Safety/safety.sqlite** under the user's home folder. Set SAFETY_HOME to a dedicated local directory outside source control and sync folders. SAFETY_PORT overrides the default port. A version check rejects stale writes from another tab. Copy any unsaved note before reloading. The full register and activity history load together, so use this edition for a small site.

Stop the server before copying the entire data folder to protected backup storage. Test recovery by setting SAFETY_HOME to a separate restored copy, disabling Workflow settings and starting on an unused port. Verify record counts, a closed record and its notes before switching folders. CSV downloads omit internal state. Keep the SQLite backup.

## Business Suite

Use **Related reference** for a Maintenance equipment tag or work order, Training course, Sales order, Production schedule, Purchasing order, Shipping receipt, Ledger document or Operations finding. These are manual references. This app owns its register and leaves the shared site feeds and neighboring databases untouched. It is independent of the Central Storage Backup installer and daily backup jobs.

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

Run **node --test** for storage, validation, recurrence, HTTP and simulated Workflow tests. Run **node --check public/app.js** to check browser syntax. CI runs on Windows and Linux. The launcher, local HTTP serving pattern and date helpers follow Continuing Education & Training. The optional handoff follows Maintenance and Workflow's manual task contract.
