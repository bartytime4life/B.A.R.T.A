# A buyer’s walkthrough

**Which orders depend on parts we haven’t bought yet?** Smoky Hill Cycles has three bike models, two work centers and a 16-week plan. At the start of this comparison it is week 4. Both runs prioritize confirmed orders. Only the supply rule changes.

![With confirmed supply 250 bikes fit and 264 are unscheduled. With proposed purchases all 514 fit.](img/supply.svg)

**Try it offline.** Open `apps/production-demand-desk/docs/compare.html` from the extracted [repository ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip). The [standalone comparison](compare.html) also works if you download that file alone from GitHub using **Download raw file**. Open the saved HTML in your browser and switch the supply rule. No server, account or real order is involved. Print the selected view for a planning meeting.

## Three questions for the meeting

**1 · When does the plan first depend on new supply?**

Choose **Stock and confirmed receipts only**. The first uncovered due week is 9. All 34 bikes due that week lack a slot. Across weeks 9–16 that leaves 186 City Bikes and 78 Kids Bikes unscheduled. The buyer should check lead times now. Week 9 is the due week, so waiting until then could be too late.

**2 · How much purchasing would the alternative assume?**

Choose **Allow proposed purchases**. The planner now finds slots for the remaining 264 units. The 43 proposals total $48,719.60 at standard costs, displayed as $48,720. No order has been issued. Ask which suppliers can still meet the release dates before accepting the plan.

**3 · Where did the work go?**

Look at assembly in the [product tour](tour.md). Before scheduling, week 7 needs 3,408 minutes against 2,400 available. After scheduling, it uses 2,290. For example, seven City Bikes due in week 7 finish in week 6. The due date stays visible so the planner can explain the move.

| Measure | Confirmed supply | Proposed purchases allowed |
| --- | ---: | ---: |
| Bikes scheduled for their due week | 184 | 448 |
| Bikes scheduled early | 66 | 66 |
| Bikes without a slot | 264 | 0 |
| Total units in the production plan | **514** | **514** |

These are modeled production quantities, including forecast work. They do not measure booked orders, shipments or savings. The numbers come from the [shop records](../scripts/docs/sample-desk.cjs) and [comparison generator](../scripts/docs/compare.cjs). **Create bicycle example** in the app starts a different example.

## Try one product at your site

Use a separate evaluation database. Keep export files off until you choose the permanent publishing desk. Use a product with a known build time and one shared part.

| Bring to the pilot | Compare with the desk | Pass condition |
| --- | --- | --- |
| One order and a forecast | [Demand policy](how-it-works.md) | The planner can explain which quantities count |
| A physical count by location | [Inventory](user-guide.md) | Maximum build quantity agrees with a hand count |
| One confirmed delivery and one quote | [Purchasing](deliveries.md) | A quote alone cannot cover confirmed supply |
| A short shift and a fixed job | [Schedule](scheduling.md) | Fixed work stays put and the planner can explain any shortage |
| A backup and a known order ID | [Recovery](handoff.md) | The operator can locate the copy and verify the order in a separate test environment |

Record the original due week, the proposed action, its owner and the actual outcome. Compare those notes with your current planning process before deciding whether to expand to the [rest of the suite](connect-apps.md).
