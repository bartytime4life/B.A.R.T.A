# Phase 7Z · Local publisher observation

**Draft. Hold production.** This is a read-only evidence monitor for four outboxes. It cannot import invoices, reserve stock, approve work, change a publisher or authorize financial activity. The existing full reader remains authoritative at approval. The separate five-minute Workflow history follow and full reporting paths still exist. A fast monitor does not accelerate those paths.

## Operator exercise

Use a new synthetic Workflow home and a new fictional site. Sign in as a manager. In Integration Command Center open Publisher monitor. Inspect a publisher once or select an interval and start observation. One publisher takes one turn at a time in round-robin order. Inspect the pending batch count, last successful check, oldest batch verification, retries and receipt. Ask BARTA “Which applications are behind?” for the last samples. Refresh after another manager acts. Pause observation before closing the workspace. Closing the panel alone stops UI polling, not the server timer. Session expiration, logout or revocation stops observation on the next turn. Process restart always defaults off. Start again explicitly to resume durable cursors.

An observed feed means the published manifest matched the local cursor at the indicated sample. It says nothing about unpublished changes, delivery truth, stock balances, Ledger books.json, accounting approval or application uptime. An idle sample checks file metadata, not every byte. No result means unknown. Never approve using a saved observation.

Retry delays begin at 5 and 10 seconds and are subject to scheduling. Three failures quarantine one feed. Preserve files and logs, inspect the owner, verify sequence, contract version, batch sizes and checksums, then restore the original publication or publish the missing contiguous revisions. Inspect that publisher manually to retry. Changed historical hashes require reconciliation. Never delete checkpoints to force acceptance.

## Contract and recovery

See src/reader.mjs, lib/observer.mjs, server.mjs and public/fabric-view.js. The observer uses existing 0.2.x validation. Each turn scans one manifest and file metadata. One batch of at most 10,000 rows and 8 MiB is read per turn with a 4 MiB manifest budget. Larger inputs require publisher-side splitting or the existing full review. Changed file stamps trigger rechecks. After one hour batches become eligible for rolling revalidation. Backlogs can extend the audit duration. This is synchronous local I/O. No latency guarantee for slow drives. Observation is not a consistent multi-owner snapshot.

Board settings under observe:v1 retain content receipts, per-ID revision heads, batch starting revisions and cursor metadata. Each accepted batch commits atomically. No raw business rows are copied. Idle timestamps stay in memory. Restoring a backup restores the last durable sample. Reconcile against matching outboxes and run full verification before use. The fixture recovery test restores only Workflow SQLite with unchanged synthetic publishers. Retain a matched pre-upgrade backup. Stop observation, close Workflow, verify backup copies, then upgrade Workflow readers and UI together. Older builds ignore the new settings. Preserve them on rollback. Do not mix unrelated site histories.

## Integration coverage

Reviewed the root inventory and app guides at c3a6973. This is a contract-level audit. Only the four owner paths ran through the new observer. Existing integration tests are separate.

| Application | Scope and remaining dependency |
| --- | --- |
| Sales | Orders reach Desk through existing handoff. No independent Sales freshness cursor. |
| Production Demand Desk | Observed. Order revisions, changes, gaps and scale tested. |
| Purchasing Manager | Observed. Reservation remains a separate approval. |
| Shipping and Receiving | Observed. Delivery confirmation remains owner evidence. |
| Accounting | Ledger outbox observed. Books and reviewed invoice files require separate reconciliation. |
| Operations | Full reader and discrepancy reporting remain independent. |
| Workflow | Hosts observer. Existing checkpoints and approvals unchanged. |
| Maintenance | Existing equipment evidence only. No observer cursor. |
| Payroll | No payroll observation or approval. Runtime unverified. |
| Continuing Education and Training | Existing qualification checks only. No new cursor. |
| Employee Portal | Task handoffs do not certify upstream freshness. |
| Compliance and Safety | No owner contract in the four feeds. |
| Product Support | Existing downstream order references only. |
| Central Storage Backup | Verify installed backup coverage separately. |

## Reproduce

Use Node 24 from apps/Workflow and unset live site configuration. Set CENTRAL_BACKUP_ON_START=0 for synthetic servers.

    node --test --test-isolation=none test/observer.test.mjs test/fabric.test.mjs test/sync-capacity.test.mjs
    node scripts/observer-bench.mjs --smoke smoke.html
    node scripts/observer-bench.mjs --million acceptance.html

Use new output paths. The large run can consume over a gigabyte of temporary storage and substantial RAM. Measurements cover generated local files, four publishers, distinct additional demand IDs in 1,000-row batches, 78 seed events and one appended revision. The observer and full reader agree on event counts. The full reader materializes all events while the observer retains evidence indexes. The benchmark drains without scheduler sleeps. CPU is process time, peak RSS is cumulative, growth uses SQLite page counts, writes count changed rows. File metadata, manifest scans and index size still grow with history. The interactive year simulation and SQLite replay are independent from recorded timings.

## Release gates

- VERIFIED locally on synthetic files: bounded incremental observation, no idle row writes, revalidation, duplicate rejection, failure isolation, rollback, restored cursor and replay.
- PARTIALLY VERIFIED: manager controls, readiness and Ask BARTA, single-writer continuity, existing business integration. Check CI for actual platforms and skips.
- NOT IMPLEMENTED in this change: streaming invoice staging, cross-owner transaction coordination, selective business projection updates, complete 25-step workflow, relationship map and automated all-app recovery.
- BLOCKED from production: prove sustained load, independent end-to-end reconciliation, verified multi-app restore, real platform coverage and a storage budget. Preserve human approval throughout.
