# Phase 7R • Facility recovery review

## Implementation prompt

Verify PRs #91 and #92, audit the existing dispatch model and build a read-only comparison of local and alternate production for a disrupted customer order. Protect surviving work, verify each candidate against shared resources, show the costs and reasons for rejection, and test a realistic disruption through an exportable supervisor review. Keep repository changes in a draft PR.

## Use

In Executive → Recovery or Operations Pulse, run Recovery Lab with replanning allowed. Open **Facility comparison · recover one order** below the main results. It appears when the hold plan has uncovered units. Select an order, enter site setup and incremental unit quotes, then choose Compare facilities. Set budget, decision delay, contribution, lane rate and protected order in the main lab. Run the lab again after changing those settings. Changing comparison inputs clears that comparison.

This is a separate alternative to the main proposal. It uses the same disruption and hold plan, without buying the proposal's actions. Do not add their predicted benefits. An open outage blocks equipment, and existing bookings, shifts, skill dates, material draws and confirmed route capacity constrain each option. The operator must still confirm the snapshot, site capabilities, skill evidence, safety release and actual lot availability before making any real commitment.

## Decision rules

1. public/optimizer.js reconstructs the disruption and retains each original feasible batch. These assignments and their inventory, operators, machines and lane capacity are reserved in a copy. Already scheduled late work stays fixed. Other uncovered orders stay unresolved.
2. Only the uncovered remainder of the chosen demand enters public/twin.js. Try each plant independently, then the ordinary earliest-arrival network heuristic, which may split batches across plants. New work uses existing on-hand stock only. Surviving batches may depend on confirmed receipts. The lane carries finished goods to the home facility. No person, machine or work-in-process movement is inferred.
3. public/feasible.js verifies combined schedules including original and new assignments. An inconsistent hold plan fails the entire comparison. Missing resources, incomplete delivery, a missed deadline, an unmet locked order, missing quotes, negative net contribution or budget overruns prevent selection. No exhaustive global optimum is claimed.
4. All prices use integer USD cents. Charge setup once per plant used by new work plus incremental production cost per new unit and lane cost per moved unit. The margin input represents contribution before those additional charges. Rank eligible routes by modeled contribution less incremental cost, then earlier last arrival and fewer moved units. Running the comparison neither reserves real capacity nor modifies the executive decision.
5. Expand individual results for batch arrival, machine, employee, material lot and lane. Keep exported JSON private because it contains operational codes, schedules and quotes. The file is a review record only. Refresh the source snapshot and rerun after changes.

## Acceptance exercise

Run from apps/Workflow with Node 24.

```sh
node --test
node scripts/layouts.mjs
node scripts/recovery-demo.mjs BARTA-Facility-Recovery.html --facilities
```

The fictional Salina outage leaves four of eight DS-2003 units uncovered. The exercise adds ten frames and ten wheels to Hutchinson on hand after the original schedule was set. This optional stock is available only in the exercise. Two batches finish at Hutchinson and reach Salina by minute 213 against a minute 320 deadline. Four units at $125 contribution less $60 setup and $15 each leave $380 at zero extra freight. Uncheck the stock assumption, or change setup to $700, and compare again. Neither case qualifies. No actual savings were measured.

The phase is independent of the shift-handoff branch. It compares future demand in planning snapshots, never transfers an active run. Roll back the Workflow code and regenerate demos together. No database migration is required. A next step is a custody workflow for approved transfers with source release, shipment, receipt, discrepancy handling and destination clearance.
