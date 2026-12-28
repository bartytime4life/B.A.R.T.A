# Phase 7Q • Shift handoff

## Implementation brief

Verify the Phase 7P source checks, then transfer a paused, partially filled run to a qualified replacement crew without losing or duplicating any output, material, labor or equipment time. Require a fresh manager decision, preserve the original evidence and test both successful recovery and rejected changes. Keep source applications read-only and publish only a review draft.

## Pilot boundaries

Start with the private reviewed resources configuration in resource-review.md. This pilot keeps the facility, order, job, lot, bin, units, reservation, conversion factor and skill mix unchanged. One manager records the handoff and its reason. Use stable operator and machine codes. Never substitute a whole warehouse, extend an expired clearance or reinterpret an interval with a new roster.

1. Pause before the original shift expires. Reconcile physical issues for all recorded output. Review the receiving crew and remaining demand. Keep the original slots intact.
2. Add a top-level handoffs array to the private crew policy. Each entry is a complete copy of the preceding slot with a new review code, an after field naming the preceding review, new start and end timestamps and the reviewed replacement stations. Keep the same site and lot. For example, for review OK-1 use after OK-1 and review OK-2. A second replacement would use after OK-2 and review OK-3. Keep one successor per review and retain the entire chain. Apply edits atomically.
3. Verify each incoming person's pass through the full window and each machine's return to service in the owning systems. Refresh resource evidence. The new start must be at or after the last credited interval end. Conflicts with other active bookings block acceptance.
4. In Executive → Production choose Review next crew. Check the proposed window, station pairs, stock and remaining units. Choose Accept handoff, enter a reason and record it. The server rechecks the source versions and binds the preview to the run and register revision. On change, refresh and review again.
5. The run returns to Planned. Record new clearance and start separately. Output remains cumulative. Use incremental counts only. Complete inspection and receipt once. Use the payroll map for the union of all participating operators, including those who left. Each employee needs complete coverage in the same regular pay run. Equipment uses minutes per asset. Each employee's hundredths are rounded once per production run. The original blended rate forecast is withheld after a change.

The offline Shift handoff exercise in Production uses fictional data. Select First event, then Next event through the outage and transfer, or Finish shift for receipt and both interval summaries. It does not contact source applications.

## Deployment and recovery

Upgrade Workflow readers, writers and the evidence exporter together after a backup. No schema change or edits to other applications are needed. Do not enable handoffs until every reader understands the event. Existing work without a handoff remains readable. Older versions cannot replay a handoff. Preserve all current records during rollback and restore a matched pre-pilot copy in isolation. Reconcile subsequent events before switching.

Run node --test and node scripts/layouts.mjs. The synthetic crew tests cover revoked training, stale previews, repeat submission, partial output, issue matching, renewed clearance, operator hours and machine attribution. This pilot does not transfer stock between facilities, reserve external systems, approve payroll, control equipment or certify safety. Cross-site transfer requires separate shipment, receipt and custody evidence. Runs paused too late or with conflicting evidence require manual reconciliation.
