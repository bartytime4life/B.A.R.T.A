# Integration pilot · order to cash

## Decision and scope

Use the existing verified shared-folder reader, Operations reconciliation and Workflow SQLite transaction boundary. This is a local, manager-operated mirror of selected publisher metadata and reviewed customer mappings. A completed checkpoint proves local receipt of those revisions only. It cannot establish that every department saw an update, equipment was safe, a shipment arrived or a bank settled a payment.

[Ownership](../alignment/ownership.json) version 0.2.3 defines four publishers. The existing payment record refers to a vendor invoice. Counting it as customer cash would misstate the collection position. The separate JSON review contract below identifies customer remittances explicitly. It requires independent source review and has no write path to Accounting. The pilot does not infer a customer invoice from a purchase invoice, credit memo, order total or Sales CSV.

## Destination audit

Status describes this increment. A verified path means local code and synthetic tests. Installed business systems remain unverified. All connection health is checked on demand against configured sources. Compare timestamps against local freshness requirements. No universal time threshold or automatic discovery is assumed.

| Destination | Owned evidence → reader | Coverage and gap |
|---|---|---|
| Sales | Customer commitment → Desk demand | Partial. Existing filtered handoff, reviewed sale ID. No direct invoice feed. |
| Production Demand Desk | Demand and material requirements → dispatch and procurement | Verified selected revisions. Scheduling and production completion remain with Desk. |
| Purchasing Manager | Purchase order lines and goods receipts → material trace | Verified revision identity and reference links. No stock changes. |
| Shipping & Receiving | Shipment lines → demand dispatch | Verified. Uses existing cancellation, overlap and return rules. |
| Accounting | Vendor invoices and payments → supplier evidence | Partial. Customer collection uses manager-provided v1 references only. |
| Operations | Findings and reconciliation rules → manager | Verified on a freshly computed report. No daemon health inference. |
| Workflow | Decisions, staged revisions and receipts → History | Verified local checkpoints. History acceptance remains a separate action. |
| Maintenance | Equipment history → Pulse | Partial existing optional reader. No synchronization of repair commands. |
| Training | Qualifications → planning | Partial snapshot coverage. No direct employee exchange. |
| Compliance & Safety | Restrictions and inspections | Missing direct feed. Check source clearance. |
| Payroll | Hours and labor costs | Excluded. No pay records copied. |
| Employee Portal | Assignments and acknowledgments | Missing direct feed. No employee messages. |
| Product Support | Customer issues and warranty | Missing direct feed. No case details imported. |
| IT Helpdesk | Service incidents | Launcher workspace only. Network outages in this exercise are simulated. |
| Marketing & Advertising | Campaigns and lead outcomes | Launcher workspace only. Attribution remains unverified. |

See the [launcher audit](executive-audit.md), [reader](../../src/reader.mjs), [dispatch rules](../../src/dispatch.mjs), [integration adapter](../../lib/fabric.mjs), [server](../../server.mjs) and [contract tests](../../test/fabric.test.mjs).

## Data path

```mermaid
flowchart TD
  A[Desk demand] --> B[Material requirements]
  B --> C[Purchase orders]
  C --> D[Receiving evidence]
  A --> E[Dispatch reconciliation]
  F[Shipping lines] --> E
  E --> G[Manager preview]
  D --> G
  H[Customer invoice and remittances] --> G
  G --> I[Reviewed queue]
  I --> J[Local checkpoint]
  J --> K[History preview]
```

