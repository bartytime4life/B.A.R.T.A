# Phase 7O • Reviewed crew planning

Use a private test workspace first. Workflow owns the local event history. Sales and Desk own confirmed demand, Training owns course evidence, and Payroll owns approved pay. Maintenance release, operator restrictions and opening stock are manager attestations in this pilot. They are not monitored continuously. Purchasing remains responsible for physical stock. Ledger remains responsible for postings.

## Set up a shift

Finish manual runs and back up the board before enabling the option in settings. Save a private file outside the app, grant the service read access only and point WORKFLOW_CREW_POLICY at its absolute path. Restart Workflow. Replace all illustrative identifiers, dates and paths with reviewed test values.

```json
{
  "version":1,"site":"demo","workspace":"test","zone":"UTC",
  "training":"/private/test/training.db",
  "slots":[{
    "facility":"A","review":"OK-1","released":true,
    "sale":"SO-1000-abc01234","demand":"DS-1","units":4,
    "start":"2027-01-04T08:00:00Z","end":"2027-01-04T18:00:00Z",
    "stations":[
      {"operator":"OP-1","person":1,"asset":"M-1","skill":"PRESS","courses":[7],
       "available":true,"restricted":false,"maintenanceReleased":true},
      {"operator":"OP-2","person":2,"asset":"M-2","skill":"PRESS","courses":[7],
       "available":true,"restricted":false,"maintenanceReleased":true}
    ],
    "lot":{"sku":"KIT","id":"LOT-1","opening":16,"reserve":10,"perUnit":2,"available":true}
  }]
}
```

Use Workflow's site code, Training's workspace identifier and the facility time zone. Keep codes stable and unique across facilities. One slot per demand covers up to 20 simultaneous operator and machine pairs. Each pair participates in all intervals. Use UTC timestamps for shifts of up to 24 hours, excluding the end instant. Course dates are inclusive in the supplied zone. Each person needs current passes covering the shift for listed, role and Everyone courses. Check the role, course mapping, roster and database freshness independently.

In Executive → Production, select Check crew and lot. Review the resources, enter a unique run code and job number and reserve. If entering plan rates, use one combined hourly rate for the whole team and equipment. Record clearance through shift end. Start, record incremental output and energy, pause during stoppages and submit inspection before shift end. Record quality and receipt separately. A preview reserves nothing. Training is reread at preview, plan, clearance, start, output and inspection request. Keep the approved policy unchanged through completion. If evidence changes, pause and reconcile. No automatic extensions or crew replacements are supported.

Each good or scrapped unit consumes perUnit from the local budget. Reworked units are already included in good output. The example permits four good and one scrap. Match USE-<event sequence> to physical evidence before costing. Completion frees unused allowance. Cancellation before work frees the entire reservation. Keep opening quantity fixed for each facility, SKU and lot. Never reuse a lot code for replenishment.

## Compare the remaining queue

Load a non-sample v1 digital twin file under Remaining orders. Use the same workspace and an unreserved opening balance for every affected lot. Exclude assigned demand. Supply shift, skill, downtime and route evidence for the planning horizon. This browser-only scenario compares on-time, late and unplanned units. It reserves overlapping minutes for active teams and subtracts full active reservations plus completed consumption. Manual runs are excluded. Review the snapshot date and inbound assumptions independently. This comparison does not verify live feeds or write a production schedule.

## Attribute payroll

Run locally on protected copies. Use the existing production evidence map with a top-level zone and this labor data shape for each completed crew run.

```json
{"run":1,"crew":[{"operator":"OP-1","employee":10,"benefits":12500},
                  {"operator":"OP-2","employee":11,"benefits":9000}]}
```

Here run is the regular Payroll run ID. Match production ID, job and demand to the board. Repeat the same independently reviewed period benefits in cents per employee across affected rows. Include every operator and all covered work. Keep the mapping private.

```sh
node scripts/production-evidence.mjs map.json payroll.db stock.json service.json report.json board.db
```

The last argument supplies the Workflow board for crew allocation. Each employee's verified intervals must fall inside the pay period and sum to paid hundredths of hours after rounding each run. Unallocated hours block export. Gross, employer taxes and benefits each split by time using largest remainders with run ID as tie-breaker. This preserves cents across the supplied batch. It does not infer overtime premiums by task or prevent reuse across separate exports. Review the report against Ledger before relying on it.

## Validation and rollback

Run node --test, node scripts/crew-smoke.mjs /absolute/path/to/apps, node scripts/economics-smoke.mjs and node scripts/layouts.mjs with the repository prerequisites. Use synthetic data only. The offline Paired machines exercise simulates clearance and stock. It does not read personnel records.

Monitor the 5,000-event register limit and stop accepting work well ahead of it. Preserve the current board and policy before rollback. Older builds cannot replay crew entries. Restore a matched pre-pilot copy in isolation and reconcile intervening events before switching. Never discard current work or disable the policy to bypass a blocked shift.

Next priorities are source-verified Maintenance and Purchasing changes, shift handoff and reconciliation of interrupted work, then a full physical issue through payroll and Ledger acceptance exercise.
