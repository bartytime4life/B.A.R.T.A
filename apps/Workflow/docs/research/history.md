# Historical evidence pilot

## Start with an order

Use synthetic data first. Select History → First correction to inspect OUT-HUT-07-2. On July 16 the dispatch report shows six late units. On July 19 a correction reduces the count to three, effective July 16. Compare both perspectives. Follow the forecast, order, frame lot and purchase references. Ask about an exact ID, supplier delays, late reports or corrections. At Latest, compare adjacent 30-day periods. Use the separate 30-day lab for policy experiments.

The fictional year has 704 events, 108 forecasts, 107 observed outcomes, one missing dispatch and a broken certification reference. The Trust Center should retain both findings. Five-report comparisons have 92 matched cases. Mean absolute errors in delayed units were 0.74 for frozen predictions, 1.78 for last observation and 1.53 for rolling mean. These numbers describe scripted data only. No probability calibration, causal intervention effect or realized savings follows from them.

## Data flow and coverage

The [15-destination audit](executive-audit.md) maps the launcher and owners. [Prevention](prevention.md) and [execution](execution.md) document their existing interfaces. This phase reads only the following projections inside the pinned Workflow database.

```mermaid
flowchart TD
  A[Supplier notices] --> B[Preview and deduplicate]
  C[Frozen forecasts and outcomes] --> B
  D[Decision receipts] --> B
  B --> E{Manager accepts unchanged preview}
  E -->|Yes| F[Append events]
  E -->|No| G[Review sources]
  H[Correction with evidence] --> F
  F --> I[Time and revision filters]
  I --> J[Evidence explorer]
  I --> K[Forecast comparison]
```

| Owner or destination | Available historical scope |
|---|---|
| Purchasing | PO revision and line references from stored notices. A revised ETA alone does not establish lateness. |
| Production Demand Desk, Sales and Shipping | Modeled order quantities and deadlines validated at forecast creation. On-time observations are manager reports with dispatch references. |
| Workflow | Notice sequence, frozen order forecasts, outcomes and approved register imports of decision transitions, including reported closing costs when present. |
| Operations | Schedule context through prior projections. No historical Operations report feed. |
| Maintenance, Training and Compliance | Fictional outages, qualification and missing-evidence examples. No historical sync of source tables. |
| Accounting and Payroll | Fictional matched expense examples. No import of ledger transactions or individual pay. |
| Employee Portal, IT Helpdesk, Marketing and Product Support | No private records imported. |

New forecasts link the original schedule's lot draws to supplier notice sequences. Older forecasts without those links remain unlinked. Multiple or unknown production sites are labeled Network. A relationship documents a source association, never causation. External shipments, historical CSVs, backup ingestion and automatic collection remain separate future work. No background poller was added.

## Contract and control

A configured manager selects Preview import. The server reads local authoritative Workflow records and returns counts, a sample of IDs, exceptions and a digest bound to the account, site, candidate contents and accepted keys. Acceptance recalculates the preview inside an immediate SQLite transaction. A stale preview, unavailable evidence, conflicting payload or exhausted capacity blocks acceptance. Exact duplicates are skipped. Retry by previewing again. Only authenticated managers can read or change this projection. No arbitrary upload or remote URL is accepted.

Each history:v1 key encodes the event ID and revision in the existing settings table. The envelope has site, event, acceptance time, actor and SHA-256 checksum. The checksum detects accidental edits and provides no signature or deletion protection. The schema uses UTC ISO timestamps, integer delayed units and optional integer USD cents. IDs are scoped to the pinned workspace. The event carries kind, facility, source, label and explicit references. Quantity, due time, forecast, observation and closing costs apply only where present. The recorded timestamp means when the source recorded the fact, not when the manager accepted the import. Effective time selects the business date. A correction preserves that date, increments the revision and takes the current recording time. This follows the distinction in [Bitemporal History](https://martinfowler.com/articles/bitemporal-history.html).

At Latest select a dispatch outcome and enter the corrected delayed count and a non-sensitive evidence reference. Check before recording. This creates an additional historical revision. The original dispatch entry and Phase 7G scorecard stay unchanged. Use History to score corrected outcomes. A stale revision fails. Incorrect records require another evidenced revision. Do not put personal details in reference fields.

The dashboard scores only visible, matured reports. Each facility baseline uses reports recorded strictly before forecast issue. Later corrections replace earlier values in the original observation slot. No forecast is retrained. The threshold of 20 matched comparisons is a review prompt only. Compare mix, missing evidence, changing demand and intervention effects before drawing conclusions. The 90th percentile band uses 20 prior errors and has no guaranteed coverage.

## Capacity and rollback

The manager pilot accepts at most 10,000 events including revisions. Run `node scripts/history-benchmark.mjs --stress` with at least 12 GB temporary space for the optional largest case. Measurements below use Node 24.24 on Linux temporary memory-backed storage. SQLite writes indexed keys and repeated synthetic payloads in a transaction. This measures raw storage, excluding ingestion checks, actual UI latency, network and durable disks. Each query returns at most 10,000 rows. Backup uses SQLite copy and the recovery check reopens and counts rows.

| Rows | Added | Write ms | CPU ms | Read ms | DB MB | Copy ms | Reopen ms | Peak RSS KiB |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 10,000 | 8.8 | 9.0 | 8.5 | 4.9 | 8.1 | 0.3 | 73,824 |
| 100,000 | 90,000 | 71.4 | 76.1 | 6.7 | 48.8 | 25.5 | 1.2 | 90,792 |
| 1,000,000 | 900,000 | 703.3 | 703.3 | 3.8 | 488.3 | 243.0 | 6.3 | 107,844 |
| 10,000,000 | 9,000,000 | 7010.6 | 7010.1 | 3.9 | 4886.0 | 1985.6 | 54.5 | 142,352 |

Initial open and fixture setup took 6.4 ms. One projection of the 704-event exercise took 1.26 ms and scoring took 1.65 ms. These are single-run observations. SQLite preserves the installed backup contract. Introducing DuckDB or Parquet would add a separate persistence and restore path without a demonstrated pilot need. Revisit archival formats before increasing capacity.

Before rollout back up the pinned Workflow database and verify a restore on a separate test home. Upgrade Workflow server and browser assets together. No table migration or rewrite is required. Older clients ignore the new settings and optional forecast metadata. Roll back the code and retain the database. Test the historical projection and receipt checks again before re-enabling imports. Priorities before wider use are source-owner reconciliation of shipping evidence, governed archival, facility-specific user permissions and independent validation on authorized historical data.
