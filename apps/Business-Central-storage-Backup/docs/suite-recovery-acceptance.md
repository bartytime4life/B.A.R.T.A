# Business Suite recovery acceptance

Status: HOLD — acceptance evidence required. This is a review checklist, not a release certificate.

Central is the infrastructure product; thirteen departmental applications have separate recovery obligations. The README's seven-app shared-site drill is not sufficient to establish full-suite recovery.

| Product | Recovery acceptance |
|---|---|
| Sales | Known order and stable line IDs |
| Production Demand Desk | Known plan, inventory and shortage |
| Purchasing Manager | Order, partial receipt and outstanding balance |
| Shipping & Receiving | Shipment and matching original outbox |
| Accounting | Known journal, balanced trial balance, separate desktop/server coverage |
| Operations | Reconcile restored shared site |
| Workflow | Task history and retry identity |
| Maintenance | maintenance/desk.sqlite; known work order, parts and cost |
| Compliance & Safety | safety/safety.sqlite; known closed record and notes |
| Continuing Education & Training | training/training.sqlite; known transcript and renewal |
| Payroll | payroll/payroll.sqlite; known approved payroll and its history |
| Employee Portal | portal/portal.sqlite and portal/files; known entry with its picture, and a sign-in |
| Product Support | support/support.sqlite; known case with its messages, and a registered serial number |
| IT Helpdesk | launcher/helpdesk/tickets.sqlite; known ticket and full history |
| Marketing & Advertising | launcher/marketing/campaigns.sqlite; known campaign and full history |
| Central Storage & Backup | Archive verification, installation manifest, configuration and recovery receipts |

## Evidence gates

1. Pin source commits and installer artifact hash. Record installed and enrolled applications separately; a demo or installed shortcut does not prove a persistent database is protected.
2. Use a disposable Windows account or isolated host with fictional records, no live data, no external integrations, no sync destinations and no automatic startup backup requests. Check scheduled tasks independently.
3. Compare `python live.py check` output with the expected persistent application inventory. Record absent databases explicitly; do not silently count them as protected. Inspect archive database entries and verification results.
4. Restore into a new private directory using the documented archive-specific restore command. Do not reuse existing destinations or redirect live services. Consult each application's recovery guide for its data-home overrides; ensure all resolved paths point to the isolated copy before launching.
5. Verify each row above, then exercise interrupted backup, duplicate retry, retention and repeated launch scenarios. Preserve original backups. Record expected versus observed results, source commit, artifact hash, archive identifier, timestamps and failures.
6. Verify desktop and server Ledger separately. Verify Maintenance, Safety, Training, Payroll, Employee Portal and Product Support enrollment and restore independently of the seven-app shared-site drill. Keep Safety loopback-only until authenticated deployment is accepted.
7. Keep HOLD if any coverage, integrity, recovery or isolation gate is missing. No automatic promotion or production cutover.

## Check the rehearsal archive before restoring

From the Central source directory, run `python recovery_inventory.py "C:\Rehearsal\archive.zip"` with the actual path to a trusted fictional live archive. Use a private, isolated, unsynced directory with space for a temporary unpack beside the archive. Compare the reported SHA-256 with the separately recorded backup receipt. Keep the report private.

The command runs Central's existing verification and checks the inventory for this full Windows exercise. Exit 1 lists gaps. For example, an unopened app can have a project folder without any saved records. Exit 2 indicates a command or verification error. Stop and resolve failures before continuing. A partial or older backup can still be useful for individual recovery.

Exit 0 means the inventory checks passed. The decision stays HOLD. A file in the outbox or Portal folder alone cannot prove that it belongs to the expected shipment or employee. Check the records in the table, both Ledger modes, isolation, recovery scenarios and human sign-off separately. This source tool does not change scheduled backups or installed software.

### Read the evidence

Add `--summary` for a short checklist. The default JSON includes a row for every product. Supply `--revision <commit>` from your build receipt. That label is operator supplied. Compare the archive hash separately. The report omits customer names, shipment IDs, picture contents and local installation paths.

- Installation and version flags describe the archived updater registration. Helpdesk and Marketing share the B.A.R.T.A launcher entry. A source registration describes the backup configuration at capture. Central's own settings have no separate source entry.
- A verified copy means the selected file passed archive checks. For Accounting the row identifies the directory database. The additional inventory check requires a book. Still reconcile both Ledger modes and actual journal totals.
- For Employee Portal, use an entry with an attached picture. The check links item data to file metadata and verifies the upload size and image signature. Open the expected picture on the isolated host to confirm its identity and contents.
- Keep a shipped order in the exercise. Shipping checks the site, manifest, shipment batches, recorded bytes, hashes, publisher journal and current shipped lines. Confirm the expected order and recipient separately.
- Older manifests without a project list use Central's seven original project names. Missing evidence remains visible. A partial archive can still support individual recovery.
- Restore and human sign-off remain unknown in this report. Record them separately after a fresh restore. Keep HOLD until every gate above has evidence.

### Replay the offline exercise

From the repository root with Node 24 and Python 3.12 or newer, run `python release/recovery_records.py`. Save stdout privately as JSON. CI supplies the checkout revision through `GITHUB_SHA`. This exercise uses a new temporary tree and no installed apps, network services or scheduled tasks.

The exercise uses a minimal Shipping database and the real publisher, Portal store and file metadata, and a Workflow board with an assigned task. It unpacks into a new folder, removes one publication there, and retries twice. It checks the batch digest, picture bytes, task identity, assignment and history. Only these three fixture stores receive a restore flag in the exercise output. The other rows remain unknown. This test does not enter orders through the UI, issue invoices, authorize payments or complete Windows acceptance.

## Source references

- [Central README](../README.md), [live inventory](../live.py), [archive validation](../backup.py)
- [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/README.md)
- [Safety](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/README.md)
- [Training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/README.md)
