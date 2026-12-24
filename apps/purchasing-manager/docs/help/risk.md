# Risk and recovery

Know what could stop you, before it does. These pages read the same orders, stock and plans as the rest of the app, so there is nothing extra to keep up to date.

## Control tower

The **Control tower** gathers everything that needs a decision into one queue: shortages, late deliveries, outages, failed inspections and more.

![The control tower with the exceptions of the last days and a queue sorted by urgency](../images/control-tower.png)

1. Open a case. It says what is wrong, how much it affects and what to do about it.
2. **Claim exception** puts your name on it, so that two people don't do the same work.
3. **Submit response** records what you did. Someone else reviews it, and accepts or returns it.
4. The case clears by itself once the cause has gone. If the problem grows in the meantime, it opens again.

**Response rules** set who gets which kind of case and how many days they have. To begin with it is one day for critical cases and three for high ones.

**Executive dashboard** sums it up for the last 7, 14 or 30 days: open value at risk, delivery performance, time to clear a case and the suppliers behind it. Its charts show whether open cases are becoming fewer, and what share of the deliveries came on time each month. Every table can be exported for a meeting.

![The executive dashboard with value at risk, open cases by day, deliveries on time and the suppliers behind them](../images/executive.png)

## Have a plan for each material

**Suppliers → Continuity** lists each planned material with its suppliers, its backup and how exposed you are if deliveries stop.

1. **Add alternate** records a second supplier with its price, lead time and capacity. It only counts as ready once it has been reviewed.
2. **Create plan** writes down who acts, on what sign and with which steps.
3. **Log drill** shows that you have practised it.
4. When it happens, **Report disruption** and then **Activate recovery**. The app creates the request to the second supplier for you, for normal approval.

**Simulate delay** shows what a late delivery would do to each week, before it happens.

## See the network behind your suppliers

**Supplier network** puts facilities on a map, including your suppliers' own suppliers. You may find that two "independent" sources depend on the same factory.

![The supplier network on a world map, with the links between facilities](../images/supplier-network.png)

**Simulate outage** shows which materials and products a closed site would hit. Nothing in your records changes.

## Try it before it happens

The **Digital twin** is a copy of your plan to experiment with. Choose **Control tower → Digital twin**, then **What-if scenario**.

![The digital twin compares the plan before and after recovery](../images/digital-twin.png)

- Raise the demand, delay the deliveries, close a site or lose a supplier.
- The app finds a way to recover within your spending limit, and shows what it costs and what remains short.
- **Sensitivity grid** tries more than 20 combinations of demand and delay at once, so you can see where the plan breaks.
- **Save scenario** sends the plan for review with a task list. The live orders never change.

## Watch the outside world

**Risk intelligence** can watch a port, a country or a region. An Admin chooses **Monitor location** and names the place and the materials that depend on it. The app then checks the news and UK government announcements about every 15 minutes. The weather forecast can be added with a [setting](configuration.md#outside-information).

This uses the internet, but only for places that you add yourself. It sends the name and position of the place, never your materials, suppliers or orders. A signal is a hint to look into, not a fact, so someone always reviews it.

## Half an hour a week

A fixed time each week keeps small problems small. Go through these pages in this order:

| Page | Ask | Then |
| --- | --- | --- |
| **Control tower** | Which critical cases has nobody claimed? | Give each one an owner and a day. |
| **Scorecards** | Who is delivering later than they used to? | Open the supplier, look at the orders behind it and call them. |
| **Quality** | Which corrective actions are late? | Ask for proof that the cause is gone, then verify it. |
| **Demand intelligence** | Did last week's sales change the plan? | Load them and send the new plan for review. |
| **Executive dashboard** | Which supplier holds the most value at risk? | Check that the backup for it is ready. |

Correct the cause in the record itself, such as the order or the delivery. The case clears by itself after that.

The rules behind the scores are in [Planning and risk in detail](../reference/planning-and-risk.md).
