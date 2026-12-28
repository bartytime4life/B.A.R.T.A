# Phase 7P • Equipment outage through physical issue reconciliation

Draft pilot for a private, single-site test host. Inventory and Maintenance remain read-only. Workflow records observations at decision time. No machine controls, background polling, inventory locks outside Workflow or automatic approvals.

## Audit and boundaries

At PR #90 the suite map and application guides show the following responsibilities. This is an integration audit focused on production, not certification of each application.

| Owner | Evidence and remaining boundary |
| --- | --- |
| Sales and Production Demand Desk | Workflow lib/run-register.mjs matches the confirmed sale, demand and quantity. No order edits. |
| Maintenance | Workflow lib/pulse.mjs already reads desk history. The crew path previously relied on a manager flag. Now require reviewed return events for all stations when enabled. Planned downtime still belongs in planning calendars. |
| Purchasing Manager | inventory.mjs adjust and trace.mjs traceRef provide lot, bin, job and issue quantities. Purchase orders alone cannot establish availability. A physical issue remains a separate operator action. |
| Training, Employee Portal and Compliance & Safety | Workflow lib/crew.mjs verifies course evidence. Attendance, restrictions, safety clearance and substitutions still require review. |
| Workflow | lib/resource-check.mjs reads both sources. lib/run-register.mjs records proofs. public/run-events.js replays intervals. No automatic reassignment. |
| Payroll and Accounting | lib/crew-pay.mjs and scripts/production-evidence.mjs compare completed intervals, payroll and issue valuations. Ledger postings remain separate. |
| Shipping & Receiving and Operations | Existing shipment and reconciliation feeds stay independent of the finished receipt. No automatic shipment or revenue recognition. |
| Product Support and Business Central Storage Backup | No customer ticket or backup actions. Keep matched recovery copies outside published folders. |

## Configure after installing Workflow

Use the existing crew planning guide and WORKFLOW_PULSE settings. Map each Maintenance asset to its unique station asset code. Use the actual trusted local databases. Confirm identity and freshness out of band because Purchasing workspace row 1 does not prove the business identity. A copied or restored database with matching identifiers could otherwise be mistaken for current data.

Add this optional top-level member to the private crew policy. The example is fictional.

```json
{"resources":{"purchasing":"/private/test/purchasing.sqlite","revision":12,"through":6,"reviewedAt":"2027-01-04T08:00:00Z"}}
```

Use Purchasing workspace.revision, the complete Maintenance availability sequence length and the UTC time of human verification. Replace the whole file atomically. The review must be at most 15 minutes old and must follow the release events and matched issues. This pilot threshold is a design choice. Recheck after changes, including unrelated revisions. Never manufacture an outage or return to initialize equipment. Assets without return history remain blocked.

Add trace, bin and unit to each slot lot, for example {"sku":"KIT","id":"LOT-1","trace":"TRC-1","bin":"A/B","unit":"each","opening":16,"reserve":10,"perUnit":2,"available":true}. Use the warehouse code as facility. Use a single Lot-tracked batch in one available production bin, with the exact unit, fixed opening balance and no concurrent external use. Confirm the same currency across systems. Keep the policy path, workspace and station mappings stable. Missing resources configuration retains the old pilot for new runs. Do not switch modes mid-run.

## Exercise and recover

1. In Executive → Production preview a qualified team, reserve, clear and start. Check the last review timestamp and source versions. A preview is not a lock. A changed version requires re-review.
2. Record an outage in a synthetic Maintenance workspace. Refreshing the register shows historical evidence only. The next production action checks sources. Pause promptly. The first recorded outage after start ends credited time. Unavailable or conflicting history at pause blocks subsequent credit and requires manual reconciliation.
3. After a genuine return, review the new versions, renew clearance and start again within the same slot. Never count the pause as work.
4. Record incremental output. In Purchasing use Issue with the displayed USE- sequence code in Work order or build ID, exact units and trace. Reserve this code namespace for one Workflow board. Recheck revision and timestamp. Submit inspection only after matching every issue. Opening stock must equal remaining bin quantity plus matched issues. Duplicate issues, missing issues at inspection and changed balances block acceptance into inspection.
5. Record inspection and finished receipt. For the optional cost export use the board argument and crew payroll map described in crew-planning.md. Match issue timestamp, bin, trace, quantity and both valuations. Keep projections separate from Ledger postings and never sum FIFO and average. Review subsequent corrections before posting.

The offline Paired machines exercise simulates a half-hour interruption, renewed clearance and two issues. It uses no connected records. For rollback stop new work, preserve the board and all source versions, and restore a matched pre-pilot snapshot in isolation. Older reducers may overcount interrupted intervals. Reconcile intervening work before resuming.

## Validation and priorities

Run node --test, node scripts/layouts.mjs and the sibling smoke checks in the crew guide. The test/crew.test.mjs fixture covers two machines, one lot, two operators and an outage followed by an issue and receipt. test/production-cost.test.mjs uses a separate completed-run fixture. On Node 24, 300 warm synthetic previews averaged 0.326 ms with Training alone and 0.465 ms with both additional databases. Process CPU was about 101 vs 144 ms. RSS grew about 31.5 vs 30.75 MiB in sequential runs. These figures include runtime allocation and do not measure retained memory or enterprise scale.

Before wider use prioritize source identity and automatic freshness evidence, atomic cross-app reservations and detection of corrections after inspection. Then implement reviewed replacement crews and cross-shift intervals with per-person costing. Test store restore, large movement histories and simultaneous sites before rollout. This pilot reads a full Purchasing workspace up to 32 MiB per decision. Future work should replace that read with a minimal owner-published projection.
