# Phase 8A · Order review and recovery

Draft for isolated synthetic review. No production activation. The journal records reviewed evidence for a single demand. It does not settle an invoice, coordinate distributed writes, confirm customer acceptance or certify profitability.

## Manager exercise

Use Workflow on a new synthetic site with CENTRAL_BACKUP_ON_START=0. Open Integration Command Center, then Order journal and resumable Ledger upload. Select a USD Ledger v2 export, a v3 envelope of v2 parts or a job snapshot. Choose Upload or resume. Reselect the identical file after a restart. A conflicting file or checkpoint requires explicit discard. One workspace is retained per site and manager until consumed or discarded. Protect backups as private financial evidence.

Review the mappings on every page before staging. Advance the reviewed queue to completion. Upload the matching job snapshot again to inspect costs against that checkpoint. Enter an exact demand ID, inspect source revisions and record reviewed evidence. Replay history even when publishers are offline. Ask BARTA “DS-2002 booked result” with the matching job evidence selected. A stale checkpoint requires new review. Never use a historical amount as current evidence.

## Boundaries

- Browser hashes 32 KiB slices and sends them in order. A SHA-256 digest of concatenated fixed-width chunk hashes binds the entire ordered file. It detects changes and does not authenticate an exporter. Retries require identical bytes. Existing request limits remain. Final assembly and parsing still use memory up to the staged file budget plus parsed objects. Limit 12 MiB, 100 parts, 500 invoices per part, 10,000 total. Sealing verifies transport and envelope. Preview and stage perform business validation across parts. This is chunked transport, not constant-memory financial reconciliation.
- The board transaction protects each chunk, stage and journal append separately. Journal IDs bind site and demand. Entries include reviewed checkpoint, previous receipt, actor, source fingerprints, production proof, invoices, credits, reversals and selected job. The evidence digest is reproducible. Receipt timestamps distinguish reviews. Replays verify chain and head. History loads the whole selected chain. No external signature or independent recovery watermark.
- The order must have a single Sales link, complete production, material and purchasing references, shipped units matching fulfilled and invoiced units, Shipping delivery status, balanced receivables and matching job postings without reported gaps. Booked result is limited to the supplied USD job. This does not verify full cost attribution, supplier settlement or separate customer acknowledgement. Unknown costs withhold the result. Corrections require a new explicit review. No automatic journal writes on publisher changes.
- First revisions previously required a zero-valued seed per ID. A new all-first batch stores one startsAtOne flag in the checksummed cursor. Mixed and legacy batches use their original seed lookup. No existing keys are removed. For downgrade, stop observation and preserve the entire database. Old observers cannot recheck compact batches. Test restoration of matching pre-upgrade copies in isolation before reverting and reconcile all subsequent evidence. Never replace a live database with a stale backup.

## Coverage and verification

Reviewed the 14-app inventory and contracts at 7657e9b, following the [publisher matrix](publisher-observation.md). No owner schema changed. These are integration boundaries, not certification of every app.

| Application | Review scope |
| --- | --- |
| Sales | Full reference from Demand Desk, no customer identity inference |
| Production Demand Desk | Demand, fulfillment, requirement references |
| Purchasing | Purchase and receipt links, no new stock writes |
| Shipping and Receiving | Line allocations and delivered status, no separate acceptance proof |
| Accounting | Receivables, credits, reversal, job entries and sibling synthetic export |
| Operations | Existing reconciliation and unchanged shared reader |
| Workflow | Manager controls, checkpoints, journal, production and Ask BARTA |
| Maintenance | Existing runtime evidence only |
| Training | Existing qualification checks only |
| Payroll | No new labor postings |
| Employee Portal | No new employee synchronization |
| Compliance and Safety | No change to clearance authority |
| Product Support | No satisfaction evidence inferred |
| Central Storage Backup | Separate installed backup tests, no full cross-owner replay claim |

Run from apps/Workflow with Node 24 and fictional inputs only.

    node --test --test-isolation=none test/order-journal.test.mjs test/observer.test.mjs test/sync-capacity.test.mjs
    node scripts/order-lab.mjs review.html
    node scripts/observer-bench.mjs --million
    npm run test:suite -- ..

Use a fresh output path. The last command requires sibling apps and Accounting test dependencies. The offline lab generates five application reviews from synthetic inputs. The sibling exercise uses a separate synthetic Python Ledger export. Neither is a complete 40-step production run.

## Matched local benchmark

One Linux Node 24.11.1 trial per implementation using the unchanged publisher benchmark. One million added Demand IDs, 78 seed records, one correction. Peak RSS covers the whole benchmark process including the independent full reader. SQLite changes are changed rows, not disk writes.

| Measure | Before | After |
| --- | ---: | ---: |
| Database growth in bytes | 742264832 | 336662528 |
| Cold changes | 2002252 | 1002195 |
| Cold elapsed ms | 20498.66 | 18017.21 |
| Cold CPU ms | 20584.58 | 18105.85 |
| Process peak MiB | 869 | 838 |
| Idle ms | 6.04 | 6.34 |
| Correction ms | 7.30 | 6.33 |

Verified locally with synthetic data: interrupted staging and retry, duplicate checks, matching corrections, competing reviewer rejection, journal rollback, history restoration, reversal and replacement, 10,000-invoice allocation and integer control totals. Partial: one demand lifecycle, single-writer reservations, observation and recovery. Unverified: sustained concurrency, physical disk I/O, macOS and consistent multi-owner restore. Not implemented: cross-owner delivery and compensation, complete multi-line attribution, incremental business projections, true streaming final reconciliation, enterprise graph and full 40-step workflow. Keep release on hold.
