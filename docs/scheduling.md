# Scheduling

How the desk decides when work happens, and how to describe your shifts so the plan is one you can keep.

![Work before and after scheduling, with sample data](img/chart-leveling.svg)

## Automatic rescheduling

Open **Settings → Automatic rescheduling**. Existing desks default to earliest due first, priority 50 and proposed purchases allowed. Save a scheduling rule for the desk, then use **Product settings** to set each product's priority from 1 (highest) to 100 (lowest). Save each product separately.

| Rule | Which work gets first access to on-time slots |
| --- | --- |
| Earliest due first | Earlier demand week, then higher product priority |
| Confirmed orders first | Confirmed demand before forecast or replenishment, then due week and product priority |
| Product priority first | Higher priority, then earlier due week |
| Review only | Show unconstrained requirements, including overloads and past releases |

**Allow proposed purchases** assumes suppliers can deliver if an order can be released in the current week or later with the full lead time. These proposals still need purchasing approval. **Stock and confirmed receipts only** uses opening stock and recorded inbound orders. It generates no new purchase proposals. Record missing supply through Purchasing or simulate the other rule in Weekly planner.

Each recalculation preserves original demand weeks. The scheduler splits quantities into whole units and tries the latest feasible completion on or before each due date. It charges processing and setup time in the start week, requires components by that week and reserves subassembly capacity recursively. It protects on-time slots before trying later weeks. A second pass can move flexible batches to make room for constrained work when no job loses scheduled or timely units. This heuristic does not guarantee a globally optimal sequence.

## Shift calendars and fixed production

Open **Shift calendar** and choose a work center. Use a separate center for each machine that needs an independent calendar.

1. **Recurring shifts** replace the center’s weekly default. Choose a weekday and local start and end times. An earlier end means the following day. Shifts run in clock order and cannot overlap at the same center, including overtime across the Sunday boundary. Edit and save an existing name to update it. Removing the last custom block restores the default. Each shift starts with a fresh setup.
2. **Downtime & overtime** overrides one week and shift. The overtime cap replaces the recurring allowance. Downtime removes regular minutes first, then overtime. A 480-minute shift with 60 minutes of overtime and 120 minutes of downtime provides 360 regular minutes and up to 60 extra. Set the overtime cap to zero and downtime to 480 for a closure. The planner tries regular time across shifts before overtime for each batch. Financials lets you set the total hourly overtime rate. Until configured, it uses the regular rate.
3. **Setup & changeover** charges setup when an item starts a run. Contiguous units of the same item in a shift share that setup. Switching items adds a center-wide changeover unless a directional override exists. An A to B override does not affect B to A. A unit and its required setup must fit in the same shift.
4. **Locked production orders** reserve the item, quantity, start week, shift and resulting finish week before flexible work. Enter a unique ID or use **Prepare lock** on a run and supply the ID. The desk reserves locks in entry order and assigns finished output to open requirements. Locks survive recalculation and remain even if demand falls. Unlock before changing the order’s center, lead time, shift or horizon boundary. Unlocking releases a reservation without posting stock.
5. **Shift schedule** shows regular minutes after downtime, overtime usage, run sequence and shortfalls. A closure or missing component does not move a lock. The desk flags the conflict and still includes its planned output. Resolve the conflict before committing dependent work. Use automatic mode for material checks. Review only displays unconstrained requirements.

For assemble-to-order products, locked production covers orders and safety stock first. Remaining units count toward the parts forecast for their finish week. For example, with ten kits forecast, four locked and no other demand, the plan prepares parts for six more kits. Both scheduling modes use this rule. Opening or restoring an older desk recalculates affected requirements and keeps their existing IDs. If export files are on, corrections appear as new revisions. Review any purchases already placed against the old figures.

**Intrashift downtime** accepts multiple local time intervals for every week or just one week. For example, a Monday shift from 08:00 to 16:00 with lunch from 12:00 to 12:30 has 450 regular minutes. Overlapping intervals count once. Week-specific downtime minutes block time from the shift start. Work can resume at the end of an outage. Batches split only between complete units, and continuing the same run across a break retains its setup.

**Optional start** pins a locked order to a clock time including setup. Leave it empty to let the planner choose a continuous window. A new outage that overlaps a pinned run flags the conflict without moving it. The shift schedule and weekly planner show start, processing start and end times. Same-week subassembly production precedes flexible assembly. Review only is an unconstrained comparison.

Overnight runs belong to their starting shift week. Lead times remain weekly. Existing minute-only shifts use consecutive elapsed minutes from Monday midnight until edited. Planned labor includes setup, changeover and overtime. Standard unit margins use normal processing minutes.

![Shift calendar](img/calendar.png)

## Time zones, daylight saving and delivery times

In **Settings → Planning calendar**, save the Monday of Week 1 and an IANA desk zone such as America/Chicago. New desks start with the current local Monday and the browser’s zone. Existing desks retain relative weeks until you save a calendar. The start date stays fixed. Changing it reinterprets weekly demand, shift and lock dates. Exact deliveries keep their absolute timestamp. A calendar change that places an existing delivery outside the horizon or before its placement week is rejected.

Recurring shifts use local clock times. Available minutes, processing and overtime use elapsed time. A midnight-to-04:00 shift in Chicago spans 180 minutes on the spring transition and 300 minutes on the fall transition. A recurring time in a skipped hour advances by the clock gap. Repeated shift and lock times use the first occurrence. Run timestamps include the UTC offset. Time zone rules come from the browser and Node runtime.

In **Purchasing**, enter an optional **Arrival** date and time, then select the zone in which the supplier quoted it. An exact arrival overrides the due week. For a repeated hour choose first or second. A nonexistent arrival time is rejected. **Update delivery** revises the expected time for outstanding units. The purchase register shows the converted desk time. Untimed orders remain available at the start of their due week.

Automatic scheduling waits for the expected arrival before using those units. A partial receipt moves the received quantity into opening stock immediately. The outstanding quantity retains its expected time. A locked run that needs later material stays in place with a warning. Proposed purchases still use weekly lead times. Arrival updates never post receipts.
