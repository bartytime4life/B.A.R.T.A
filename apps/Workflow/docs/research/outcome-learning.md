# Delivery evidence and forecast learning

## Scope and audit

Main a2c4daf includes #91, #93, #94 and #95. #95 passed six PR and six push workflows. #92 merged to review/resource-checks. Shift handoff and a complete 7T foundation remain unverified on main. Neither is required to read Shipping. This increment extends the [shortage watch](shortage-watch.md) and [execution register](execution.md). No changes to the producers or production databases.

## Manager workflow

1. Freeze the future schedule under Executive → Prevention. New forecasts retain item, site day, time zone and deadline in existing checksummed settings. Retain the original publication history and Board backups. A saved forecast is never replaced on retry.
2. Reopen Prevention after publication. The manager forecast route replays the verified snapshot using existing Operations dispatch and return rules, with no journal writes. Learning Center is separate from manager-reported outcomes. It shows coverage, mean absolute late-unit error, signed bias, false alarms, misses, average true-warning lead and change between adjacent ten-case error windows in issuance order. Paired stress comparisons use only the same matured orders. Missing evidence never counts as zero lateness.
3. Filter by product, facility and elapsed due window. Select an Ask BARTA question to see the supporting order revisions. Review returns in Shipping and Demand Desk. A missing arrival stream blocks scoring even if no returns are expected. An overdue update can change the current projection. Reload after correction. The digest identifies the full delivery projection excluding read time, filters and decision context. It is not a signature or an archive.
4. Review closed decisions sharing a frozen source basis separately. Approval, owners, close time, planned and reported costs and units are sourced from checked register heads. Snapshot identity alone cannot prove causality or support per-order cost assignment. No invoice, credit, margin or realized savings is inferred.

## Evidence rules

- Reconcile only complete orders with unchanged quantity, product, site, zone and due day. Older forecasts without frozen scope, partial modeled orders, cancellations, returns awaiting review, active returns, unmatched quantities and conflicting manager reports remain unscored. A cancelled return needs corresponding Desk correction. Current delivered revisions must account for all units. A shipment alone never proves receipt.
- Shipping records the update that marks delivery. Confirmation by deadline provides an upper bound. For later postings only a departure on a later site day proves a miss. There is no customer-signed arrival time. Treat ambiguous timing as unknown. No physical delivery SLA certification.
- The current projection is computed on demand. No new daemon, table, training, automatic promotion, financial posting or outbound action. The supplied questions are deterministic filters. Scores describe a selected sample. Small cohorts, correlated orders and intervention bias limit inference. No sealed evaluation cohort or production accuracy claim. The existing history of manual observations remains separate.

## Acceptance and performance

Run from apps/Workflow with Node 24 and the normal suite prerequisites.

```sh
node --test
node scripts/layouts.mjs
node scripts/network-smoke.mjs ..
node scripts/outcome-bench.mjs
node scripts/outcome-lab.mjs BARTA-Outcome-Lab.html
```

The standalone file runs fictional normalized cases through the same reconciler and display. Compare partial shipment with completion, return with reversal and late confirmation with a known late departure. Cause labels and cost examples are inputs. The lab does not simulate equipment physics, actual accounting or scheduling optimization.

One local process streamed synthetic revisions for a single order and two shipments. Times include fixture iteration. RSS is process memory, not incremental storage. The first run includes cold date formatting.

| Events | Wall ms | CPU ms | RSS MiB |
|---:|---:|---:|---:|
| 100 | 7.54 | 7.93 | 47 |
| 1,000 | 1.09 | 1.25 | 48 |
| 10,000 | 5.69 | 9.55 | 54 |
| 100,000 | 40.10 | 47.59 | 56 |
| 1,000,000 | 397.84 | 405.79 | 57 |

The real reader materializes its snapshot. Distinct orders, journal verification, simultaneous requests and rendering were outside this benchmark. The synchronous replay may block requests. The existing 10,000 forecast cap remains. Benchmark concurrent high-cardinality work before broader use. The new review queue renders ten cases at a time.

Rollback by reverting Workflow changes together and preserving Board and outbox histories. New fields are additive. Older writers cannot populate the new scope. Verify backup restoration on isolated copies. Next steps are explicit decision-to-order links, immutable observation versions, signed delivery times, validated ledger allocation and held-out comparison before proposing any model change.
