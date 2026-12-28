# Phase 7Y — reviewed synchronization

Draft only. Keep production on hold. Use isolated synthetic workspaces.

From the manager Integration Command Center preview changes, inspect each page of at most 100 demands and follow Review next 100 orders. Review findings by responsible role. Stage only the final reviewed snapshot. Advance one transaction or run the reviewed batch while the view stays open. Pause and resume from the durable queue. Refresh after a competing edit. On stale input stop, inspect the publisher and discard the unfinished queue before a new review. Discard retains accepted history. Missing or conflicting accepted revisions block completion. Do not delete mirror entries to clear an exception.

Review tokens bind site, user, version, normalized evidence, invoice mappings and page. They detect stale input, not proof of human attention. The server still checks manager rights. The live path rereads publisher data on every call. A large queue stores its source position, pending count and snapshot fingerprint instead of all remaining IDs. Historical comparisons visit windows of 8,000, using indexed SQLite event keys. Transactions inspect at most 100 positions for delivery and skip exact repeats. A full comparison guards completion. Commit, queue movement and receipt share the board transaction. Compare the progress digest across equivalent runs, not the wall clock. Older queued key lists remain readable. Avoid downgrade with a pending queue or handoff records. Test restoration of a matching pre-upgrade copy in isolation.

Ledger v3 wraps v2 exports as {"version":3,"parts":[...]}. Each part retains its validation limits. Invoice IDs, payment references and shipped quantities must reconcile across parts. Corrections retain prior evidence. The browser still limits files to 900,000 bytes and the HTTP body limit still applies. Large direct model tests do not establish upload capacity.

## Reproduction

With Node 24 from apps/Workflow run:

    node --test test/sync-capacity.test.mjs test/crew.test.mjs
    node scripts/sync-bench.mjs
    node scripts/sync-bench.mjs --large
    node scripts/year-lab.mjs /tmp/BARTA-Sync-Lab.html

The standalone year model includes an interactive replay of a recorded SQLite run. Changing year settings runs the model, not a new database import. The large fixture repeats the 10,000-order year with distinct IDs. The prepared benchmark pins an immutable fixture, closes the original database after one advance and finishes on a backup. Recovery measures reopening through queue verification, excluding backup creation and backlog drain. RSS is process memory at sampling time. Durations in ms from one Linux Node 24.11.1 run.

| Orders | Events | p95 transaction | CPU | Wall | RSS MiB | DB bytes | Recovery |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
|100|324|1.01|32|27|65|176128|2|
|1000|3327|0.39|168|103|110|1339392|15|
|10000|33394|0.33|1129|934|297|13062144|147|
|100000|333940|0.27|9452|8335|797|131223552|1399|

Single cold unpinned first preview on the same fixture against main 36674c2 and this change took 10.4 vs 4.0 ms for 100. At 1,000 and 10,000 the baseline refused review. First pages now took 23 and 185 ms. No speedup claim. The baseline cannot complete those imports. HTTP and browser tests require loopback.

## Release blockers

Publisher parsing, projections, findings and invoice mappings still scale with the snapshot. The 8,000 window bounds comparison batches, not total memory. Queue age is sampled at refresh, not an upstream delay measurement. No unattended service or publisher writes. Prove incremental publisher reads, bounded staged ledger uploads, busy multi-process reservation handling, end-to-end dashboard timings under load and a complete multi-application restore before reconsidering release. See [shift handoff](shift-handoff.md) for custody boundaries.
