# Recovery planning design notes

## Why a bounded search

In the combined equipment and supplier disruption, paying for faster delivery can leave the same orders late if the destination lacks a qualified operator. Evaluate the full set of proposed changes on one copy of the same disrupted snapshot. Compare with holding unaffected work and with ordinary rescheduling. Count a recovered batch once, even when several actions were necessary.

For the Node 24 application and offline browser demo, reuse the deterministic scheduler and enumerate a limited set of action combinations. Check resource use and job feasibility independently before ranking a plan. This keeps calculations inspectable without installing a solver. With *k* independent on/off choices, up to 2^*k* subsets need evaluation before considering sequencing. Completing that list still leaves the scheduler's other possible job sequences unexplored. Label the winner “best found” and disclose any search cutoff. An empty search result cannot prove every possible schedule infeasible.

Compare interventions under the same spending limit and order commitments. A cheaper plan that protects fewer deliveries may still deserve review. In the spirit of [Şeker and colleagues’ multi-objective analysis](https://optimization-online.org/wp-content/uploads/2021/04/8362-1.pdf#page=11), preserve alternatives where no evaluated plan is at least as good on every selected measure and strictly better on one. Recompute after a revised ETA, outage or staffing change. [Adaptive scheduling research](https://optimization-online.org/2021/02/8254/) explains why later observations can change decisions. A replay must use only evidence available at its simulated decision time.

## Solver options for later benchmarks

| Method | Best use and trade-off |
| --- | --- |
| Assignment or minimum-cost flow | Allocate divisible supply over known routes under capacity limits. Coupled staffing and indivisible batches require more constraints. |
| [HiGHS](https://github.com/ERGO-Code/HiGHS) | MIT-licensed LP and mixed-integer solver. Consider integer batches and fixed charges for transfers. Time-indexed models grow with horizon and resolution. |
| [Google OR-Tools](https://github.com/google/or-tools/blob/main/README.md) | [Apache 2.0](https://github.com/google/or-tools/blob/stable/LICENSE). Its [job-shop example](https://developers.google.com/optimization/scheduling/job_shop) models operation order and machine exclusivity. [CP-SAT](https://developers.google.com/optimization/cp/cp_solver/) uses integer constraints and distinguishes feasible, optimal, infeasible and unknown results. |
| Bounded heuristics | Reuse dispatch rules with case-specific alternatives. Local or beam search can broaden sequencing later but may discard useful candidates. |

Neither native solver was installed or benchmarked here. Before adopting one, verify the binding, transitively linked licenses, offline packaging, supported platforms, interruption behavior and reproducibility. Compare identical small cases with exhaustive schedules, then measure solution quality and runtime on larger workloads. Report an optimality gap only when a valid bound is available.

## Enterprise planning references

These vendor materials inform design questions. They do not establish measured performance or feature equivalence.

| Reference | Question for the reviewer |
| --- | --- |
| [SAP IBP what-if analysis](https://help.sap.com/docs/SAP_INTEGRATED_BUSINESS_PLANNING/252c83bbf8184915a56d4cdd0917ef06/aa7171c1f43b4060aeaf57183c648282.html) and [Kinaxis scenario planning](https://www.kinaxis.com/en/sop) | Can managers compare alternatives without changing the baseline or hiding conflicts across departments? |
| [Oracle constrained supply planning](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/26b/fausp/automatically-evaluate-and-select-alternatives-to-meet-demand-on.html) and [Odoo work centers](https://www.odoo.com/documentation/master/applications/inventory_and_mrp/manufacturing/advanced_configuration/using_work_centers.html) | Are alternate sources and work centers eligible, available and linked to the right operation? |
| [Dynamics 365 capable-to-promise](https://learn.microsoft.com/en-us/dynamics365/supply-chain/master-planning/planning-optimization/calculate-delivery-dates-using-ctp) and [Epicor Kinetic APS](https://www.epicor.com/en-us/products/enterprise-resource-planning-erp/kinetic/planning-and-scheduling/) | Can a delivery date be supported by actual production capacity as well as inventory? |
| [Blue Yonder planning and scheduling](https://blueyonder.com/solutions/supply-chain-planning/advanced-planning-and-scheduling) and [Siemens Opcenter case study](https://resources.sw.siemens.com/en-US/case-study-sboevn/) | Does a revised sequence respect machine and labor availability at each operation? |
| [IBM Maximo scheduling](https://www.ibm.com/docs/en/masv-and-l/maximo-manage/cd?topic=view-scheduling-work-based-resource-availability) and [ERPNext capacity planning](https://docs.frappe.io/erpnext/capacity-planning) | Are maintenance blocks and workstation calendars applied before offering an extra shift? |
| [Celonis process model](https://www.celonis.com/glossary) and [Foundry action permissions](https://www.palantir.com/docs/foundry/action-types/permissions) | Can a reviewer trace a delivery risk to the relevant orders and events while retaining separate authority over operational actions? |
