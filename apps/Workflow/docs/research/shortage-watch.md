# Supplier shortage watch · Phase 7U review

## Integration audit

At main f216a0a, #91, #93 and #94 landed on main. #92 targeted review/resource-checks. Its shift handoff was absent from main. Six PR workflows passed on each. The three main merges also passed their push checks. No completed 7T foundation was identified on main. This pilot supplies only the historical Purchasing prerequisite needed here. Keep the handoff dependency separate.

The [suite audit](executive-audit.md), [prevention pilot](prevention.md), and [execution register](execution.md) describe existing ownership. The new calculation runs on demand in Workflow. No new service, external inference, subscription, order writer or model training.

1. The verified Purchasing journal supplies issued terms and posted receipt lines. The manager Pulse response limits profiles to open supplier/item/unit combinations. Reversals remove posted quantities. Missing issuance, changed final terms, incomplete or mismatched quantities and non-production lines cannot establish delivery evidence. A stale feed, future event, broken revision chain or orphan posted line suppresses history. The closed-line exclusion count covers the workspace.
2. Pulse validates the attached future demand and open PO quantities against current records. Stock, reservations, routes, skills, shifts and machine calendars still come from the supplied plan, with known outage windows overlaid. Reconcile physical counts independently. This does not reconcile the whole inventory ledger or forecast new sales.
3. For each supplier, part and exact unit across the workspace, use the most recent 20 completed comparable POs ordered by last known update then PO ID. Use the largest positive calendar-day delay per PO, counting early delivery as zero. Require five POs and latest update within 180 days. Older cases may still enter. Closed orders alone can understate risk from outstanding delays.
4. Apply nearest-rank 75th percentile delay to planned availability in elapsed 24-hour increments, retaining a later reported ETA. All matched lots are stressed together. No extra delay is stacked on a notice. Missing coverage leaves unmatched lots unchanged and blocks paired scoring. The percentile and thresholds are pilot choices, with no calibrated probability or causal claim.
5. Replay home-only and network schedules and independently validate feasibility. Depletion uses original job draws, including work dropped by redispatch. Gross exposure sums decreases per order, before offsetting gains. Whole-dollar contribution is a user assumption. There is no ledger posting, promised saving or automated intervention.
6. Confirm timing with Purchasing before using the existing intervention comparison and independently reviewed decision path. The hypothetical forecast never becomes an executable plan. No automatic transfer, message or supplier action.

## Forecast governance

Manager save revalidates the current basis server-side. Only full coverage with equipment enabled adds the supplier-p75-v1 prediction and evidence digest to each first forecast. Forecasts remain fixed on retries. The optional SHA-256 row checksum detects accidental edits, provides no protection against a database writer and leaves legacy rows readable. The evidence digest identifies inputs but does not archive the source feed. Preserve the existing backups for replay.

Managers report on-time quantities with a dispatch reference after due. These observations are human-entered. Compare both forecasts on precisely those matured pairs, using mean absolute late-unit error and signed stress bias per order. Missing reports, intervention effects, mixed order sizes and small samples can distort results. Never promote a model from exercise scores. Next priority is reconciling these observations against Shipping partial dispatches, returns and reversals and measuring coverage before comparing policies by facility.

## Reproduce offline

From apps/Workflow run these commands with the existing test prerequisites.

```sh
node --test
node scripts/layouts.mjs
node scripts/network-smoke.mjs ..
node scripts/shortage-bench.mjs
node scripts/executive-demo.mjs BARTA-Shortage-Watch.html --watch
```

Open the HTML offline. In the first fictional scenario, expect 32 on time at baseline, 22 under stress with network dispatch and 14 at home facilities only. The 10-unit Frame gap affects DS-2002 and DS-2004. Change the contribution assumption. Enter 8, 14 and 0 in displayed order to reproduce the stress case, then 8, 18 and 6 for the opposite result. The exercise stores nothing. A known delay should produce no duplicate exposure.

One local synthetic run measured aggregation only, excluding journal generation, verification, scheduling, persistence and rendering. RSS includes the fixture and process. The single run gives no service latency guarantee.

| POs | Wall ms | CPU ms | Process RSS MiB |
|---:|---:|---:|---:|
| 100 | 6 | 6 | 49 |
| 1,000 | 6 | 10 | 61 |
| 10,000 | 56 | 85 | 104 |
| 100,000 | 490 | 591 | 381 |

This synchronous scan can delay requests at scale. Measure representative concurrency and consider caching by verified journal identity and date before expanding rollout. Forecast register capacity remains 10,000 orders. For rollback revert this change as a unit, preserve settings and backups, and pause observation writes on older versions until checksum handling is restored. No migration required.
