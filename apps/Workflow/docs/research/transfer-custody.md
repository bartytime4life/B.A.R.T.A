# Phase 7S • Transfer custody pilot

## Audit and scope

Main at a67c489 includes #91. Its physical issue reader links a completed crew run to Purchasing. At review time #92 still targeted review/resource-checks, and #93 remained a planning draft. All three PR check sets passed. Reconcile #92 with main before merging. This change uses main independently. The comparison from #93 is advisory and cannot authorize a transfer.

Purchasing inventory.mjs transfer records an immediate debit and credit. Shipping shipping.mjs dispatches against sales. Receiving receiving.mjs accepts purchase orders. Treating an internal move as a customer sale or vendor receipt would misstate demand. Workflow therefore tracks custody separately in the board's existing settings table, without updating any publisher or creating revenue. The authoritative stock change is recorded externally in Purchasing at destination acceptance.

```mermaid
flowchart TD
  E[Execution approval] --> W[Workflow transfer]
  P[Purchasing snapshot] --> W
  W --> C[Custody history]
  C --> G[Production stock check]
  G --> R[Completed crew run]
  R --> V[Issue verification]
  P --> V
  V --> F[Manager cost review]
```

## Operator exercise

Open Executive → Transfers in demo mode. The offline exercise opens at partial arrival. Reserve stock rewinds the scenario. Follow Next movement to review all fourteen events.

```mermaid
flowchart TD
  A[Reserved] --> B[Picked and inspected]
  A --> Z[Cancelled]
  B --> T[In transit]
  T --> D[Partial receipt]
  D --> Q[Quarantine]
  D --> V[Accepted]
  Q --> V
  Q --> L[Confirmed loss]
  V --> R[Released]
  R --> U[Consumed]
  U --> C[Reconciliation]
  L --> C
```

A fictional Emporia lot opens with 16 frames. Ten are reserved for Hutchinson. Six arrive first, two damaged. Four arrive later. One damaged frame passes reinspection and one is confirmed lost. Nine are released and consumed. Six remain at origin, nine are used and one is lost. No transit, inspection or quarantine balance remains. The register test compares $135 of reported incremental cost with a $120 limit, a $15 overrun. This is a variance for review. It does not derive actual freight, allocate landed cost or post accounting entries.

## Set up an isolated workspace

1. Back up Workflow and coordinated source copies. Install the matching Workflow server, browser assets and register together. Use Node 24, two active manager accounts, a private test site and synthetic data. Follow resource-review.md for WORKFLOW_CREW_POLICY. Use a trusted local Purchasing workspace with a reviewed revision and UTC timestamp within 15 minutes. Recheck after each stock change. No source paths are accepted from the browser.
2. Use one shared, unrestricted Lot-tracked item, one trace per lot label, available production bins, a dedicated empty destination and a fixed donor opening balance. Use exact uppercase codes and the actual case-sensitive unit. Do not mix other external reservations, serial tracking, replenishment or concurrent activity on this lot. Workflow has no cross-application lock. Its checks cover this board's register and source-checked production only.
3. In Execution create a decision with a distinct ID, cost limit, sufficiently long expiry and assigned task. Set Source reference to `MOVE EMP/A HUT/B FRAME LOT-27 EACH 16 10`. The last two numbers are opening quantity and transfer quantity. Have a different manager approve it. Use eligible manager accounts throughout. The decision ID becomes the transfer ID.
4. In Transfers the proposer reserves, picks, inspects and dispatches. Record distinct uppercase document IDs. The register supports incremental quantities. Managers may record receipt, quarantine and cancellation of untouched reservations. The approving manager accepts, reinspects, confirms losses and releases. Preserve source evidence for every action. These are manager attestations. The register does not monitor a carrier or certify safety.
5. Resolve every pending unit and dispatch before booking the physical transfer. Reconcile losses independently with the source owner. Record the accepted balance as one paired Purchasing transfer, refresh the reviewed stock version, then enter its TR- reference for Release. Both entries must match quantity, lot, trace, bins and time. The destination balance must equal the released quantity. Do not use an incomplete or unrelated pair.
6. Configure the destination crew slot with that exact lot, trace, unit, bin and opening balance. Existing production clearance still applies. Use the destination's verified issue in Purchasing and finish the run. The proposer confirms consumption per USE- reference. Each issue must match a completed inspected production run. The approver enters total incremental cents and a unique financial evidence reference to reconcile. Review any overrun separately before posting elsewhere.
7. Keep the decision receipt unchanged throughout. A changed decision, inactive manager, changed execution basis or expired approval blocks normal transitions. Receipt, isolation and cancellation of untouched quantities remain available. Stop and reconcile with the source owner if authorization changes. This pilot does not support reauthorization, post-dispatch reversal, reopening closed records or historical corrections. Do not erase evidence or repeat a shipment.

## Validation and rollout

Run from apps/Workflow with CENTRAL_BACKUP_ON_START=0 and isolated fixtures.

```sh
node --test
node scripts/layouts.mjs
node scripts/network-smoke.mjs /absolute/path/to/apps
node scripts/executive-demo.mjs BARTA-Transfer-Custody.html --transfers
node scripts/custody-bench.mjs
```

The benchmark uses local SQLite reservations with synthetic approvals and stock stubs. Each checkpoint includes a full list read. Measurements on Node 24 are illustrative. They exclude live source verification, HTTP, concurrent users and rendering.

| Reservations | p95 write ms | Read ms | Cumulative CPU ms | RSS MiB | SQLite bytes |
|---:|---:|---:|---:|---:|---:|
| 100 | 0.111 | 1.52 | 13 | 58 | 282624 |
| 1000 | 0.095 | 4.98 | 101 | 69 | 2437120 |
| 10000 | 0.075 | 48.85 | 631 | 97 | 24002560 |

The full list and per-transfer history replay need paging and load tests before broad rollout. No production readiness claim. Restore by pausing work, preserving the current board and policy, and testing a matched backup in isolation. Never allow older clients to bypass custody checks on an active workspace. Reconcile the physical stock, executions and receipts before switching.

## Next priorities

1. Add reviewed reauthorization, discrepancy correction and reversal with independent approval, then test recovery after a coordinated restore.
2. Add owner-published dispatch and receipt evidence, atomic reservation coordination and support for partial physical releases.
3. Add carrier capacity and ETA exceptions, actual cost evidence from Ledger, history metrics and reviewed links from the recovery proposal.
