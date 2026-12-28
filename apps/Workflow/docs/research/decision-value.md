# Decision effectiveness and job reconciliation

## What changed

This increment depends on #96 and the existing [delivery review](outcome-learning.md), [execution register](execution.md), [production evidence](production-cost.md) and [Ledger review](order-economics.md). The handoff in #92 was on a different branch and is not a prerequisite. The publisher contracts and accounting books remain unchanged.

## Manager walkthrough

1. In Prevention freeze the entire future order before approval. The new forecast retains planned purchase references drawn by the base schedule. They are exposure context only. They cannot prove which supplier's stock was physically consumed.
2. Use the same planning snapshot to propose an exclusive recovery. Obtain separate approval before the order deadline. Complete and independently verify the tasks. Record the documented cost at closure. Leave actual units empty if delivery evidence is still pending. A populated count must be reported after due and agree with verified deliveries. Changed evidence still invalidates unexecuted work.
3. Follow the floor run through material issues, quality release and finished receipt. Wait for complete Desk fulfillment, matching Shipping delivery evidence and verified return coverage. Ambiguous confirmations and unresolved returns cannot support a new match.
4. In Executive → Integration complete the Ledger v2 checkpoint. Select the matching USD job snapshot and choose Review job snapshot. Load the local production cost file. It stays in the browser. The interface shows allocation controls only after the local cost and floor checks pass. Server checks independently cover the verified run register, frozen forecast, execution receipt, delivery projection, checkpoint and job postings. The server cannot attest to the local file contents.
5. Select only the expense lines exclusively attributable to this decision. Enter the allocation reference and confirm. A shared snapshot suggests candidates. The manager determines the explicit link. A decision, job, order or selected expense line cannot be assigned to a second relationship. The sum must equal the positive cost reported at closure. Split allocations, changes of linked identity, zero-cost recoveries and unmatched legacy records require separate review.
6. Return to Prevention to replay stored reviews and ask the preset financial questions. Each correction appends a version, preserving prior dates, postings and source references. A repeated submission with the same receipt returns the prior result. Recheck after source changes. A saved snapshot does not automatically retract when a later return or void appears.

## Reading the figures

- Booked result equals reviewed revenue less booked expense. Negative results are job losses in the supplied books. Open receivables are not expenses. Recovery is an attributed subset of expense and is never subtracted twice. A favorable variance is not verified savings.
- Maintenance minutes and direct service cost appear in the local resource review. Lost output and causal attribution are unknown. The optional exposure scenario multiplies positive incremental late units under supplier stress by a hypothetical contribution per unit.
- Each replay counts the latest reviewed version of an order once. Repeated overruns refer to two or more distinct reviewed orders at a facility. This identifies a pattern without assigning a cause.
- Compare the two pre-existing frozen forecasts against the same observed late quantities. Report mean absolute error and, at 20 pairs, the difference in error over the last two blocks of ten by issuance. This selected sample is descriptive. There is no refitting, model promotion, independent external evaluation, verified avoided loss or customer signature.
- Versioned settings hold reduced financial evidence, refs, review identity and checksums. Restrict access to manager workspaces and their backups. Hashes detect accidental corruption. They are not signatures. Raw run files stay local. No new service or migration. Revert this increment as a unit while preserving settings and restoring an isolated backup for inspection.

## Validation

From apps/Workflow run node --test, node scripts/layouts.mjs and node scripts/network-smoke.mjs .. with normal prerequisites. Generate the offline fictional lab with node scripts/value-lab.mjs BARTA-Value-Lab.html. Compare versions 24 and 25 for a $150 invoice correction without an additional order. Test overrun, loss and target filters and change the hypothetical margin.

Run node scripts/value-bench.mjs for a temporary SQLite benchmark. Each row represents a different order, job, decision and posting. Bulk seeding bypasses interactive approvals. Restore reads verify the chain from a backup. Four worker threads read the same local database and compute dashboard metrics. One synthetic run gave these figures.

| Orders | Database bytes | Backup read + metrics ms | Four readers incl startup ms | Process RSS MiB |
|---:|---:|---:|---:|---:|
| 100 | 151552 | 6 | 33 | 99 |
| 1000 | 1409024 | 9 | 38 | 164 |
| 10000 | 13996032 | 103 | 154 | 453 |

These are storage and computation measurements. They exclude browser paint, network, competing HTTP writers and full feed reads. The financial register caps at 10,000 versions. Synchronous verification still reads all versions and the UI renders ten results per page. Prioritize incremental invalidation and indexed reads before scaling. Test conflicting allocations and restore failures using test/value.test.mjs.
