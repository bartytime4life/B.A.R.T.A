# Phase 8C · Order strategy lab

Open Workflow → the sales and production view with Facility twin → Order strategy lab. Or run `node scripts/order-fit-lab.mjs review.html` from Workflow and open review.html locally. No server, login, network request, persistent state or AI model is required by the standalone file. Only change fictional assumptions. The lab cannot convert a quote into a booking. Closing it discards changes. Save the evidence JSON for comparison.

## Operator drill

1. Review the $250,000 offer and the two booked customers. Day 1 starts at 08:00 CST. Times are shown in local clock time with elapsed minutes at the slider. The dock is in Salina. External shipment and customer receipt are unverified.
2. Compare full acceptance (24 units late) with a later promise (50 within amended terms). Change priority to original service. Inspect Transfer + OT + rush. It finishes at minute 2016 against 2020. Set 2015 to see the failure. Check River and Grove against decline.
3. Inspect batch evidence for worker, lot, plant and arrival. Scrub the timeline. Try a closed lane, PO arriving after the horizon, lost qualification coverage via absence, lower prices and overtime set to zero. Reset to recover. Ask BARTA offers fixed questions scoped to the selected simulation. Stale results disappear on invalid input.
4. Compare cash exposure and the five stress cases. Approval labels identify required reviewers, never grants. Review employee eligibility, amended terms, added hours, overtime rules, credit, price, delivery and authority outside this lab. No verified savings. No probability estimate.
5. Export JSON. Replay using fitReceipt(receipt.input, receipt.objective) in the same module version and compare complete serialized outputs. No signature or import authority. Reject changed inputs, algorithm versions or mismatched output. Historical weeks are simulated relative calendars with abstract weekly issue and scoring timestamps. Earlier observed shortfalls supply the carry-forward baseline. No future actuals enter the initial plan.

## Calculation and boundaries

The existing twin runs earliest-due orders with earliest arrival per batch. The independent feasible module checks inventory, worker windows, qualification, routing, capacity and reported totals for every schedule. The quote uses a new isolated fixture from sampleNetwork. Booked jobs need local jigs. A transfer moves finished goods over one confirmed lane. Alternative purchases substitute a call-off source at minute 180. Pricing is per issued unit with no minimum buy. Cross-training assumes a separate instructor and successful assessment before minute 180. Early release moves Grove to minute zero. Extra time extends two Salina shifts. The third shift ends the horizon. Later terms add up to one day within it. Half rounds down. Stress changes respect field limits. No global optimality, parallel reservation, setup time, yield uncertainty or live data binding.

Any missed modeled promise or unscheduled unit blocks review. Positive contribution required for acceptance. If no offer qualifies, decline when booked work fits, otherwise abstain. Objectives rank qualifying offers only. Contribution assumes payment in full. No cost for financing, lateness or canceled commitments. Costs are incremental quote costs in integer cents. Any overtime or express premiums on displaced booked jobs count against the offer as decline incurs neither. Existing jobs have fixed scope and no attributed revenue here. Incomplete offers withhold financial results. Booked work, requirements and orders remain synthetic.

Independent sheet in test/order-fit.test.mjs checks 38 × 28 + 12 × 30 = 1,424 labor minutes, 296 premium minutes, 12 transfers and 28 express frames. Material $135,000 + labor $1,780 + premium $192.40 + energy $569.60 + transfers $4,200 + express $11,200 + setup $2,500 = $155,442. Contribution $94,558 vs $110,190 with later terms. Neither is booked income. During development a mutable fixture gave the offer a booked-only jig, and a two-unit offer produced an invalid one-unit half batch. Template isolation and the quantity sweep cover both. A follow-up early-deadline sweep exposed premium frames displaced onto Grove. The regression now charges all ten express frames including four on Grove.

## Architecture and coverage

Reviewed the [publisher contracts](publisher-observation.md), [journal](order-journal.md) and [restore boundary](order-recovery.md). PRs 96–98 reconcile outcomes and reject stale financial evidence. PRs 99–102 add checkpoints, publisher observations, journal and receiver recovery. Keep those receipts separate from hypothetical estimates. No schema or owner changes. Install or roll back Workflow UI and asset allowlist together. No migration. Draft only.

| Owner | Phase 8C coverage |
| --- | --- |
| Workflow | VERIFIED in Node for twin, validation, comparison, replay, costs and backtest. Browser evidence tracked by layouts CI. |
| Operations | PARTIALLY VERIFIED via synthetic 8B restore. No plan writes. |
| Sales, Production Demand Desk | NOT IMPLEMENTED for live quote import. Existing sale and demand keys needed. |
| Purchasing, Shipping and Receiving | NOT IMPLEMENTED for binding live PO revisions or proving delivery. |
| Maintenance, Training, Employee Portal | PARTIALLY VERIFIED for modeled constraints only. No owner freshness checks here. |
| Payroll, Accounting | NOT IMPLEMENTED for actual rates and posted multi-order profit. |
| Compliance and Safety, Product Support | NOT IMPLEMENTED for clearances or customer outcomes. |
| Central Storage Backup | BLOCKED for full suite restore certification. Separate synthetic SQLite recovery only. |

## Local reproduction

Linux Node 24.11.1, CENTRAL_BACKUP_ON_START=0, isolated synthetic runs. From Workflow run

    node --test --test-isolation=none test/order-fit.test.mjs test/twin.test.mjs test/feasible.test.mjs test/backtest.test.mjs
    node scripts/order-fit-bench.mjs
    node scripts/twin-bench.mjs
    node scripts/observer-bench.mjs --million
    node --test --test-isolation=none test/order-delivery.test.mjs

100 comparisons p50/95/99 2.34/3.57/4.77 ms. Ten full receipt builds median 21.29 ms. Four parallel workers including startup 76.88 ms with equal receipts. Scheduling and validation of independent 20-order calendars for 100 / 1,000 / 10,000 / 100,000 total orders took 3.16 / 11.62 / 84.20 / 756.95 ms. Largest run CPU 815 ms, cumulative process peak 204 MiB, zero measured output blocks. These independent windows cannot certify a shared 100,000-order plan. Existing 45-order shared twin median 32.92 ms, replay 0.008 ms. Limits unchanged.

8A/8B observer rerun with one million added records took 17.19 s cold and 7.36 ms for one correction. Idle zero reads and writes, 336,662,528 bytes SQLite growth, 858 MiB peak including full comparison. Interrupted synthetic review recovery verified matching copies in 1.37 ms and detected a stale peer. This measurement excludes backup creation and process startup. No browser or API latency claims. Local loopback denied. Full desktop OS acceptance, historical calibration, a live multi-owner snapshot and long-running shared capacity remain release blockers.
