# Purchasing Manager reference

[Product overview](README.md) · [Help center](docs/guide/Home.md) · [Install](docs/guide/Install.md) · [Connect](docs/guide/Suite.md) · [Recover](docs/guide/Recovery.md) · [Uninstall](docs/guide/Uninstall.md)

| Area | Procedures |
| --- | --- |
| Start | [Import lists](#load-your-own-data) · [Permissions](#permissions) · [Solo review](#working-alone) · [Limits](#approval-rules-and-spending-limits) |
| Planning | [Demand](#demand-intelligence-and-supply-planning) · [Capacity](#weekly-production-capacity) · [Control tower](#supply-chain-control-tower) · [Digital twin](#supply-chain-digital-twin) |
| Suppliers | [Qualification](#supplier-onboarding-and-qualification) · [Portal](#supplier-portal) · [Sourcing](#strategic-sourcing-and-competitive-rfqs) · [Contracts](#contract-lifecycle) |
| Inventory | [Replenishment](#inventory-and-automatic-replenishment) · [Quality](#incoming-quality-and-vendor-returns) · [Warehouses](#warehouses-and-bins) · [Counts](#cycle-counts-and-physical-audits) · [Traceability](#lots-serials-and-product-traceability) |
| Suite | [Shared files](#shared-files) · [Ledger bills](#bills-from-ledger) · [Arrivals](#arrivals-from-shipping--receiving) · [Returns](#returns-to-vendors) |
| Administration | [Other devices](#access-from-other-devices) · [Snapshots](#backups-and-testing) · [Central Storage](#central-storage-backup-on-windows) |

> **Workspace rules.** Instructions for independent review assume team mode. [Solo Admin review](#working-alone) changes who can approve. New live accounting entries belong in [Ledger](#bills-from-ledger). Examples for journal delivery, payment runs, treasury and supplier invoice submission use a demo workspace.


Manage requisitions, quotes, approvals, purchase orders and deliveries in one shared workspace, and see the vendor bills Ledger keeps for each order. The included Production Demand Desk keeps material demand and scheduled receipts in sync.

## Run from GitHub

```sh
git clone https://github.com/bartytime4life/purchasing-manager.git
cd purchasing-manager
npm start
```

Use Node.js 24 or later. The app serves its own frontend and API. It needs a persistent disk for SQLite. GitHub Pages cannot run the server. See [Contributing](CONTRIBUTING.md) for development, tests and release checks.

## Start here

Use Node.js 24. On Windows run Launch.cmd or run `node server.mjs` in this folder. Open [Purchasing Manager](http://127.0.0.1:4320/) using the same browser profile as the earlier app. Node serves the app and manages a single shared SQLite database. The packaged runtime needs no npm install.

1. On first launch, create the initial Admin on the host PC. Choose an empty workspace, demo records, or **Import this browser’s records** if the old app saved data in this browser. Import copies the local records into the shared database and leaves the original browser storage in place. Only import data intended for the entire team. This option is available during first setup. Historical approvals and receipts are carried over as existing records without new reviewer identities.
2. If you work alone, skip this and see [Working alone](#working-alone). Otherwise, open **Settings → Add member**. Create at least one other Approver or Admin. Choose a unique login and an initial password of at least 12 characters. Share it privately. Each user can set a new password from Settings.
3. Open a separate browser profile for each simultaneous account on the same PC. Tabs in one profile share the session. Select the avatar to sign out. Sessions expire after eight hours. Administrators can change another member’s role, disable access or reset a password in Settings. These changes revoke that member’s sessions.

## Works with your other apps

Purchasing Manager works on its own. With one shared data folder it also works with these apps on the same computer. No app opens another's database.

| App | What passes between them | Usual address |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) | Sales shows the stock, requests and orders kept here. **Requisitions** names the sales order each production need is for. | http://127.0.0.1:4360 |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | The desk shares what production needs to buy. It can plan with the stock and orders kept here. | http://127.0.0.1:4387 |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | The dock sees orders to expect, and shares arrivals and goods sent back to vendors. | http://127.0.0.1:4340 |
| [Ledger](https://github.com/bartytime4life/Accounting) | Ledger enters bills from orders and receipts, and shares what is due and paid. | http://127.0.0.1:8766 |
| [Operations](https://github.com/bartytime4life/Operations) | Compares all the shared files and lists what disagrees. It changes nothing. | http://127.0.0.1:4350 |
| [Workflow](https://github.com/bartytime4life/Workflow) | Turns open requests, late orders and arrivals to post into tasks. The work itself is still done here. | http://127.0.0.1:4370 |

To connect them, follow [Shared data folder](#shared-data-folder). Then **Settings → Other apps** links to each one and says whether its files could be read. A link works only while that app is running. To use another address, set `PURCHASING_SALES_URL`, `PURCHASING_DESK_URL`, `PURCHASING_SHIPPING_URL`, `PURCHASING_LEDGER_URL`, `PURCHASING_OPERATIONS_URL` or `PURCHASING_WORKFLOW_URL` to it, without a trailing slash. With `PUBLIC_ORIGIN` set, only those addresses are linked, because other devices cannot open the usual ones.

### Orders that are not for production

Operations asks about every order line that has no production requirement, because one may have been forgotten. Mark the lines production does not use:

- Tick **Not for production** on the line when you write the request or order. An order keeps the mark from its request.
- For an item production never uses, tick **Not used in production** under **Inventory → item → Edit rules**. New lines for it, including automatic requests, start with the mark.
- For an order that already exists, open it and choose **Production use**. This works after issue too, and does not affect its approval.

The mark is shared as `not_for_production` on the line and is left off the printed order. These choices appear once the shared data folder is set up.

## Load your own data

A new workspace is empty, and **Overview** shows the first steps. The repository contains only invented sample data. What you enter is saved in `purchasing.sqlite` on your computer, and Git ignores that file, its backups and any CSV files.

1. In **Settings**, set the company name and currency.
2. In **Suppliers → Import list**, download the template, replace the example with your suppliers, save it as CSV UTF-8 and choose it. Only the name is required.
3. In **Inventory → Import list**, do the same for the items you stock. SKU, name and supplier are required. **On hand** becomes the opening stock in the bin you name, or in `MAIN/GENERAL`. Add other warehouses and bins before importing. Stock of items tracked by lot or serial must be identified before use.

The app shows what it will add and any rows to fix before it saves. A file is imported completely or not at all, up to 2,000 rows at a time. Suppliers and SKUs already here are left unchanged, so the same file can be loaded again after adding rows. Items start with automatic requests off. Turn them on for each item in **Edit rules**.

## Permissions

Internal members share purchasing records. Supplier users receive a separate order view scoped to their supplier organization. There is one purchasing organization, one workspace currency and one shared production plan.

| Role | Permitted changes |
| --- | --- |
| Admin | Team, workspace and all workflows, subject to independent approval unless [working alone](#working-alone) |
| Requester | Submit requests and revise own rejected requests |
| Buyer | Requests, sourcing, quotes, suppliers, contracts, order drafting and issue, demand decisions, return authorizations, supplier responses and CSV import |
| Approver | Approve or reject budgets, requisitions, purchase orders, contracts and count adjustments |
| Receiver | Record receipts, movements, transfers, cycle counts, physical audits and return shipments |
| Quality | Inspect deliveries, record supplier responses and verify corrective actions |
| Finance | Manage cost centers, propose budgets, assign funding, manage invoices, confirm opening costs and vendor credits |
| Planner | Manage base plans, forecast scenarios, demand decisions and CSV import |
| Viewer | Read only |
| Supplier | Respond to own released orders, announce shipments, exchange order messages and submit invoices in the demo |

Requisitions start in the approval queue. A buyer can download an RFQ from an approved request, compare quotes and create a PO. A PO draft requires submission and independent review before issue. In team mode, the author, most recent editor and submitter cannot review their own document, including Admins. Rejected documents can be revised. Review actions appear in Activity. Vendor bills and payments are recorded in Ledger, and **Invoices** shows them. In live workspaces, enter new bills in Ledger. The local invoice entry, posting and payment examples below use a demo workspace. Unpaid ones recorded here earlier can still be corrected and marked paid. Each one records the items amount separately from shipping, tax and other charges. An invoice can be paid once the value of the items received covers it, after paid and earlier invoices on the same order. Shipping, tax and other charges are recorded but are not checked against the approved order, and spend reports leave them out. Sending orders to vendors and actual funds transfers remain external.

The server validates writes against the current workspace revision. A form saves normally when others have changed unrelated records. If someone changed the same record, the save is refused and the form stays open with your entries so you can copy them before reopening it. While a form is open, the app defers automatic refresh, and closing it with unsaved entries asks for confirmation. The shared database is designed for one small team on one server.

If a supplier will not deliver the rest of a partly received order, a buyer can choose **Close short**. The received quantities become final, the order total and incoming supply follow them, and the original quantities stay visible. For a tracked item in automatic mode, a remaining shortage can create a new request for approval. After an order is cancelled, a buyer can open its request and choose **Reopen request** to order again.

Requesters can withdraw their own requests, and buyers can withdraw any request that has no order yet. A receiver can undo a delivery recorded by mistake from the order. Its units leave stock and the order waits for them again. Undo is refused after the stock has been used or moved, after a paid invoice covers it, or for receipts recorded before this option was added.

For older local invoices, a bill for goods that have not arrived shows as **Awaiting delivery**. **On hold** means it claims more than the order allows. Supplier names that differ only in capitals or spacing are treated as the same supplier.

## Demand intelligence and supply planning

Load a shared production plan, then open **Demand intelligence** in Purchasing Manager or expand the same section in Production Demand Desk. Both apps use the same server. Training runs locally on the server and needs no cloud AI account. The preview recalculates from shared records. It excludes what-if sliders.

1. A Planner or Admin imports completed weekly product demand in either app. Use CSV with the header `Product,Week,Actual`, plan product IDs, Monday dates in YYYY-MM-DD format and whole units from 0 to 1,000,000. Record actual demand including unfilled demand where known. A zero explicitly means none. Missing weeks break the series. Each file accepts up to 10,000 rows and 500,000 characters. Correct a value by reimporting its product and week. Duplicate keys within one upload are rejected. Export **Actuals CSV** to inspect the retained history of up to 156 weeks per product. Keep product IDs consistent across plans.
2. Select a product to inspect its weekly proposal and model errors. **Demand signal** adds a documented adjustment for a specific open week, such as a promotion or cancellation. Replacing the entry updates that week. Enter zero to clear it. Orders always set the minimum production quantity. Signal-only proposals work without training history.
3. **Planning policy** sets the model weight (default 70%) and safety buffer percentile (default 95). Review purchasing recommendations by material, including proposed lots, release dates, eligible inventory, expiring stock, holds and any mapped independent alternate. Download **Export supply plan** for weekly requirements. Check availability, price and terms before committing. Budget checks are per recommendation. Funding is checked again against actual commitments when requests are created.
4. Choose **Submit supply plan** in either app. A different Approver or Admin opens the pending run in Purchasing Manager and chooses **Review supply plan**. Publication checks the proposal against current inputs. If it changed, submit a new run. A new submission supersedes the previous pending run.
5. Publishing applies forecasts and buffers to shared planning, including the digital twin and control tower. Existing stock policies and the original input plan are preserved. Enabled replenishment rules can submit requisitions subject to existing controls. Purchase orders still require normal processing. **Restore original** removes the published overlay and recalculates replenishment. Existing purchasing documents remain. Loading a replacement base plan also retires the overlay, clears plan-specific signals and supersedes pending submissions.

**How the model works.** The engine uses the latest 12–104 consecutive completed weeks. A gap of over eight weeks before the forecast horizon falls back to the plan. For each product it compares regularized lag regression, a four-week moving average, a four-week cycle and last-week demand. It scores up to 16 rolling one-week predictions by mean absolute error (MAE), fitting each prediction on earlier weeks. The recent two-week average versus the previous six gives a capped ±35% demand signal. Half that change applies to the next week and decays by half per week. The proposal blends the result with the original forecast. Completed buckets retain their live forecasts.

The bill of materials converts aligned product errors to material errors. Safety stock uses the selected empirical percentile of cumulative errors over lead time, with at least one week of exposure and four aligned windows. Sparse data retains the inventory floor. This estimate cannot guarantee a service level. The plan nets eligible supply against demand and rounds lots to purchase multiples. Risk warnings flag exposed receipts separately. Open a published run after importing actuals to compare original and published MAE, bias and weighted absolute percentage error. Only weeks beginning on or after publication count. The latest 20 runs and the live publication are retained.

For an isolated demo with the January 2027 sample plan, try [synthetic weekly actuals](demo-weekly-demand.csv) and add 20 units to FRAME in the first week. [View the demo](demand-intelligence-demo.png). The example uses completed weeks through December 20, 2026. Use current dates for a new planning horizon.

### Weekly production capacity

Open **Demand intelligence → Production capacity** after loading a plan. A Planner or Admin can configure up to 40 work centers. Capacity is optional. Products without a routing remain unconstrained and appear in the preview when other products are routed.

1. **Add work center** and give it a unique name. Enter whole minutes per unit for each product using the center. Zero skips that step. A product can require several centers in the same week.
2. Set regular minutes, planned downtime and allowed overtime for each week. **Copy first week to all** fills a recurring calendar. Adjust individual weeks afterwards. Available minutes equal regular time less downtime plus overtime. Select a center to revise or remove it from the preview.
3. Inspect loads and scheduled units. The scheduler preserves firm units in their due weeks. It moves flexible demand to earlier open weeks only when every required center can accept the build. It tries nearby regular slots before earlier overtime slots. For shared resources it compares up to four distinct product sequences, minimizing excess minutes, then overtime minutes, then units multiplied by weeks advanced. This heuristic can miss a feasible schedule. It assumes same-week processing, fixed per-unit times and no changeover or storage constraints.
4. Resolve reported overloads before submitting. If firm work alone exceeds capacity, check shifts and delivery commitments. Check the material changes table for earlier purchase lots and release dates. Capacity feasibility alone does not guarantee parts will arrive on time. Use **Export capacity** and **Export changes** for CSV reports.
5. Submit the plan for independent approval. A capacity-only proposal can use the base forecast without historical demand. Publication applies the scheduled builds to material planning and existing replenishment rules. Demand Desk shows proposed and published work-center loads and quantities separately. Revising a center leaves the approved schedule in place until publication. Reviewers must request a fresh proposal if inputs changed.

The forecast remains separate from production timing. What-if increases add incremental demand in the affected week and can exceed approved capacity. Completed weeks stay fixed when replanning. Prior advances into closed weeks count as scheduled supply against remaining flexible demand. Verify actual production before relying on that assumption. **Restore original** removes the published overlay but retains draft capacity settings. Replacing the base plan clears its work centers. The portable scheduled-plan JSON uses the approved build quantities as its forecast for offline compatibility.

[View the two-center example](production-capacity-demo.png)

## Supply chain risk and business continuity

Open **Continuity** from Demand, Inventory, Suppliers or Scorecards. Select a material to see its primary source, forecast minimum, delayed or declined orders, disruptions and recovery options. The production plan supplies the primary name when available. Otherwise the inventory supplier is used. Export the exposure list to CSV for review.

### Supply chain control tower

Open **Control tower** in Purchasing Manager or expand **Control tower** in Production Demand Desk. Both read the shared workspace roughly every 1.3 seconds. New revisions refresh the dashboard. Purchasing Manager defers refresh during an open dialog and rejects stale saves. Watch the connection indicator if either server is unavailable. News, weather and other external integrations still follow their own refresh schedules.

The server checks the following sources on workspace updates and during daily refresh. The live plan includes mapped facility outages and linked receipts. Demand Desk sliders and digital twin simulations stay outside the exception queue. Without a plan the tower still tracks operational records such as purchase orders.

| Source | What opens a case | Default queue |
| --- | --- | --- |
| Shortage | A projected negative weekly material balance. A shortage within seven days is critical. | Planner |
| Inbound | An open order is overdue, declined or has a late promise or shipment. Overdue and declined orders are critical. | Buyer |
| Outage | An open facility loss. At least 50% loss or overdue recovery is critical. | Buyer |
| Disruption | An unresolved supplier incident. Critical severity or overdue recovery is critical. | Buyer |
| Quality | Supplier corrective action due today or overdue. Overdue cases are critical. | Quality |
| Contingency | An approved, unarchived scenario has overdue tasks. These cases are critical. | Planner |
| Intelligence | A monitored location has current signals awaiting review. | Quality |

**Response workflow**

1. An Admin can change the queue and calendar-day deadlines per source under **Response rules**. Defaults are one day for Critical and three days for High. Zero means today. Rules apply to new cases. A later rise to Critical can shorten an existing deadline. Missed deadlines escalate in the app after the due date. No external messages or orders are sent by the tower.
2. Buyers, Planners, Quality users and Admins can claim work in either app. Queues indicate responsibility and allow cross-team coverage. Open the case in Purchasing Manager to inspect the source, record evidence or release it back to the queue. An Admin can release another owner's working case.
3. A different Approver or Admin accepts or returns the response. Accepted responses stay visible under **Monitoring**. Changed impact can send them back to the owner. Correct the underlying record through its usual workflow. When the triggering condition clears, the server closes the case automatically. A recurrence opens a new case with its own history. The shared desk displays active cases and omits review notes.
4. Filter by source, priority or status, or select **My work** and choose **Export queue** for CSV. **Executive dashboard** shows current supplier exposure, delivery performance, response queues and 7-, 14- or 30-day case activity. Export supplier exposure or daily metrics separately.

At-risk inbound value sums remaining quantities times workspace unit prices on flagged orders, before taxes and landed costs. This amount represents open commitments. Actual loss depends on the outcome of each delivery. On-time performance uses all dated completions and open overdue orders. Mean time to clear uses calendar days between detection and clearance for cases cleared during the selected period. The server retains the latest snapshot for each of 30 recorded days starting at first use. Days without a reading are omitted.

[Operations preview](control-tower-demo.png) · [Executive dashboard preview](executive-dashboard-demo.png)

### Supply chain digital twin

Load a production plan in Production Demand Desk. In Purchasing Manager, open **Scorecards → Digital twin** to compare the current plan, a disruption and a proposed recovery. Demand Desk also shows scores, proposed tasks and shared scenario status under **Live inventory → Digital twin**. **Save contingency scenario** there captures the current Demand Desk settings. Simulations leave production demand, orders and inventory unchanged.

1. Map the primary and alternate facilities for each material in **Supplier network**. Submit alternate sources in **Continuity** for independent approval. Enter unit price estimates in workspace currency. A zero or missing estimate falls back to the inventory price.
2. Open **What-if scenario**. Combine demand growth, late receipts, supplier loss and a partial facility or regional outage. Set a price premium, spending ceiling, shared unit limit per supplier and optional safety stock target. A blank limit is unrestricted. A zero budget blocks purchases. Only priced options qualify with a budget. Without one, check unpriced quantities separately.
3. Use **Sensitivity grid** to compare demand and delay combinations with other assumptions held fixed. Select a case, then a material to inspect weekly balances and allocations. Weekly bars sum deficits across materials. The headline shortage adds each material’s largest deficit, even when those peaks occur in different weeks. Unit-weeks count a continuing shortage each week. Check individual materials when units differ.
4. A Buyer, Planner or Admin can **Save scenario** with a response owner. A different Approver or Admin can approve or return the snapshot. If recalculation changes the proposal, save a fresh case for approval. Buyers, Planners and Admins can record completion notes for approved tasks, export the checklist and archive scenarios. The overview flags pending reviews and due work. Approval authorizes the checklist only. Use normal recovery and purchasing workflows to activate a response or place orders.

**How to interpret results.** The score assigns up to 70 points for material-weeks with nonnegative balances, 20 for the share of materials with an eligible independent backup and 10 for the share with approved continuity plans. Backup coverage measures availability before applying spending and pooled limits. Treat this index as a planning aid. It does not estimate failure probability.

The model compares three allocation heuristics prioritizing scarce coverage, low cost or speed. Each addresses earliest deficits first, then optional safety stock. The highest score wins, with ties settled by fewer short unit-weeks, fewer unpriced units and lower estimated spend. Results depend on mapped dependencies and available data. There is no guarantee of a global optimum. The model uses the first weekly boundary reachable after lead time and excludes shared, disrupted, flagged or expired alternatives. Each route’s capacity is available once per horizon. Supplier limits pool units across materials, so choose comparable units. Order multiples can leave capacity unused.

![Demo with 25% extra demand, a one-week receipt delay and mapped alternates](digital-twin-demo.png)

### Multi-tier supplier network

Open **Continuity → Supplier network**. The network starts empty. Buyers and Admins maintain facilities and links. Planners and Quality users can also report and resolve outages. Approvers can review the map and run simulations.

1. **Add facility** for each direct supplier and upstream site. Use the exact supplier name for a primary or alternate. Each facility needs a unique name, region and coordinates. Use consistent region names for regional scenarios. Optionally associate an existing risk watch. A watch warning prompts review without changing physical capacity.
2. Open a direct facility and choose **Map material**. Each material can have one direct facility per supplier. The same facility can supply several materials. Map eligible alternates separately to check for common dependencies.
3. Open the downstream facility and choose **Add upstream**. Enter the upstream source's share of this facility's inputs and the days of buffer stock. Repeat for further tiers. Shares apply across the facility's outputs and cannot exceed 100% in total. Unmapped shares are assumed unaffected. Cycles and duplicate links are rejected.
4. Select a numbered pin or facility row to inspect suppliers, neighbors, links and outage history. Arrows point downstream. The deepest tier is the longest mapped path from a direct facility, starting at tier 1. Use the zoom buttons and scroll to inspect nearby sites. The map runs locally with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) land outlines.
5. **Simulate outage** applies a capacity reduction to one site or all sites with the same region name, ignoring case. The simulation starts today or on the plan start date, whichever is later. It replaces the selected sites' losses for the scenario and includes other open outages. Select a material for its dependency trace, weekly balances and alternate comparison. Export the analysis to CSV. Simulations do not save incidents, modify purchasing records or change the production plan.
6. For a confirmed event, select **Report outage** on the facility or use **Live inventory → Supply continuity → Facility dependencies** in Demand Desk. Restore the site in Purchasing Manager when it recovers. Both views update through the shared server. A reported loss runs through its expected recovery date. An overdue open outage remains in the model until restored.

**How to read the estimates.** Each upstream loss is multiplied by its input share after buffer days have elapsed. Local losses apply to the remaining capacity. The model estimates missed units at weekly boundaries for base-plan receipts and on scheduled dates for linked orders. It uses the actual PO supplier where known. Scheduled orders from suppliers without mapped facilities are assumed unaffected. Missed units round up and remain absent from later balances. Added deficit is the largest weekly increase in shortage. Product links identify bills of materials that use the input. They do not establish actual missed builds.

Mitigation suggestions compare ready alternates against known common facilities, location warnings, outages, available capacity and lead time. Review a recommendation before activating a recovery plan. The model cannot establish independence beyond the mapped data. It does not reserve capacity, split orders automatically or commit funds.

![Demo regional outage simulation with five fictional facilities](supplier-network-demo.png)

### External intelligence and automated alerts

In **Continuity → Risk intelligence**, an Admin can choose **Monitor location**. Enter a public place name, coordinates and a comma-separated list of inventory IDs. Use a port, regional hub or country name that appears in the news. Use separate watches for different places. No locations are monitored by default.

The server checks one due location every 15 seconds, targeting one refresh per location every 15 minutes for up to 40 active watches. Leave the server running. Provider delays, throttling and timeouts can extend this interval. The server sends the place name to the configured news provider and GOV.UK. Open-Meteo receives coordinates rounded to three decimal places when weather is enabled. Material IDs, orders, supplier records and review notes stay local.

| Feed | Server configuration | Coverage |
| --- | --- | --- |
| [GDELT DOC](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/) | Default news source, no key | Recent articles on logistics, conflict, sanctions and trade. Public service limits may cause HTTP 429. |
| [NewsAPI](https://newsapi.org/docs/endpoints/everything) | Set `NEWS_API_KEY` to use it in place of GDELT | The same 24-hour query window applies. Use a plan with appropriate freshness, request limits and rights. |
| [GOV.UK announcements](https://docs.publishing.service.gov.uk/repos/search-api/using-the-search-api.html) | Automatic independent feed | News stories and press releases from the last seven days with the place name and relevant geopolitical or transport terms in the headline. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). |
| [Open-Meteo](https://open-meteo.com/en/docs) | Set `OPEN_METEO_API_KEY` for the customer endpoint. For eligible noncommercial evaluation only, set `RISK_WEATHER_MODE=noncommercial`. See [provider terms](https://open-meteo.com/en/pricing). | Weather data by Open-Meteo. Local thresholds flag seven-day forecasts with daily precipitation of at least 50 mm or gusts of at least 80 km/h on UTC days. |

Set environment variables on the server and restart it. Keep keys out of Git and browser code. No key is needed for the government source. Weather remains unconfigured without one of its settings. Each location shows the last attempt, last success and errors separately for each feed. A failed feed retains previous results for inspection but removes its signals from current risk. Results older than 45 minutes are stale.

News and government queries each inspect up to 50 recent results per poll. English headline filters can miss local-language events or flag unrelated stories. An alert is a lead for review. It can raise a material to Watch and appears in the in-app notifications and Demand Desk **Supply continuity** panel. It does not create an incident, suspend a supplier, issue an order or notify a supplier. Current events are deduplicated per location. Up to 500 recent signals are retained per active location.

Buyers, Planners, Quality staff and Admins can open the source, acknowledge a signal or dismiss it with notes. Acknowledgment clears the new alert while keeping the signal in the outlook. Dismissal removes its influence. Select an affected material to report a confirmed disruption. Admins can stop a watch from the location row.

### Predictive delay outlook

For each SKU, the server counts distinct completed POs due in the last 365 days with recorded receipts. It compares the last receipt with the PO due date. With five or more observations, the estimated late rate is `(late + 1) / (sample + 2)`. Each order counts once per SKU, so a late line can affect every SKU in a multi-line order.

The outlook compares the peak unit shortage under the base production plan with a one-week receipt delay. It also weights the change in peak shortage across zero to four weeks of delay using observed frequencies, rounding late days up to weeks and adding one on-time and one week-late observation. This is a planning estimate based on past performance. A late rate of at least 40% with positive estimated extra shortage raises a Watch signal. External reports remain separate from the statistical estimate. Missing plans or small samples leave unavailable measures blank.

### Monitoring and diversification

- Purchasing Manager checks open orders, requested delivery changes, shipment arrival dates, qualification holds, supplier risk, base forecast shortages and recovery deadlines alongside configured external feeds. Carrier tracking depends on reported shipment updates.
- **Supplier mix** groups ordered units by supplier for the SKU over the last 365 calendar days, including today. Issued, in-transit, partially received and received POs count once each. The calculation uses the order date. A largest share of 80% or more flags concentration. A dash means there is no qualifying order history. The alternate detail estimates the largest share after adding the recovery quantity to that source. This estimate does not change the orders.
- **Watch** highlights exposure such as concentration, an open disruption, missing backup, overdue review or multiple ready alternates in one region. **High** flags critical or overdue incidents, a primary problem or projected shortage without a ready backup, and an active response with an unavailable backup, invalid plan or missed target. Critical and overdue incidents also raise the affected supplier's risk across materials.
- In Production Demand Desk, open **Live inventory → Supply continuity**. Planners, Buyers, Quality users and Admins can report a primary-source disruption there. The shared revision updates the purchasing workspace, supplier risk and production action queue. The desk shows risk summaries, available alternates, expected recovery and response targets. Procedure details and review notes stay in Purchasing Manager.

For a production material, use **Simulate delay** to compare base and delayed weekly balances. The simulation shifts all scheduled receipts for that material by one to four weeks. If a plan and ready source exist, select it to model one additional delivery of the plan quantity. Arrival rounds up to the next weekly boundary from the plan start. A delivery outside the horizon adds no stock to the displayed weeks. This exercise uses the base forecast, excludes proposed orders and leaves stock, purchase orders and the shared scenario unchanged.

### Prepare and respond

1. A Buyer selects **Add alternate** for a registered supplier. Record region, lead days, available capacity in the item's unit and a validity date. An independent Approver or Admin reviews the source. To replace an approved source, retire it and submit its updated terms. RFQs highlight ready alternatives with capacity across all requested SKUs.
2. A Buyer or Planner creates a plan with an owner, trigger, recovery steps, minimum quantity, recovery target in calendar days and review date. An independent Approver or Admin reviews it. Submitting a revision replaces the current plan and preserves previous versions. Changing the primary or unit requires a new plan. Admins can perform each role but cannot approve their own submissions.
3. Log exercises with evidence and a pass or fail outcome. A failed drill blocks activation until a successful retest or approval of a revised plan. A ready alternate must be approved, current, distinct from the primary and free of disqualifying risk, qualification, disruption and delivery issues. Capacity and lead time must meet the current plan when one exists.
4. Report disruptions against a primary or approved alternate. Enter impact, severity and expected recovery. Update mitigation notes or resolve the incident as conditions change. A critical disruption to the inventory supplier pauses automatic replenishment requests for that SKU. An active response also pauses those requests.
5. Select a ready source and **Activate recovery**. Record the rationale. A Buyer can submit one linked **Recovery requisition** per response within the remaining lead time and capacity. Check existing demand and open orders before submitting. The request follows normal budgeting, approval and sourcing workflows. Activation itself creates no order, changes no stock and leaves the primary supplier in place.
6. Resolve the incident and **End recovery** separately, recording the outcome. Existing purchasing documents keep their own lifecycle. Ending a response releases its replenishment hold and preserves the request link and response history.

## Supplier audits and development

Open **Suppliers → Development** or **Scorecards → Development**. Select a supplier, including one without a qualification file. Buyers, Quality staff and Admins can start work. Approvers can review records. Export the cross-supplier summary or an individual supplier's work list as CSV.

1. **Schedule audit** with a scope, owner and due date. Quality or an Admin records the result and internal observations. A pass closes the audit. A finding creates a corrective plan. Add further plans from the audit while it is in follow-up. The audit stays open until every linked plan is verified.
2. **Corrective plan** records the required outcome, severity, owner and deadline. A supplier can open **Improvement actions** in its portal and submit the root cause, correction, preventive measures and evidence notes. Buyers, Quality or Admins may also enter responses. A different Quality user or Admin checks effectiveness and closes or returns the response. Returned work keeps its history. Receiving actions remain separate and contribute to the combined action count.
3. **Evaluate supplier** records a period, observations and next review date. Rate quality, delivery, service and value from 1 to 5. Each contributes up to 25 points. The evaluation preserves the on-time rate, overdue orders and open corrective action count at submission. The summary compares the last two scores in submission order. Only the latest evaluation sets the next review.
4. **New goal** sets a numeric baseline, target, unit, owner and deadline. Start from an audit, plan or evaluation to retain the link. Staff or the supplier can log measurements with supporting notes. Reaching or passing the target in either direction sends the latest measurement for independent verification. Only closed goals count as achieved.

Suppliers see their own plan and goal details, including owners, responses and verification feedback. Keep confidential information in internal audit observations and evaluation notes. Evidence for this workflow is entered as text. Owner names describe responsibility and do not grant account access.

Demand Desk shows the latest evaluation score, open audit and plan counts, verified goals, overdue follow-ups and next due date alongside supplier risk. A critical open plan raises risk to High. Other open plans, overdue work or a score below 70 trigger at least Watch. An audit in follow-up uses the deadlines of its plans. These signals do not automatically suspend qualification.

## Supplier onboarding and qualification

1. Open **Suppliers → Qualification** as a Buyer, Quality user or Admin. Enroll a registered supplier. Choose 1–20 distinct requirements, including any certificates, general documents and up to one insurance coverage with a minimum limit. Check these carefully before saving. Requirements are fixed at enrollment.
2. The linked supplier can open **Compliance documents** in the portal. Complete the business profile and upload a PDF, PNG or JPEG up to 3 MiB per submission. A Buyer or Admin can enter this information on the supplier's behalf. Certificates and insurance require expiration dates. Upload replacements as new versions.
3. A Quality user or Admin other than the uploader reviews each file. Confirm coverage with the insurer or broker independently, then record the check date and private confirmation reference. The app checks dates and minimum coverage. It does not contact insurers, authenticate certificates or scan attachments for malware. Return incomplete submissions with feedback or revoke invalid evidence.
4. An Approver or Admin independent of the submissions can qualify the supplier once all requirements are current. Record a reason and next review date. Suspend a qualified supplier before editing its profile. Changing legal identity requires fresh evidence.

Enrollment immediately blocks new PO submissions, approvals, issues, RFQ awards and contract signatures until qualification. Admins can extend this rule to all suppliers under **Qualification policy**. Existing receipts and payments can continue. Verified evidence remains valid through its expiry date while a replacement awaits review. A missing current document or overdue qualification review causes a lapse.

The server checks internal risk signals after changes and on its daily check. Review changes in **Risk history**. Portal notices cover onboarding and decisions, with renewal reminders at 30 days, 7 days, on the due date and after expiry. The optional supplier webhook also relays these notices without a PO number. Demand Desk shows qualification, next renewal and holds on new commitments. Evidence and private verification details stay in Purchasing Manager.

Use a full SQLite backup to retain uploaded files. JSON exports omit the attachment bytes. Protect the database and backups as confidential supplier records.

## Supplier portal

1. A Buyer creates a supplier. In **Settings → Add member**, an Admin chooses **Supplier** and the exact supplier organization. Create a separate account for each contact. Give the contact the HTTPS workspace address and initial credentials through a secure channel. The same login opens the portal automatically. Localhost is only reachable on the host PC.
2. All accounts for that supplier see the same released orders, including historical received orders. Check supplier names before issue. Supplier accounts cannot switch organizations, become staff accounts, access Demand Desk or read other suppliers’ orders. Disable obsolete accounts in Settings. Vendor access changes revoke existing sessions.
3. Open **Supplier activity** on Purchase orders, Receiving, Suppliers or Invoices. The supplier can confirm quantities and delivery date, propose a new date or decline. The Buyer may accept a proposed date or request another response. The original PO due date remains available for performance reporting. Declined orders no longer contribute expected supply until reopened. The Buyer handles cancellation or replacement.
4. After confirmation, use **Announce shipment** for each dispatch. Supply carrier, tracking number, ETA and shipped quantities. The server limits quantities to outstanding balances. Notices can be withdrawn before receiving. **Receive items** can target a specific notice. A blank selection allocates receipts to earliest arrivals first. Stock, inspection and costing still depend on actual receipt.
5. Demand Desk shows **Supplier responses and shipments** alongside linked POs. Within the plan horizon each open shipment replaces the corresponding quantity at the original date. Unshipped quantities use the confirmed date or the original due date. Arrival notices do not increase on-hand balances.
6. **Demo only.** **Submit invoice** sends structured invoice lines, tax and gross total in the order currency. Finance can return it with a reason or select a tax code and accept it for existing three-way matching. One current invoice covers a PO. Supplier submissions do not post journals, release payments or bypass receiving. Suppliers can follow recorded, scheduled and paid status.

### Communications

Order messages are shared with all contacts for that supplier. Keep confidential internal notes out of these messages. The portal records order issue, responses, shipment notices, receipts, cancellations and invoice updates. The daily check reminds suppliers of unanswered orders and confirmed deliveries due within two days or overdue. Activity on the same day suppresses reminders.

External notification delivery is disabled by default. To relay new Buyer and system messages to an email or messaging service, configure `SUPPLIER_WEBHOOK_URL` and `SUPPLIER_WEBHOOK_TOKEN` on the server. The HTTPS receiver must map the exact supplier name to a verified recipient. It receives bearer-authenticated JSON with `id`, `company`, `supplier`, `order`, `from`, `message` and `time`. Deduplicate by the event ID in the `Idempotency-Key` header, treat message text as plain text and acknowledge with HTTP success. Only suppliers with active portal accounts are eligible. Queued events persist in SQLite. Retries back off from 30 seconds to one hour. Admins can see the pending count under **Supplier activity**. There is no built-in email delivery service.

## Approval rules and spending limits

Admins can open **Settings → Edit rules**. Both amounts use the workspace currency. A blank second-review threshold keeps one independent approval for every submission. A blank order maximum leaves the order size unrestricted.

- At or above the second-review threshold, a requisition or purchase order needs two different independent reviewers. Allow for at least three accounts including the submitter. The first approval leaves the document in the approval queue. Either reviewer can reject the document before final approval.
- The review count is set at submission. Previously submitted documents keep their existing requirement. A rejected document must be revised and submitted again.
- The per-order maximum applies when submitting, approving and issuing a purchase order. An order exactly at the maximum is allowed. Buyers can save larger drafts for revision. **Return to draft** clears reviews and requires a new submission. Existing activity records remain available.
- These controls apply to each document individually. They do not track cumulative budget usage or convert amounts when the workspace currency changes.

### Working alone

By default another person must approve everything you submit. If you are the only user, choose **Just me** when you create the workspace, or open **Settings → Edit rules** and choose **Admins can approve their own**. Admins can then approve everything they submit: requests, orders, count adjustments, contracts, budgets, supplier evidence and qualification, corrective plans, alternate sources, continuity plans, supply plans, scenarios and control tower responses. You still press Approve or Review on each one, and the record shows who did it. On a purchase order, **Place order** saves, submits, approves and marks it issued in one press, and Activity records each step. **Save draft** keeps the order for later. The order maximum still applies. Other roles still need another reviewer. This setting cannot be combined with a second approval. Choose **Another person** to return to independent review if others join.

## Purchasing ledger and month-end close

In your own workspace the books are kept in Ledger, so this section applies to the demo. The app refuses new entries of these kinds, and anything recorded here earlier stays readable.

Use **Invoices → General ledger** as Finance or Admin. The purchasing subledger uses the workspace currency. Export CSV or review outbound journals for a configured accounting destination. Opening balances, sales, payroll, inventory consumption and manufacturing journals remain outside this ledger.

1. **Before posting**, review **Accounts** against your chart. Codes must be distinct. The first journal (including a receipt carrying charges) locks the mapping and currency. Assign the PO cost center before that PO's first journal. Existing paid bills and historical receipts are not automatically posted. Reconcile those separately at cutover.
2. **Tax codes** stores a percentage with up to two decimal places and a recoverable or expense treatment. Create a new code for a rate change. None means no tax. The selected rate applies once to the entire PO after confirmed credits, rounded to cents. Verify the proposed gross amount against the supplier bill. Tax enters the budget commitment, and posting checks available funding for taxed bills. There is no automatic jurisdiction selection, mixed line taxation, tax filing or discount-related tax adjustment.
3. **Receiving** records freight, duty and other charges allocated manually per inventory line for that delivery. They increase both inventory cost books and post a separate debit to inventory and credit to landed clearing on receipt. Do not enter freight already billed as a PO line again. Reconcile the clearing account with separate carrier and customs bills externally. These accruals do not create extra supplier payments or PO budget commitments.
4. **Post invoice** locks a matched bill. Enter an open posting date for a late bill, keeping the original invoice date. Posting debits purchases and the applicable tax account and credits AP. **Mark paid** posts the invoice first if necessary, then debits AP and credits cash and any early discount. Discounts use the gross bill. Check the account mapping and tax treatment before posting. Correct posted invoices through **Reversals**.
5. Select a month to review account activity and export CSV journals, tax details and landed charges. Amounts use decimal currency units. Import each journal once as a group, preserving all lines and the journal ID. Exports can overlap. **Production Demand Desk → Live inventory → Purchasing ledger** shows posted monthly purchases, taxes, charges, payments, net AP movement and close status. Only aggregate ledger data is sent to that panel.
6. **Close period** permanently locks purchasing postings through a completed calendar month. Review open receipts, legacy records, unposted bills, clearing accounts and external reconciliation first. Back up the database. Supply a reconciliation reference. The server verifies balanced cumulative totals and rejects undated unpaid bills or unposted bills due for posting through the cutoff. Close history retains the user, timestamp, reference, journal count and cumulative totals. Closing does not freeze production planning or operational stock movements.

## Accounting destinations and reconciliation

> Journal delivery and reconciliation examples apply to the demo. Use only test destinations. Live purchasing still supports exchange rates.

In your own workspace the books are kept in Ledger, so this section applies to the demo. **Exchange rates** and **Automatic rates** still work there, under **Invoices**, because orders in another currency need them. The app refuses new entries of these kinds, and anything recorded here earlier stays readable.

Finance and Admin manage these workflows in **Invoices → General ledger**. Demand Desk displays the latest rates, pending journal counts per configured destination, monthly realized FX variance, reversal counts and the exception count from the latest comparison per supplier and currency. It cannot send journals or change accounting records.

- **Exchange rates** records workspace currency per unit of supplier currency, effective date and source. Enter a three-letter uppercase code and a positive rate with up to six decimals. **Automatic rates** accepts a list of supplier currencies. The server checks the [ECB daily reference feed](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) at startup, after enabling and hourly. It divides the workspace quote by the supplier quote, keeps the publication date and skips existing currency/date pairs. Unsupported codes, dates over seven days old and network failures leave prior rates intact. Check the displayed dates before relying on estimates. Clear codes to disable.
- Select the currency on a new or editable PO, then enter unit prices in that currency. Changing currency clears the prices. Each draft save locks the latest effective rate and rounds each converted unit to cents for approvals, budgets, inventory and commitments. RFQs and contracts remain in workspace currency. Both currencies use two decimal places. Confirm the workspace currency before setting up rates or orders.
- Enter invoice lines, gross bill and payment amount in supplier currency. Tax and discount rounding occur separately in each currency. Open cash projections use the latest rate. Enter the actual workspace debit from the bank for foreign settlements. The ledger retains the reference rate and records the difference between actual cash plus book discount and the recorded liability as FX variance (default 7900, positive for loss). For example, EUR 100 at 1.20 books USD 120. A USD 125 debit records USD 5 FX loss. There is no period-end revaluation.
- **Statements → New comparison** compares a supplier's current outstanding invoice balances in one currency against unpaid bills, including held bills. Paste two columns without headers, separated by comma or tab, for example `INV-204,125.50`. Use nonnegative amounts without grouping separators. Invoice IDs match without regard to case. Duplicate IDs are rejected. A blank list represents a zero balance. Open the saved reference to inspect or export differences. Review missing items and correct the underlying records before comparing again. This is a snapshot, not a historical reconstruction or an automatic write-off.
- **Reversals** posts an equal and opposite journal today with the original journal ID, actor and reason. Reverse the payment first to reopen a paid bill, then reverse the invoice to revise it. A replacement cannot predate the reversal. Reversals preserve closed months and are delivered as new journals. They do not move money or reverse inventory receipt charges.

### Configure journal delivery

Connectors are off by default. Set a stable, unique `ACCOUNTING_ENTITY` (1–50 letters, digits, hyphens or underscores) and the desired destinations in the server environment, then restart. Test in a separate workspace with its own entity. Finance and Admin initiate outbound journal delivery from **General ledger → Connectors**.

#### QuickBooks Online and Xero

Authorize the provider application externally first. Use a sandbox or demo business and check the target base currency and chart. The adapters send one journal at a time, including reversals. They do not import a chart, create supplier bills or initiate payments.

| Server setting | QuickBooks Online | Xero |
| --- | --- | --- |
| Destination | `QBO_REALM` numeric company ID. Defaults to sandbox. Set `QBO_PRODUCTION=true` only for the intended production company. | `XERO_TENANT` authorized organization ID |
| Base currency | `QBO_CURRENCY` | `XERO_CURRENCY` |
| Account mapping | `QBO_ACCOUNTS` JSON object from local code to remote account ID | `XERO_ACCOUNTS` JSON object from local code to remote account code |
| Authentication prefix | `QBO` | `XERO` |

Supply string values for every used account, for example `{"5000":"41","2100":"42"}` for a two-line journal. Use your actual mappings. For [QuickBooks JournalEntry](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/journalentry) postings to AP, set `QBO_VENDORS` to a JSON object mapping each exact supplier name to a string vendor ID. The app posts directly to the configured company. [Xero manual journals](https://developer.xero.com/documentation/api/accounting/manualjournals) are created as drafts with explicit tax lines and no automatic tax. Map restricted system accounts, including AP and bank accounts, to appropriate clearing accounts. Review draft postings in Xero.

For each prefix, use one credential source. Keep credential files outside the source tree and web roots in a directory accessible only to the server account.

- Set `QBO_TOKEN` or `XERO_TOKEN` to a current OAuth access token, or point the corresponding `_TOKEN_FILE` variable at a plain text access token file.
- For automatic refresh, set `_CLIENT_ID`, `_CLIENT_SECRET` and `_OAUTH_FILE` with the same prefix, e.g. `XERO_OAUTH_FILE`. Use a separate writable file per connection initialized with `{"refresh_token":"<authorized refresh token>"}`. The server refreshes on delivery and atomically replaces the file with updated tokens and expiry. Use a single server writer. See [Intuit authorization](https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization) and [Xero authorization and offline access](https://developer.xero.com/documentation/guides/oauth2/auth-flow).

Review the target and amount before sending. Zero-value journals advance locally. Confirmed provider IDs appear under **Delivery receipts**. An interrupted or unconfirmed attempt blocks further sends to that destination. Check for the entity and journal key in the destination first. Use **Resolve** with the actual remote ID or enter `ABSENT` only after verifying no entry exists. [Xero retry protection](https://developer.xero.com/documentation/best-practices/data-integrity/idempotency) expires after six minutes. Changing entity, company or environment starts a new queue.

#### SQLite and generic HTTPS

- Set `ACCOUNTING_SQLITE` to an absolute path for a separate SQLite staging database. The connector writes one JSON payload per unique entry key to `purchasing_journals(entry_key, payload)` in a transaction. Repeating an identical entry is safe. Conflicting content stops the batch.
- Set `ACCOUNTING_URL` to an HTTPS receiver you control and `ACCOUNTING_TOKEN` to its bearer token. Keep the token on the server. The connector POSTs JSON with an `entries` array. Each object contains `key` (for example `PLANT1-GL-1`), `entity`, `currency` and `journal`. Journal lines carry `account`, `name` and signed integer `value` in hundredths, positive for debit and negative for credit. FX rates are millionths. The receiver must deduplicate by key, check for conflicting content, persist the entries and return HTTP success with all keys in order, for example `{"accepted":["PLANT1-GL-1"]}`. A timeout, concurrent workspace edit or incomplete response may require replay.

Use **Connectors → Review** to check the destination and next 50 pending journals, then **Send journals**. This sends all journal types in creation order, independent of the report month. The first batch starts with existing journals. Changing the destination or entity starts a new queue. Check for overlap with earlier imports. Delivery confirms receipt by the configured adapter only. Reconcile downstream postings separately.

## Treasury, supplier runs and bank reconciliation

In your own workspace the books are kept in Ledger, so this section applies to the demo. The app refuses new entries of these kinds, and anything recorded here earlier stays readable.

1. Finance or Admin opens **Invoices → Treasury → Add account**. Use an account label, end-of-day opening balance in workspace currency and minimum reserve. Do not enter routing details. Statement balances are maintained by import.
2. Post and schedule matched bills for the same date. Under **Payment runs → New run**, choose the account and invoices. Submission reserves each bill. A different Approver, Finance user or Admin approves the run. Approval checks available balance after reserves, approved runs and outstanding payments. A changed conversion estimate requires cancellation and resubmission. An unassigned unmatched payment conservatively reduces the approval capacity of each account.
3. Finance exports the approved CSV to review payment instructions. Execute payments externally. Confirm only a fully settled run on its scheduled date or later, recording the batch reference and actual individual debits. The app uses the scheduled date as the effective payment date. If only some payments succeeded or dates differ, cancel the run and record actual payments individually. Cancellation never stops a bank transfer.
4. Paste statement rows under **Treasury → account → Import statement**. Use ISO date, unique transaction ID and signed workspace amount, comma or tab separated, with no header. For example `2026-01-02,TX100,-125.50`. Each statement covers the next dates through its end date. Opening balance plus rows must equal closing balance. Check carefully before submitting because statement imports are permanent.
5. Select a debit and review an equal unmatched payment or a complete run with the same debit. Verify the reference and date before confirming. Explain unrelated bank activity with a note. Matching and notes do not post journals. Reopen a transaction before correcting a match or reversing a reconciled payment.
6. Projected 30-day headroom equals statement balances less reserves, outstanding payments and scheduled, ready or estimated purchasing cash outflows through day 30. Unmatched historical payments can understate headroom. Reconcile before relying on it. The estimate excludes future deposits, held bills and uncommitted demand. Production Demand Desk receives summary amounts, run and exception counts and rate status. Bank statement rows and payment instructions stay in Purchasing Manager.

## Accounts payable and payment planning

In your own workspace the books are kept in Ledger, so this section applies to the demo. The app refuses new entries of these kinds, and anything recorded here earlier stays readable.

1. In the demo, open a committed purchase order and choose **Invoice**. Finance or Admin checks the supplier document against the prefilled PO quantities and prices. Enter the supplier invoice date, invoice number, amount after confirmed credits and payment due date. One invoice covers the whole PO. Use the original quantities before credits. If applicable, enter the early payment percentage and last eligible date.
2. The app checks each billed quantity against both the order and received quantity, compares unit prices, and checks the net total. Partial receipts, quality holds and unresolved credits block payment. An invoice with a discrepancy can be saved for review. Older unpaid invoices without line details require verification and resaving. Paid invoices remain in history.
3. Use **Plan payments** to preview matched invoices with no payment date. **Save schedule** uses the last discount day when still eligible, otherwise the due date or today for overdue bills. Open an individual matched invoice to choose another date or remove a schedule. Editing an unpaid invoice clears the schedule. These actions create internal plans only.
4. After paying externally, use **Mark paid**. Record the actual date, payment reference and amount. The app accepts the full net amount or the exact discounted amount through the discount date. Budget usage changes from the committed amount to the actual payment. The app does not connect to a bank or send funds.
5. **Cash forecast** projects monthly purchasing outflows for the base and selected production scenarios. It lists scheduled payments, matched invoices due, estimated uninvoiced orders, unissued reservations and remaining production needs. Held invoices and completed payments are separate. The forecast uses the scheduled date for scheduled invoices and due date for unscheduled invoices. Past-due amounts roll forward to today. A scheduled discount expires if the deadline passes unpaid.

For uninvoiced orders, the estimate uses the expected delivery date plus supplier terms in the form **Net 30** or another whole number of days. Other terms default to 30 days. Reservations and additional production needs use 30 days after the need date. Missing SKU prices contribute zero. Older payments without a payment date appear in the detail export only. This view covers procurement outflows and does not include cash receipts or bank balances. Production Demand Desk shows monthly totals under **Live inventory → Purchasing cash outflows**.

## Department budgets and production forecasts

1. In **Budgets → Cost centers**, Finance or Admin creates a code, department and name for each center. Codes are unique. The optional purchaser list accepts comma-separated account logins. Blank allows all Buyers and Requesters. Admins and automatic requests can charge a center without being listed. A buyer converting an approved request retains its funding. Spending limits still apply.
2. Under **New budget**, choose a department, inclusive start and end dates, a shared ceiling and limits for each center. The center limits can sum to more than the shared ceiling. Both checks apply. A zero limit stops new positive charges. Use separate periods for different fiscal years. A new center needs an allocation in each applicable period.
3. A different Approver or Admin reviews the proposal in **Approvals**. Rejections require a note. To change an approved period, open it and choose **Revise budget**. The prior version stays in force until approval. Revisions cannot reduce a limit below existing usage. Overlapping periods for the same department are blocked.
4. Assign SKUs under **Budgets → Cost centers → Replenishment funding**. Assign existing records under **Unfunded documents**. Requisitions and orders each use one center. The needed-by or delivery date selects the period. The project field remains free text.
5. Assigned purchases require an approved budget. To require a center for every new request or order, an Admin selects **Budget controls → Required**. This also checks unassigned approvals and issues. The default is Optional so earlier workspaces continue to operate. Automatic requests without sufficient funding show a hold on the item. Review unassigned legacy purchases before relying on department totals.

**Balances.** Submitted requests and unissued PO drafts reserve funds. A linked PO, including an RFQ award, replaces its request. An issued order becomes a commitment until its matched invoice is marked paid. Confirmed supplier credits reduce the order amount. An invoice on hold leaves the commitment in place. Rejection and cancellation release funds. Cancelling an RFQ award restores its original request only if sufficient funding remains. Available funds equal the limit less reservations, outstanding commitments and paid purchases. The funding ledger links back to each record.

**Financial forecast.** The monthly export uses requested delivery dates, including for payments. It is a purchasing forecast, not a bank cash-flow statement. Each projection adds remaining production needs to existing purchases. Base and scenario are alternatives. Demand Desk already includes scheduled issued orders. Eligible unissued SKU quantities offset planned needs once, from their delivery week forward. Remaining units use the item's estimated unit price and default funding center. Missing prices contribute zero and are flagged. Unfunded needs appear in the forecast but do not consume an approved budget. Forecasts alone do not reserve funds.

Open **Production Demand Desk → Live inventory → Procurement budget** to compare department and center balances with production needs. Adjusting the Demand Desk scenario updates the projection in both applications. Only the base plan drives automatic purchasing.

## Strategic sourcing and competitive RFQs

1. Open **Sourcing & RFQs** and select an approved requisition. The quick quote path is still available. For a competitive event, choose **Start RFQ**, enter the scope, selection criteria and closing date, and invite at least two distinct suppliers. Use the exact supplier names from Scorecards.
2. **Download RFQ** generates a document to distribute externally. Buyers record each supplier's quote reference, validity, lead days, freight, terms and line prices. Supplier communication and receipt of bids happen outside the app. This is an internal bid register. Treat the bid register as shared with internal staff.
3. Bids are accepted through the closing date in the server's local time. A revised bid replaces that supplier's previous offer and keeps its history. Prices use the workspace currency. Compare total cost including freight, line prices, earliest delivery, past on-time rates and risk. Export the comparison to CSV. The order of offers reflects total price. The buyer chooses the winner.
4. Close bidding after all invited suppliers respond or on or after the closing date. Choose **Select** on a valid offer, record the selection rationale and delivery date, and optionally attach a supplier agreement. A single response can be awarded after closing. Cancel the RFQ with a reason to restart if no offer is suitable.
5. An award creates one draft PO for all lines. Quoted freight becomes a separate service line. Receive that line when applicable and avoid duplicating it in landed charges. Awarded prices and quantities are locked. Submit the PO for independent approval. Issue it before the bid expires. To change the award before receipt, cancel the uninvoiced PO and return to the closed RFQ.

The sourcing summary compares the original requisition estimates with current award totals, including unissued drafts. This difference is a planning measure. The separate PPV report measures received purchases. Demand Desk displays RFQ progress by material, the awarded supplier, the linked PO, and supplier contract balances. Only issued orders enter scheduled supply.

## Contract lifecycle

1. A Buyer or Admin creates a draft in **Contracts** with supplier, effective dates, spending ceiling and document reference. Submit it to **Approvals**. An Approver or Admin who did not prepare or submit that draft can approve it or send it back with a reason.
2. After approval, record the signed document reference. The actual signature is collected externally. A signed contract becomes available on its start date. Existing contracts from earlier versions are treated as signed. Agreements within 30 days of expiry appear in notifications.
3. Select a contract on an RFQ award or ordinary PO. Supplier and dates must match. Pending and approved POs reserve capacity. Issued, in-transit, partial and received orders consume their full PO value. Returning to draft, rejection or cancellation releases the reservation. The ceiling applies only to linked orders. Review the linked orders and history from the contract detail.
4. **Renew** creates a separate draft with its own approval, signature and spending ceiling, starting after the old term. **Terminate** records the reason and blocks new commitments under the agreement. Existing issued orders remain in the receiving workflow.

## Incoming quality and vendor returns

1. Under **Inventory → Edit rules**, set **Incoming inspection** to Required for items that must be checked. Existing SKUs default to Optional. A Receiver can select Inspect when receiving any inventory line. Services without a SKU go through normal receiving.
2. The app records physical receipt and value immediately. Inspected deliveries enter a protected QC bin at the destination warehouse. The app creates one inspection per receipt line or serial. Counts can verify those balances, but transfers, direct movements and count adjustments cannot change them. Demand Desk excludes quarantined units from available stock. New automatic requests for the SKU pause until pending inspections are decided.
3. Under **Quality**, open the inspection and enter the accepted quantity and findings. This decision is final. Accepted units move to the selected destination. Normal hold, expiration and warehouse rules still apply. The balance is rejected and stays quarantined. Each rejection creates a return-to-vendor record and a supplier corrective action due in 14 calendar days.
4. A Buyer records the vendor's return authorization. A Receiver enters the shipment reference after dispatch. Dispatch removes the rejected quantity from inventory using normal costing rules. Finance confirms a credit memo for the rejected quantity at the PO unit price, excluding landed charges. Payment requires full physical receipt, no unresolved inspections or returns and a matching invoice net of confirmed credits. Correct an existing unpaid invoice if necessary. Replacements require a separate order.
5. A Buyer or Quality team member records the supplier's root cause and corrective action. Quality records effectiveness evidence to close it. An open corrective action triggers Watch unless a High assessment applies. Verification and vendor credit are tracked separately.

Use the Quality filters for upcoming work and export the filtered list. Demand Desk shows outstanding inspections, returns awaiting dispatch and open corrective actions. The app records references only. Supplier correspondence, shipping and actual credit settlement take place outside it.

## Supplier performance and risk

Open **Scorecards** for all-time metrics by exact supplier name. Search by supplier, material ID or PO number. Select a supplier to inspect delivery history, purchase price variance (PPV) and previous risk reviews. Select an order in either table to review its source document. The list, delivery history and PPV lines have separate CSV exports.

- **On-time rate** divides orders fully received by the due date by all orders completed with known dates plus outstanding overdue orders. An order counts once, even with partial deliveries. A receipt on the due date qualifies. Open orders due today or later, cancellations and completed orders with unknown receipt dates stay outside the denominator. A dash means no eligible observations.
- **Purchase price variance** uses cumulative received quantity times the difference between PO unit price and the positive SKU estimate captured at issue. If no positive estimate exists, a single matching approved requisition line with a positive price supplies the benchmark. Match by SKU and unit, or item description and unit for non-stock purchases. Later price edits leave the benchmark unchanged. Costs above benchmark are positive. The calculation excludes landed charges and rounds each line to cents. Older orders without benchmarks display a dash and are excluded from net variance.
- **Risk reviews** are available to Buyers and Admins. Choose Watch or High, record the next action and set a follow-up date. The notification panel links to due reviews. Mark Reviewed to clear a manual flag and preserve the review history. Overdue orders automatically trigger Watch unless the supplier is already High. Unreviewed means no manual assessment has been recorded.
- **Demand Desk** displays delivery, open PO and risk information under Live inventory. The action queue flags Watch and High suppliers. Risk ratings are advisory. Qualification holds separately restrict new commitments. Review notes stay in Purchasing Manager.

## Inventory and automatic replenishment

Open **Inventory** to add a SKU or load a production plan to create one item per material ID. Each SKU tracks whole units by warehouse and bin. Demand Desk items use the unit `ea`. Other inventory items may use custom units. **Remove item** deletes a SKU added by mistake, as long as it is not in the current plan and has no movements, counts, requests or orders beyond its opening stock.

1. A Buyer, Planner or Admin selects an item and chooses **Edit rules**. Set the supplier, unit cost, safety stock, reorder point, target, lot multiple and lead time in weeks. Keep the point at or above safety stock and the target above the point. Automatic mode requires a positive cost. New items start in manual mode.
2. A Receiver or Admin uses **Record movement** to issue stock, add stock from outside purchasing, or submit a single count for review. The exportable ledger records each posted movement, operator, timestamp and resulting balance. Use **Receiving** for PO deliveries to update both stock and incoming supply.
3. Select an inventory SKU on each tracked request or order line. Leave untracked lines unassigned. Eligible Demand Desk links from the previous version carry forward automatically.
4. **Automatic** mode evaluates rules when you save them, post movements, import a plan or change purchasing records. It creates a requisition in Approvals. Buyers still convert approved requests into orders, submit them for independent approval and mark them issued. No supplier messages or payments are sent.

Inventory position includes available stock, incoming quantities for eligible bins and external scheduled receipts from the base plan. At or below the reorder point, replenishment restores the target. For production items the app also calculates the base forecast's net requirement across the loaded weeks. It uses the larger requirement, rounds up to the lot multiple and schedules for the first forecast shortage or today plus lead time. Post actual consumption as stock issues and keep the plan current.

Outstanding requests, drafts and open orders for the SKU block duplicate automatic requests. Review increased demand manually while a document is pending. Rejection or cancellation pauses automation for affected SKUs until re-enabled. Suggestions above the order maximum are held for review. Simulated forecast increases and delays never drive automatic requests.

## Inventory valuation

**Valuation** compares perpetual weighted average and FIFO for all physical units, including unavailable, expired and held units. Both methods pool each SKU across warehouses. Open a SKU to inspect its remaining FIFO layers and signed cost ledger. Export the ledger for one item or all items. The ledger groups movements by SKU, newest first. Each balance is the value immediately after the movement. Demand Desk shows the same totals for planned materials under **Live inventory → Inventory valuation**.

1. Verify the workspace currency before posting stock. Values use two decimal places in one currency. The app blocks changes that would relabel existing costs.
2. Review starting values before receiving or issuing goods. On upgrade, the current estimated SKU price times physical quantity establishes an opening estimate. Historical costs are not reconstructed. New Demand Desk materials start at zero cost. Finance or Admin can use **Valuation → SKU → Confirm opening cost** once before later value-changing activity. Enter the documented unit cost and a reference. Editing the planning price does not revalue existing stock.
3. In **Receiving**, enter total landed charges allocated to each inventory line for just this delivery. For example, receiving 3 units at 10 each with 6 allocated freight adds 36 to both books. Enter only incremental costs outside the PO price. Allocate shared freight or duty across lines before entry. Charges do not modify the PO, invoice match or payable. Retain supporting documents separately.
4. Manual additions and approved count gains use the estimated price. Issues, disposals and approved losses consume the oldest financial layers for FIFO and a proportional share of pooled value for weighted average. The last unit clears residual cents. Bin transfers and assigning trace identities leave both values unchanged. FIFO financial layers are independent of physical FEFO or FIFO picks.
5. Check **Zero cost** and **Includes estimates** before relying on totals. These flags remain while a pooled average could include those inputs. Count reports retain their original estimated variance. Use the count reference in the cost ledger for the two posted valuations.

Receipt charges create purchasing journals. The valuation reports themselves do not allocate manufacturing overhead or calculate impairment or write-downs.

## Warehouses and bins

Existing balances, historical stock moves and tracked document lines without a location are assigned to `MAIN/GENERAL` on upgrade. Opening stock from new Demand Desk materials also starts there. Run `npm run backup` before upgrading a live installation. Use transfers to distribute existing balances without adding stock twice.

1. An Admin or Planner opens **Warehouses → Add warehouse**. Each warehouse starts with an available GENERAL bin. Choose **Add bin** to add storage locations, including hold bins for inspection. Codes are unique within the warehouse. Filter by warehouse or status, search by SKU and export the filtered list.
2. Open **Inventory → item → Edit rules** to set the default receiving bin and planning warehouse. The default pools available bins across all warehouses. Choose one warehouse to restrict a material's supply to that site. Its default bin must be available there. A SKU has one planning rule and one production demand stream.
3. Requests and orders carry a planned receiving bin per tracked line. The receiver can choose another actual bin for each delivery. For split deliveries, record partial receipts into their respective bins. The unreceived quantity remains scheduled at the planned bin.
4. A Receiver or Admin uses **Inventory → item → Transfer** to move units between bins or warehouses. Posting is immediate. Both movements share a transfer reference and commit together. There is no in-transit stage. An approved count of zero clears the selected balance.

Demand Desk shows physical totals, available supply, held units and bin-level incoming quantities. Hold bins retain physical stock and its value while excluding it from planning. Transfer stock into an available bin to release it. Stock cannot be issued from a hold bin. Orders going to an excluded location are omitted from production supply. External receipts in the base plan have no bin and are treated as available to the selected planning warehouse.

If another warehouse has enough available units to cover the full recommendation, **Transfer available** pauses automatic purchasing for that shortage. A receiver decides whether to move those units. Smaller balances elsewhere remain visible for manual review. Outstanding purchasing documents still block duplicate automatic requests across all sites.

## Cycle counts and physical audits

1. A Receiver or Admin opens **Counts → New count**. Select a SKU, warehouse or bin for a cycle count. A repeat interval adds a due reminder on Counts after a match or approval. Choose **Count again** to take a new snapshot. A physical audit covers every SKU and bin in one warehouse or all warehouses, including hold bins and zero balances.
2. Open the count number. The creator can **Save progress** and resume. Enter each physical quantity, including zeros. Count each trace record separately. Enter 0 or 1 for each serial. Enter unexpected tracked units in the unidentified row only. After approval, identify them through **Record movement → Identify** before production can use them.
3. Submit the count. Differences need a reason. Exact matches close immediately and need no note. Open a submitted count for shortages, overages, net value and a line-by-line **Export variances** CSV. Values use the unit costs and currency captured at the start. A zero unit cost produces zero value even when quantities differ.
4. A different Approver or Admin opens **Approvals**, checks the variance and records a decision with a note. One independent review covers the entire count. Purchase document thresholds apply separately. Rejected counts retain their history. Use **Count again** to recount.
5. Coordinate a pause in movements within the scope. The app does not lock inventory. Movements during counting or review invalidate the snapshot even if reversed. Cancel a stale draft or reject a stale submission, then recount. Other locations can continue operating during a bin count.

Demand Desk lists open counts for affected plan materials. Approval posts all differences together with the count reference, recalculates eligible supply and runs replenishment. Pending and rejected differences never enter the forecast. Regular receipts, additions, issues, disposals and transfers still post immediately.

## Lots, serials and product traceability

1. In **Inventory → item → Edit rules**, choose Quantity, Lot, Serial or Lot + serial. Assign an optional item barcode and choose FIFO or FEFO. Existing SKUs start in quantity-only mode. Tracking mode locks after the first trace record. Rotation can still change.
2. Use **Record movement → Identify** for existing stock, one bin and lot at a time. This preserves the physical count. Until identified, those units are unavailable to production and automatic purchasing for the SKU is paused. Record the true lot, serials, optional barcode and use-through date. The identification date determines FIFO order for pre-existing stock.
3. Record supplier deliveries in **Receiving**. Split separate lots into partial receipts. For serial tracking, enter one unique serial per unit, separated by commas, up to 1,000 per line per receipt. Serials are unique per SKU, including depleted stock. A lot must keep the same expiration date for that SKU. Trace records retain the PO, supplier, goods receipt and bin history.
4. **Issue** picks eligible records within the chosen bin. FIFO uses the oldest receipt. FEFO uses the earliest use-through date, then receipt order, with undated stock last. Automatic picks can span records. A manually selected issue must follow the same rotation. Select a specific record for a count or disposal. Use Transfer for a bin change, including quarantined material.
5. Enter a unique work order or build ID when issuing tracked components. Record finished goods with **Add** under the same work order. The **Traceability** page connects inputs to outputs across build stages and provides history and trace exports. Build IDs and lot numbers match regardless of upper or lower case. Reusing a build ID joins all inputs and outputs on that ID. These links rely on the recorded production events. Component holds do not automatically quarantine related finished products.

**Holds and shelf life.** A Receiver, Planner or Admin can hold or release a lot from its trace record. This covers the same SKU and lot across bins, including later receipts. Without a lot, a hold applies to one serial. Hold bins, expired stock, held records and unidentified balances are excluded from production. Record disposal separately to remove physical stock.

Use-through dates include the stated day in the server's local time. The server checks for a date change at startup, on requests and once per minute. The app highlights stock expiring in the next 30 days. Demand Desk consumes eligible opening stock in rotation order at each weekly bucket's start. Only remaining units that have expired before the next bucket are removed from the forecast. Future deliveries are assumed usable until actual receipt dates and lot details are recorded.

**Barcode scanning.** Choose Scan barcode on Inventory, Receiving or Traceability. Scan into the focused box with a keyboard scanner and press Enter, choose an image file, or grant camera access on localhost or HTTPS. Labels are decoded in the browser using bundled ZXing. Matching uses complete SKU, item barcode, trace ID, lot, serial or receipt barcode values. Ambiguous matches present a selection. The Scan buttons in forms fill the chosen field. Scanning does not post a transaction or parse a composite label into multiple fields.

## Live Production Demand Desk

Open Demand Desk from the sidebar. The bundled version works on the shared server. The optional [legacy connector](connect-desk.mjs) supports a compatible separate checkout on port 3000. The standalone suite app on port 4387 uses [shared files](docs/guide/Suite.md). Run `node server.mjs` in that checkout after restarting the PC if using the separate version. Sign in at 127.0.0.1 on port 4320 first and open or reload port 3000 using that same hostname and browser profile. The separate app retains its original offline mode without a session. Standalone edits made before connecting do not merge automatically.

To connect another copy of the original project, stop its server and run `node connect-desk.mjs "path-to-production-demand-desk"` from this folder. This installs two client scripts and updates the checkout’s HTML and static server. Restart both applications. The standard separate connector uses local ports 3000 and 4320. Remote teams should use the bundled /desk/ route on the team host.

- An Admin or Planner loads a base plan or demo. The first import initializes stock and rules for new SKUs. Later imports reuse live balances and rules by material ID, even across plan changes. Reserve each SKU for the same material. Exclude purchasing-managed receipts from the base plan.
- **Demand Desk → Remove plan** in Purchasing Manager takes the plan and its demand out of the workspace. Inventory items, requests and orders stay. Use it with **Remove item** to clear the demo.
- The clients check for updates about every 1.3 seconds while active. Decisions are shared in both directions by material ID, supplier and need week. A CSV import is available for offline records. Live demand takes precedence.
- Issued SKU lines add remaining supply to their expected week. Cancellation removes it. Partial and full deliveries move received units into stock. Live inventory shows outstanding document references and suggested quantities alongside the production outlook.
- Review excluded orders outside the plan horizon or beyond planning limits. Review revised demand against any existing requests. Use an original base plan for imports to avoid double counting.

## Access from other devices

The default listener is restricted to this PC. Complete local administrator setup first. Use one server and one database. Do not place the live SQLite file on a shared network drive.

For HTTPS on a private network, stop the previous server and configure these environment variables with your actual server address and certificate files. The example uses PowerShell.

```powershell
$env:PUBLIC_ORIGIN = "https://purchasing.example.com:8443"
$env:TEAM_IP = "192.168.1.10"
$env:TLS_CERT = "C:\certs\fullchain.pem"
$env:TLS_KEY = "C:\certs\private-key.pem"
node server.mjs
```

Use a certificate trusted by team devices for the configured hostname and restrict network access to authorized devices. For an existing HTTPS reverse proxy on this PC, set just PUBLIC_ORIGIN to the exact HTTPS origin without a trailing slash and proxy to 127.0.0.1:4320. Keep the browser Origin header intact. No external address or firewall rule is provisioned by the installer.

## Backups and testing

The default database is purchasing.sqlite beside server.mjs. PURCHASING_DB can specify an alternate path. While the server runs, it keeps a checked copy for each day in a `backups` folder beside the database. Today's copy is refreshed about once an hour after changes, and the newest 14 days are kept. An Admin can see the latest copy, or any failure, in **Settings**. Set PURCHASING_BACKUPS to another folder, such as a synced or external drive, so that a disk failure does not take the copies too. Copies there also carry a short code for the computer and database they came from, so several installations can share the folder. Run `node backup.mjs` for an extra snapshot at any time, such as before an upgrade. Those are never removed automatically. Neither kind contains active sessions. Protect backups as they contain account password hashes and business records. To restore, stop the server, preserve the current database and its sidecar files, and start with PURCHASING_DB set to a working copy of the snapshot. Settings → Export records exports purchasing data only.

### Shared data folder

To keep Purchasing Manager's data beside Ledger's and the Production Demand Desk's, set PURCHASING_DATA_ROOT to one folder that all the apps use. The database then lives at `purchasing/purchasing.sqlite` inside it and the daily copies in `snapshots/purchasing`. PURCHASING_DB and PURCHASING_BACKUPS still win when set, and without PURCHASING_DATA_ROOT nothing changes.

The folder must be on the computer's own disk. The server refuses to start if it is inside a Dropbox, OneDrive or Google Drive folder, because syncing a live database can damage it. It also refuses to start empty when a database is still beside server.mjs: stop the server, run `npm run backup`, move purchasing.sqlite into the `purchasing` folder, then start again. An optional `site.json` in the folder names the site, currency and time zone, and the server refuses a `site.json` that breaks the shared rules. See [docs/alignment/data-root.md](docs/alignment/data-root.md).

### Shared files

With PURCHASING_DATA_ROOT set and a `site.json` in that folder, each saved change also publishes the changed records to `outbox/purchasing` for the other apps to read, in the format of [docs/alignment/outbox.md](docs/alignment/outbox.md): suppliers, items, stock by bin, requests, orders and receipts. Files are only added, never changed, and `manifest.json` lists them with their checksums. The first start publishes everything already recorded. The app never reads this folder back as data, and demo workspaces publish nothing. An Admin can see the latest files, or why something was not shared, in **Settings**. A problem there never blocks a save, and the app retries every minute. Restart after editing `site.json`.

A few records need care when read elsewhere:

- Suppliers are matched by number, such as VEN-0001, never by name. Each supplier gets a number automatically.
- An order that is approved but not issued is shared as `pending_approval`, because the shared list has no separate word for it. Its `approvers` are filled in.
- Shared quantities are whole numbers and amounts are whole cents. An order or receipt with a quantity such as 2.5 is left out, or stays as last shared, and Settings lists it. Use a smaller unit to share it.
- Receipts from before undo was available have no line details and are left out. Receipts recorded before this version have no `received_by`.
- `mr` names the material requirement a line was [requested for](#requests-from-the-production-demand-desk), and is empty on other lines.
- Receipt lines give the bin as warehouse and bin together, such as `MAIN/GENERAL`.
- Delivery dates follow the computer's clock, so set it to the site's time zone.

The database keeps a copy of every published file, so a missing file is written again. If you restore an older database, restore `outbox/purchasing` from the same time. Otherwise the app finds files it does not know, stops sharing and says so in Settings, and overwrites nothing. After reconciling newer records and coordinating a complete reimport with every consuming app, stop the server and rename `outbox/purchasing`, then start it. The app writes a fresh set, and the other modules must import it from the beginning.

### Requests from the Production Demand Desk

When the Production Demand Desk publishes to the same shared data folder, **Requisitions** lists what production needs to buy, with the sales order or forecast it is for, the date it is needed, the date to order by and how much is still to be requested. The app reads `outbox/desk` every 15 seconds and never writes to it.

1. Give each purchased item the same item ID in both apps. An item that is not in Inventory is listed, but cannot be requested until it is added.
2. In the desk, choose **Purchasing → Use Purchasing Manager**, so it subtracts the stock and issued orders kept here. Without it, the list warns that the figures leave out this app's stock.
3. Open a row and choose **Create requisition** to check it first, or **Request all**, which makes one request for each supplier and date. Quantities are rounded up to the item's order multiple. The usual approvals still apply.

The same need is not requested twice. Requests and orders awaiting approval or issue are subtracted from what is still to request, including automatic replenishment for the same item. An issued order counts here until the desk has planned with it. Rejecting or withdrawing a request puts the need back on the list.

If a file is missing or was altered, the list keeps the last figures it could trust and says why. Demo workspaces do not show it.

### Bills from Ledger

Vendor bills and payments are recorded only in Ledger, so nothing is entered twice. **Invoices** lists the bills Ledger has for this app's orders with the amount, due date and status, and each order shows its own bills. The app reads `outbox/ledger` every 15 seconds and never writes to it.

1. Point `PURCHASING_DATA_ROOT` and `LEDGER_DATA_ROOT` at the same folder containing `site.json`.
2. In Ledger, choose **Settings → Purchasing Manager → Read orders**.
3. In Ledger, enter each bill from its order under **Bills → Orders**. Correct, pay or void it there too.

**Awaiting delivery** means Ledger is holding payment until the goods are received here. **On hold** means Ledger could not check the order. An order with a bill in Ledger can't be cancelled until the bill is voided there. Undoing a delivery that Ledger has already paid for shows the paid bills and asks you to confirm. It does not change the bill or the payment.

Invoices recorded here earlier stay below that list. Finish those here and don't enter them in Ledger as well. Orders without a bill in Ledger work as before.

If a file is missing or was altered, the list keeps the last bills it could trust and says why. Demo workspaces do not show bills from Ledger.

### Arrivals from Shipping & Receiving

When Shipping & Receiving publishes to the same shared data folder, **Receiving** lists what reached the dock and has no receipt yet. The app reads `outbox/shipping` every 15 seconds and never writes to it.

1. Open the arrival. **Review receipts** means an existing receipt may already cover this delivery. Check the paperwork and any match in Shipping & Receiving. A match made there may be visible only there.
2. If the goods are already in the records, a Receiver or Admin can select the matching receipt and choose **Link receipt**, even on a fully received order. Purchasing shares the arrival number on a new revision of that receipt. Its original date, receiver and stock movements stay the same.
3. For new goods, choose **Receive a separate delivery** if a possible match was shown. Check the quantities, lots, serials and bins. The suggested quantity excludes damaged units. Confirm that this is a different delivery and choose **Record receipt** to add stock.

Purchasing suggests active, unlinked receipts on the same order dated on or after the arrival. The item and quantity kept must agree on each order line. For example, three wheels with one damaged can match a receipt for two. Lot numbers must agree and any serials kept must be among those that arrived. If the trace records cannot distinguish two lines for the same tracked SKU, check the order manually. Never receive goods again just to clear a row.

To correct a link added later, open the order, choose **Unlink** beside the receipt and enter a reason. This leaves the receipt and stock intact. Activity records the link and its removal. **Undo** reverses a delivery and removes stock. If the shared files fail validation, the last list remains visible and posting or linking from it pauses until the files are usable again.

An arrival can be posted once. Its number is shared on the receipt, so Shipping & Receiving marks it posted. Undoing the receipt puts the arrival back on the list. To correct an arrival, cancel it there and record it again. Deliveries can still be received without one.

If a file is missing or was altered, the list keeps the last arrivals it could trust and says why. Demo workspaces do not show it.

### Returns to vendors

Shipping & Receiving records goods that go back to a vendor. **Receiving → Vendor returns** lists each one that left. For an order in Purchasing, match the arrival to its receipt before deducting stock. If the goods were already recorded, use **Link receipt** to avoid receiving them twice. You can still enter zero for goods never stocked.

1. Open a row. Check the receipt, quantities and bins. Enter only the quantity that went into stock. If three wheels went back and two were damaged and never stocked, enter **1**. Enter **0** if none were stocked.
2. Press **Take out of stock**. For a linked arrival, Purchasing checks the order line, quantity remaining on the receipt, and any lot or serial numbers. If a shipment mixes stocked and unstocked serial numbers, correct only the stocked serials under **Inventory** and enter **0** for that line.

Each shipment is settled once. If Shipping cancels it, open the row again and choose **Put back in stock** to restore the same units, or **Already corrected** if you restored them by hand. An active stock deduction prevents undoing or unlinking that receipt. If Purchasing cannot verify the shipment files, the last list stays visible for review and stock changes for returns pause until the files are fixed.

The order keeps its received quantity, so order any replacement again. Record the vendor's credit on its bill in Ledger.

Run `node verify.mjs` for role, workflow, database restart and backup tests. With Chrome installed, `npm ci` and `npm test` also run two-session browser tests on port 4397 using an isolated in-memory database. The optional TEST_DESK environment variable selects a connected checkout for the browser test and requires ports 3000 and 4320 to be free. Lucide and Inter license files are included in assets.

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. The local server requests one backup even when team HTTPS access is enabled.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Direct npm installs also run setup. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
