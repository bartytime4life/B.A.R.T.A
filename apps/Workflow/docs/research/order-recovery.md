# Phase 8B · Order recovery pilot

Draft only. Use synthetic data, never a production site. The delivery unit is one manager-reviewed demand journal entry. Acknowledgement means Operations recorded that review. It cannot confirm a customer delivery, post money, move inventory or independently validate the original Ledger.

## Operator exercise

Use matching Workflow and Operations folders. Use a new private home and synthetic site outside both applications. Follow [settings](../settings.md) to opt in. The monitor is off by default. No background business activity. Sign in as a manager and follow [the order journal exercise](order-journal.md). Inspect a demand, attach the matching Ledger job evidence if needed and record the review. Open Operations recovery for that exact demand. Queue the current review, then check and deliver. Ask BARTA “DS-2002 operations receipt” for status. The journal or a recorded acknowledgement alone does not certify current conditions.

| State | Operator response |
| --- | --- |
| Awaiting approval | Inspect current evidence before queueing the latest reviewed version. |
| Queued or retry required | Reattach the matching job export if needed. Review publisher health and deliver the same immutable entry. |
| Recover acknowledgement | Operations already has the matching receipt. Recover it locally without sending a new review. |
| Quarantined | Three attempts failed. Inspect source records and receiver availability. Withdraw and review explicitly before another attempt. |
| Superseded | Only withdraw the outdated pending request after checking receiver state. Acknowledged reviews stay in history. |
| Restore mismatch or unavailable | Hold. Verify both stores and their receipt chains. Do not delete rows or replace an individual database. |
| Acknowledged | Inspect the covered review and its exceptions. A reversal needs a new review. |

## Commit and recovery boundaries

Workflow saves an append-only queue reference and each attempt in its board before calling the adjacent Operations adapter in the same Node process. The adapter opens its own local operations-reviews.sqlite under Workflow home. It rereads publisher files using Operations, checks source references, recomputes shipment allocations, paid balances and booked figures, and checks managed run quantities against output logs and material issues. The receiver commits before the sender records its acknowledgement. A lost reply is detected by matching review identity and the prior receiver watermark. Duplicate effects are suppressed by the receipt identity and SQLite uniqueness constraints. Each new command binds the latest visible state. There is no distributed atomic commit, autonomous worker, or remote transport.

Only digest-linked review receipts and control totals are stored on the receiver. Hashes detect accidental divergence and do not authenticate exports. The receiver uses supplied Workflow evidence for production and finance. Resource totals are per run. Consumption does not establish the physical warehouse count. The sender retains its single writer lock. History reads grow with the number of reviews for one demand.

Stop writes before making coordinated copies of both SQLite databases, publisher folders, crew policy, Training, source apps and matching export evidence. Include schema and app versions in the recovery inventory. Do not assume the new receiver is covered by existing central backup discovery. Restore only to a new isolated location. Verify integrity, order and production hashes, receiver watermarks and totals. Block on uncertainty. A consistent but equally old pair cannot establish currency without an external trusted checkpoint. Disable the pilot before downgrade and retain both files and all subsequent evidence. No migration of existing order records is required.

## Reproduction

Node 24 from apps/Workflow with the sibling Operations checkout present.

    node --test --test-isolation=none test/order-delivery.test.mjs test/order-journal.test.mjs test/crew.test.mjs
    node scripts/recovery-lab.mjs exercise.html
    node scripts/observer-bench.mjs --million

The lab restarts after reservation, first output and finished receipt. It uses a real Workflow run register, SQLite Training fixture, approval and journal functions, Ledger import and separate Operations inbox. A controlled close/reopen tests a repeated command after commit. The outage and lost reply are injected at the adapter boundary. The two online backup copies are taken sequentially with no concurrent writes. A stale receiver copy must be rejected. Browser controls replay recorded results. Timings exclude the outage, backup transfer, publisher restoration and human review.

The Phase 8A benchmark reproduced 336,662,528 bytes of growth, 1,002,195 changed rows and zero idle event reads or row writes. One synthetic Linux run measured 18.63 s initial ingestion, 6.35 ms for one correction and 872 MiB process peak including full snapshot comparison. These are publisher measurements, not sustained order throughput.

## Scope and release gates

[The 14-app matrix](order-journal.md) still applies. Workflow owns manager actions, reservations and review history. Operations now owns the separate receipt adapter. Desk, Purchasing and Shipping supply revisions. Accounting supplies reviewed exports. Training uses a synthetic qualification database. Sales contributes an order reference. Maintenance, Payroll, Employee Portal, Compliance and Product Support have no new receiver. Central Backup still needs explicit end-to-end coverage of the new store.

- Verified in local fixtures: five order reviews, managed reservation, restart and duplicate command prevention, outage, lost reply, reversal, replacement, mismatch detection and paired restore.
- Partial: inventory and financial controls, delivery coordination, manager recovery and order navigation. Single process, single demand and staged job evidence only.
- Unverified: independent multi-user and multi-process contention, macOS, physical stock and consistent full-suite recovery under live writes.
- Not implemented: full 45-step integration, multi-owner compensation, fully streamed final financial reconciliation, multi-order allocation, incremental projections and enterprise-wide dependency map.

Preserve release hold until these dependencies are evaluated.
