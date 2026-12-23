# Plan purchases and manage supplier risk

![Synthetic demand history. The 32-week totals are 1,632 frames and 847 decks.](../media/demand.svg)

## Turn demand into a decision

In the [weekly sample](../../demo-weekly-demand.csv), FRAME reaches 71 units in the week of December 7. That figure describes finished-product demand. It does not say how many components to buy.

1. Open **Demand Desk** as a Planner or Admin. Load the base plan. Confirm product IDs, purchased materials and the quantities needed per build. Do not include the same incoming order in both a base plan and Purchasing.
2. In **Demand intelligence**, import completed weekly actuals with the header `Product,Week,Actual`. Use the plan’s IDs and Monday dates. A zero means measured demand was zero. A missing week breaks the series. The example uses 2026 dates. Use dates appropriate to your planning horizon.
3. Compare the proposal with firm orders. Inspect model errors and explain any manual demand signal. A simulated increase is a planning question until the team reviews it.
4. Check eligible inventory. A unit on a quality hold, expired or outside the eligible warehouse can be physically present without being available. Compare inbound quantities with the dates they are needed.
5. Review the proposed purchase lots and release dates with the buyer. Check price, supplier and funding again before issuing an order. Submit the supply plan for review. Changed inputs can require a fresh proposal.

## Check production capacity

![Two work centers, proposed quantities and changes to material release dates](../../production-capacity-demo.png)

Read the load against the available minutes for each work center. An earlier build can move a material release forward. Compare the proposed schedule with the original, then inspect the affected purchase lots. A feasible work-center schedule alone cannot ensure parts will arrive. [Capacity assumptions and exports](../../REFERENCE.md#weekly-production-capacity).

## Test a disruption

![Fictional supplier sites and a regional outage simulation](../../supplier-network-demo.png)

In **Scorecards → Digital twin**, start with the current plan and change one assumption, such as a one-week receipt delay. Compare shortages and proposed alternatives. Check whether the alternate relies on the same upstream location. Record the assumptions alongside the decision. A simulation alone does not issue an order.

## Run the weekly review

| Screen | Question | Follow-through |
| --- | --- | --- |
| Control tower | Which critical cases are unclaimed? | Assign an owner and check the response deadline. |
| Scorecards | Is delivery performance getting worse? | Review underlying orders and promised dates before changing the assessment. |
| Quality | Are corrective actions past due? | Record findings and verify effectiveness separately from the credit. |
| Executive dashboard | Which supplier accounts for the most open exposure? | Compare exposure with available alternatives and delivery commitments. |

Claim the case, document evidence and submit the response for review. Accepted responses remain under monitoring. Correct the source record to clear the triggering condition. The tower itself does not send orders. News and weather monitoring depend on configured external services.

[Demand models](../../REFERENCE.md#demand-intelligence-and-supply-planning) · [Control tower](../../REFERENCE.md#supply-chain-control-tower) · [Supplier qualification](../../REFERENCE.md#supplier-onboarding-and-qualification) · [Network scenarios](../../REFERENCE.md#supply-chain-digital-twin)
