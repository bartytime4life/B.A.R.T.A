# Production floor · manager pilot

Open Executive → Production. Workflow records observed work and preserves its history in the existing local board. It has no machine control, payroll writes or inventory posting path. Use isolated training data until source ownership and independent approvals are verified.

## Walkthrough

In the disconnected exercise choose Forming line or Salt processing. Step through a withdrawal, output, pause and second interval. Review hold jumps to the inspection exception. Finish shift replays the reinspection, acceptance and receipt. The scenario uses 120 active minutes, a 30-minute pause, ten good units including one reworked unit, one scrapped unit and 2,000 kWh. Assumed loaded time costs $420, issues $500, energy $300 and fixed costs $200. The projected result on $1,850 planned revenue is $430. No records leave the exercise. These are scripts for the two example processes, not industrial telemetry.

## Source review and operating procedure

The [resource evidence pilot](production-cost.md) uses a reviewed run ID. Preserve that ID here. The current contract covers one site, one facility, a single Sales demand, one Ledger job, one asset and one operator per run. Use stable opaque codes unique across the workspace. Never enter names, individual wages or private payroll references.

1. Choose a confirmed demand from the verified Desk feed. Workflow accepts the full Sales reference with its unique suffix. Free-text references and unverified feeds are excluded. Enter the run ID, facility, job number, operator, asset and required skill. Optional USD rates are visible to managers and stay in the event history.
2. Check qualification dates, shift coverage, equipment condition and required site approvals in their owning systems. Record the review reference and local expiry. This is a manager attestation. No automated Training, Safety or Maintenance authorization is implied.
3. Start an interval. Use the same issue reference, SKU, lot and positive whole units as Purchasing. Record incremental good, scrap, rework and Wh. Rework counts are inside good units. Pause for breaks and outages. The register prevents simultaneous use of an operator or asset across runs on this board. One operator attends the machine for the entire active interval.
4. Submit the complete quantity for inspection. Record a hold or an acceptance with a unique inspection reference. A hold requires documented reinspection before acceptance. Record the source finished receipt, lot and exact quantity only after acceptance. Completion records evidence of inventory. It does not create stock.
5. In Integration complete the matching Ledger checkpoint, review the job snapshot and load the private run file as described in [job economics](order-economics.md). Refresh the review after changes. For linked runs the browser checks sale, job, demand, final output, issue lines, energy and asset. Elapsed work rounds once to minutes and hundredths of an hour. A discrepancy withholds the reconciled result. A legacy file without a registered run is labeled separately. Shipment and allocation evidence comes from the existing reviewed Ledger workflow.

## Estimates

Use one SKU and approved aggregate loaded labor plus machine rate, excluding energy and fixed charges. Rate inputs are integer cents. Time and energy each round to nearest cent once. Forecast variable expense scales by planned units divided by good units so far. Fixed cost is added once. With no good units the completion estimate is unknown. Missing rates, changed SKU, expired work and excessive estimates suppress projections. Values update on events and refresh. Issued stock may precede production, so early extrapolation may be high. These assumptions are independent of actual job postings.

## Storage, restart and rollback

The authenticated manager endpoint /api/production-runs accepts site, login, version, id, key, action, reason and fields. Version is the last observed board sequence. A retry must preserve the same key and payload. Conflicts require a refresh. Server time, login, previous checksum and sequence are recorded in an append-only SQLite settings history under production:v1 and a runHead:v1 checkpoint. The board transaction serializes writes. The checksum detects accidental drift, not a privileged rewrite or full database rollback. Back up and restore the entire board together. Verify restored history against original receipts before resuming. Older builds ignore these keys. Revert server, browser modules and generator together.

A source outage allows pause, hold and cancellation of unstarted work. Never wait for this application to take a required physical safety action. If a clearance expires during an active interval, pause and escalate. The pilot blocks acceptance and has no override. No editing of prior entries. Resolve bad data outside this pilot and preserve the evidence. No automatic offline queue or cross-host conflict resolution. The disconnected exercise never syncs.

## Validation and remaining work

Run Node 24 tests, scripts/layouts.mjs, scripts/economics-smoke.mjs with Ledger dependencies, and scripts/network-smoke.mjs with trusted sibling apps. Disable startup backup in test shells. The six-app test checks genuine synthetic Sales → Desk identity. The separate economics test aligns synthetic IDs to exercise the register, Ledger API, shipment, full payment and resource reconciliation. It does not prove live commissioning.

A local in-memory SQLite run appended 350 synthetic events across 25 runs in about 203 ms and replayed them in about 1.25 ms. Excludes HTTP, publisher reads, disk durability and browser rendering. Full history is replayed on every request. Limit 5,000 normal events per board. Pause, hold and cancellation remain available at capacity. Use small isolated exercises only. Add durable archival before broad rollout.

Next dependencies are independent qualification checks, owner-issued resource events, shared-run allocation, correction approvals, operator-specific permissions, posted inventory receipts and persistent offline synchronization. No automatic recovery actions or final cost certification.