The model borrows duplicate-safe consumption from [transactional outbox guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html). Publishers retain their own durable evidence. The consumer stores exact site, module, type, ID and revision keys, status, event time and a record digest. Existing readers check batch identity and revision continuity. The adapter rejects divergent or missing revisions. [SQLite transactions](https://www.sqlite.org/lang_transaction.html) keep receipt, queue and checkpoint changes together. There is no distributed transaction, external message broker or separate network service.

## Setup and reconciliation

1. Back up the Workflow home and test restoration on an isolated copy. Configure the existing shared data root for a single site. Use a dedicated authenticated manager session. Keep files inside approved business storage. Start with the demo or an isolated synthetic site.
2. In Integration check feed dates and source findings. Missing or unverified publishers block staging. Select Refresh after an outage. No source polling runs when the view is closed.
3. For a customer match, prepare the full current v1 review file with Accounting. Use only approved references, no names, private notes or banking details. This illustrative file must use the actual configured site and an exact demand identifier.

```json
{"version":1,"site":"example-site","currency":"USD","rows":[
  {"sale":"SO-31","demand":"DS-2002","invoice":"INV-1","units":10,"totalCents":120000,
   "payments":[{"id":"PAY-1","cents":50000}]}
]}
```

4. Choose Preview changes. Check each sale, demand, invoice, quantity, payment ID and balance with the owner. The example leaves $700 outstanding. One sale, demand and invoice per mapping. Append payments in order. The review file is capped at 900,000 bytes in the UI. Use up to 100 demand rows. Split invoices, overpayments, credits, foreign currency and ambiguous identifiers require separate review. Omit a file to keep existing links.
5. Stage only a reviewed batch. Process next 100 commits one page. Run reviewed batch processes successive pages while the view remains open. Pause stops subsequent requests. One request may already be in progress. Reload and Resume after a restart. Concurrent edits and stale versions fail closed. Discard remaining retains delivered event fingerprints and does not commit unfinished customer mappings. Re-preview changed evidence. Never delete the checkpoint to bypass a conflict.
6. Compare completed mappings and findings. A zero balance without supported dispatch is still a review item. A complete local match only compares reported amounts and quantities. Ask BARTA supports sync health, pending work and exact demand IDs. Use History → Preview import to inspect synchronization receipts. Accept separately to append them to history.
7. For an incorrect link, Undo latest local mapping import requires a reason. It reverses the full latest mapping batch and invalidates the checkpoint. The prior and superseded records stay in local audit storage. It cannot reverse a payment or modify an external system.

## Recovery and limits

The pilot stores fabric:v1 keys in the existing settings table. No schema migration is needed. The state digest detects accidental changes. It is not a signature. Restrict database and backup access to trusted administrators. Before rolling back, pause the queue and preserve the database. Roll back Workflow server and assets together. Older versions ignore these keys. After restoration compare site, revision continuity and receivables against originals before resuming. The current adapter rereads and verifies the full source set for each page. Keep the reviewed mirror below 8,000 revisions and 100 demand rows. At larger volumes require paging of the publisher catalog, retention and incremental checkpoints.

## Measurement and release gates

Run `node scripts/fabric-benchmark.mjs` on synthetic data. The optional `--stress` run needs at least 9 GB free temporary space. A local Node 24 Linux run on memory-backed temporary storage measured preview / complete batch processing / duplicate reread in milliseconds at 100 revisions (2.5 / 3.4 / 1.6), 1,000 (7.7 / 78.8 / 7.8), and 4,000 (23.7 / 993.1 / 26.5). The test excludes UI pacing and file transfer. The steep increase reflects repeated full verification.

The separate SQLite capacity run reused projected payloads under synthetic unique keys. These are storage measurements only. Peak process RSS was 260,196 KiB. Network traffic and performance on physical office disks remain unmeasured.

| Rows | Added | Write ms | CPU ms | Duplicate 10k ms | Backup ms | Reopen and count ms | DB MB |
|---|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 10,000 | 7.4 | 7.4 | 5.0 | 4.4 | 0.3 | 3.3 |
| 100,000 | 90,000 | 67 | 70.9 | 4.6 | 18.1 | 0.9 | 32.7 |
| 1,000,000 | 900,000 | 675 | 675 | 4.7 | 139 | 6 | 331 |
| 10,000,000 | 9,000,000 | 7,142 | 7,139 | 5.3 | 1,668 | 60 | 3,357 |

The disconnected year replays the historical fixture through a simulated queue. The practice order advances on a separate scripted timeline. Restoring connectivity recomputes the exercise, not a real computer's queue. Before production prioritize an Accounting-owned receivables publisher and credit lifecycle, facility-specific permissions, actual offline transport with restore fencing, then prioritized queues, bounded retries, administrator-approved background sync and additional source adapters. Do not enable unattended exchange from this pilot.
