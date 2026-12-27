# Prevention pilot

## Scope and evidence

The [15-destination audit](executive-audit.md) identifies record owners and access boundaries. The [execution pilot](execution.md) covers approval and backup. This increment uses the shared planning inputs rather than another task service.

- Purchasing, Sales, Production Demand Desk and Shipping supply commitments, open quantities, availability and revised estimates via the existing verified readers and optional Pulse feeds. Check the original purchase order and supplier notice revision. The selected snapshot may cover only part of the order. Only the modeled quantity is scored.
- Maintenance supplies known downtime when enabled. Training and Operations constraints come from the attached plan. Expiry and shortage warnings are deterministic. No fitted failure rates, employee behavior or supplier probabilities are inferred. Validate authorizations and current staffing independently.
- Accounting values are entered assumptions in whole USD, calculated in cents. No payroll, tax, financing, cash-flow, customer penalty or ledger effect is implied. IT, Marketing, Product Support, Payroll, Compliance and employee services retain their own records. No direct predictive feeds were added for them.

```mermaid
flowchart TD
  A[Future plan] --> C[Pulse validation]
  B[Orders and notices] --> C
  C --> D[Redispatch forecast]
  D --> E[Compare decision times]
  D --> F[Freeze order forecast]
  E --> G[Manager review]
  G --> H[Independent approval]
  F --> I[Observed delivery]
  I --> J[Score latest evidence]
```

## Review procedure

Choose Prevention. Check the facility indicators, schedule dates and partial coverage. The map shows planned work and observed constraints. A missing feed does not establish availability. The response lab considers hold, redispatch and eligible recovery options. Live quotes need a spending limit, per-unit incremental contribution, expedite quote, transfer cost per unit and a lead time in minutes. Do not enter zero to represent a missing quote. Inspect the selected supplier lot before using a quote. Only one delayed lot is considered for expedition per search. Fixture-only overtime and alternatives never enter configured searches.

The waiting comparison fixes already started jobs and recalculates alternatives. Lost contribution is the difference between modeled net now and after the selected delay. A negative difference can mean a cheaper plan with poorer service. The cutoff limits the selected candidate, not every possible response. An expired live proposal needs a fresh calculation. The demo uses a fictional clock. An existing approval cannot replace operational checks. The handoff only prepares a draft. Do not execute against stale schedules.

## Validation and limitations

Freeze the first redispatch prediction before delivery. The server checks the authenticated manager, workspace, current sources, quantities and dates, then recalculates. Each order has one frozen forecast. A conflicting submission rolls back the entire save. Keep independent backups before entering outcomes. Enter the on-time count for the modeled quantity with a dispatch reference once due. Observations are manager reports, not independently audited ledger or shipping entries. Corrections require a separately reviewed process. No overwrite or automatic training occurs.

[Rolling-origin evaluation](https://otexts.com/fpptr/tscv.html) motivates using only outcomes available strictly before each forecast. The local baseline uses the most recent known delay count. Review sample size, matched errors, missed warnings, false alarms, drift and empirical interval coverage on comparable orders. Intervention can itself change outcomes. Neither warning precision nor improved service proves avoided loss. The 42-case scorecard, 30-day exercise and three-facility schedule are separate synthetic datasets. No production accuracy or calibrated probabilities are claimed. Annual forecasts remain unavailable.

SQLite settings use forecast:v1 keys in the existing backup. Revert the Workflow code and matching browser assets together to disable the UI while retaining data. Older clients ignore these keys. Pilot scope is up to 10,000 forecast cases. Plan archival and correction controls before scaling.

## Measurements

On local Node 24, three warmups and twenty synthetic runs, median / p95 in milliseconds for building the combined scene were 0.75 / 1.22. Building it and comparing waits took 61.87 / 72.06. The month replay took 0.05 / 0.06 and 42-case scoring took 0.14 / 0.22. These exclude rendering, disk and network. Hosted searches run on demand in a worker, cancelled on edits and navigation. Offline exercise uses a bounded fictional input. Run Workflow tests and browser layouts before rollout.
