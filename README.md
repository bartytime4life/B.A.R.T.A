# Production Demand Desk

## Run the integrated desk

### Install or update on Windows

Double-click `setup.cmd` in this folder. Use it for the first install, for every update and after moving the desk. You do not need to sign out of Windows.

1. If the folder is a Git checkout on `main`, setup downloads the latest version. Otherwise it installs the version already in the folder. To update a folder without Git, copy the new files over the old ones and run setup. Keep `desk.sqlite`, `backups` and `feeds`.
2. Setup finds Node.js 24 or newer or installs a private copy for the monitor. For optional Google Drive and OneDrive checks, setup reuses DESK_RCLONE or the local rclone install. If absent, it downloads and verifies rclone 1.76.1 for this Windows account. Drive sign-in stays manual. If offline, retry Install.cmd later to enable drive checks.
3. It stops the running desk, installs the background monitor, starts the server and opens Operations. Save open edits first. On a first install, choose **Create desk** there.

If your working desk still runs from a separate development checkout, back it up first. From a clean, auto-updated copy with no local desk.sqlite, run **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\install-monitor.ps1 -LinkExisting**. The next Windows sign-in starts the monitor and server from the updated copy. The original database, feeds, backups, and development checkout stay in place. Explicit Windows path settings take precedence. Keep both folders available. The monitor refuses to start a new empty database when the linked file is unavailable.

The first start creates `desk.sqlite` and later starts back it up. If your desk data is in the previously installed folder and the new folder has none, setup stops without changing anything. To skip the Git update, run `setup.cmd -NoUpdate`.

Setup and **Restart desk** start the server again without anything you set only in a terminal. Save settings such as `DESK_POS_TOKEN` and `DESK_BACKUP_DIR` as Windows user variables instead: search Start for **Edit environment variables for your account**, add them under **User variables**, then choose **Restart desk**.

Setup allows its own scripts to run without changing the Windows script policy. A policy set by an organization can still block them.

### Windows background monitoring

Setup adds **Production Demand Desk** to the Start menu. It also installs a shortcut named **Production Demand Desk Monitor** in your Windows Startup folder and starts it immediately. When installed, open [Operations](http://127.0.0.1:4387/operations.html#permissions) directly. The background process starts the regular desk server on port 4387 if needed, including its configured feeds. It checks for new alerts every 15 seconds. OneDrive checks normally run every five minutes for saved suppliers across all profiles. No browser is required.

Windows desktop alerts use **Production Demand Desk** in Settings > System > Notifications. Banners depend on your notification and Do Not Disturb settings. The alerts omit supplier names. Check Operations for details. The monitor retries failed notification submissions and warns when the desk is unavailable for about a minute or a connected cloud probe is more than three check intervals old. No invitations are sent.

Keep the project available locally in OneDrive. The monitor runs in your signed-in session, including when locked. It pauses during sleep and stops at sign-out. To disable future launches, open **Win+R**, enter `shell:startup`, and remove **Production Demand Desk Monitor**. Choose **Quit** in the tray menu to end the running monitor and server. For troubleshooting, choose **Open server log** in the tray menu. It is `%LOCALAPPDATA%\ProductionDemandDesk\server.log` and records server starts, failed backups and the reason for a crash. The previous log is kept as `server.log.old`. Also see `%LOCALAPPDATA%\ProductionDemandDesk\monitor-status.json` for the latest heartbeat. After updating or moving the desk, run `setup.cmd` again.

### Windows tray controls

Right-click **Demand Desk** and choose **Check interval** to check OneDrive and registered suppliers every 1, 2, 5, 10 or 15 minutes. Five minutes is the default. The setting applies across all profiles and survives restarts. Shorter intervals increase cloud requests. Checks run sequentially, so a slow cycle can delay the next one. Desktop notifications still poll for recorded incidents every 15 seconds.

If an incident opens and clears between successful desktop checks, Windows sends a recovery notice for the recorded incident. The monitor skips acknowledged incidents and initializes from the latest change on first use. It cannot detect outages that begin and end between cloud probes. The monitor saves its progress locally and retries after notification submission failures.

Look for the **Demand Desk** cloud near the clock or under the hidden icons arrow. Teal with a check means connected with no open alerts, or the desk is running and no cloud drive was ever connected. Amber also shows a failed backup. Amber means paused or alerts need review. Red means the connection or monitor needs attention. The icon refreshes every 15 seconds.

- **Open desk** opens Operations in your browser and starts the server if it is not running. **Production Demand Desk** in the Start menu does the same and also starts the monitor.
- **Back up now** saves a copy if anything changed since the last one.
- **Restart desk** restarts only the server. **Quit** stops the server, feeds, backups and monitoring until you open the desk from the Start menu or sign in again. Both ask first. Save open edits before confirming.
- **Left-click** to review alerts across all profiles. Filter by business profile to see its supplier issues alongside any global OneDrive warnings. Select a row to read the details or acknowledge it. Acknowledgment leaves the issue open until cloud verification succeeds. Closing the window leaves monitoring running. Reopening it restores all open alerts.
- **History** shows alerts, acknowledgments and recoveries. Select **Include routine checks** to see every recorded check. **Older** and **Newer** move through 50 entries at a time. Select **All profiles** for connection history. The overall open count always includes every profile.
- **Limit history to local dates** includes both dates in your Windows time zone. The suggested range covers today and the previous six days. Clear the checkbox for all dates. Date filters apply only to history and its export.
- **Supplier name contains** searches for part of a name across the selected profiles. Matching ignores capitalization and treats punctuation literally. Active connection warnings stay visible. History and CSV exports include matching suppliers only. Use **Clear search** to include other suppliers and profile tests again.
- **Export history CSV** saves every matching page, newest first, using the profile, dates and routine check filters selected when you start the export. Timestamps are in UTC. Use a new filename. The default folder is local to your Windows account. The CSV can contain business and supplier names, so choose a private destination.
- **Right-click** to see the last verified cloud check and supplier count. **Check now** probes the saved connection and checks all registered suppliers. It never creates test folders or sends invitations.
- **Desktop alerts** shows the background process status. A heartbeat over one minute old or a failed notification turns the icon red even if OneDrive is connected. **Test desktop notification** sends one local Windows notification without changing alert history. If no banner appears, check Notification Center and Windows notification settings.
- **Pause monitoring for 30 minutes** suspends automatic privacy checks and reconnect attempts across all profiles. An in-progress check may finish. Existing alerts and delivery feeds stay active. **Resume monitoring** starts a new check. A server restart also ends the pause.

### Manual startup without the monitor

From this folder run `node server.cjs` with Node 24. Open [the local operations desk](http://127.0.0.1:4387/). Stop it with Ctrl+C. The server binds to loopback and needs no packages. Use the numeric address shown in the terminal. Set PORT before startup to change the port.

Choose **Create bicycle example** for a worked case or **Create desk** to start with your own product, using one of the ten business profiles. See [Set up your first product](#set-up-your-first-product). Each desk supports multiple products across 1–520 relative weeks. Inventory, supplier records, incoming orders, purchasing budget and work centers are shared inside a desk. Other desks stay independent. Existing single-product data opens automatically and saves in the new format on the next successful edit.

### Set up your first product

1. Under **Start a business desk**, enter the business, the product, its unit and where it is made. Choose enough planning weeks to cover your longest supplier lead time plus the build. Twelve is the default.
2. In **Settings → Bill of materials**, add each purchased part with the quantity one product uses, its cost and its lead time in weeks.
3. In **Item policies**, set the minutes and weeks it takes to build the product, and any safety stock. An item can be renamed or removed here until it has stock, orders or sales. After that it stays, so its history keeps its name.
4. In **Weekly capacity**, set the minutes your work center has each week. In **Financials**, set the hourly labor cost and the purchasing budget.
5. In **Product settings**, enter the units you expect to sell each week.
6. In **Inventory**, count what you have and post each amount in with the reason `Opening balance`.

Type money as you would write it, such as `49.99`. The smallest amount is 0.01, so for a part that costs less, use a pack as the unit. Desk configuration and the register connection still use whole hundredths, where 4999 means 49.99.

### Check parts before recording a build

In **Inventory → Record a build**, choose the item, location and completed quantity. The desk shows how many units the parts at that location can cover, each part's required quantity and the balance or shortage. Incoming orders and stock at other locations do not count. Use **Transfer stock** first if you moved parts between locations.

For example, if each lamp uses four screws and Main holds ten, entering three lamps shows a shortage of two screws. **Use 2** fills in the smaller batch without posting anything. Check the quantity against what you actually made, then choose **Record build**. The desk rechecks local stock before posting all the movements together.

- An engineer-to-order product needs approval in **Settings → Product settings**. A shared subassembly can still be built for another product that is clear to proceed.
- For parts managed by Purchasing Manager, check the reported free stock and record usage there. These parts stay outside the local limit. The preview does not reserve parts or check shift capacity.

### Plan a product family

1. In Settings, resize the horizon. Extra weeks start at zero. To shorten it, first clear any later forecasts. The desk prevents shortening past recorded sales or purchases. This resizes the current period without rolling the start date forward.
2. Select the product whose inputs you want to reuse. Under **Add product**, choose a unique name, unit, fulfillment mode, strategy and work center. The form copies material quantities as defaults. Adjust them before adding. A service can have zero material requirements.
3. Select the new product under **Product settings**, enter weekly forecasts, then save. Use **Bill of materials** to change consumption or introduce purchased items. Use one item name for the same physical component across products. Use separate names for different components. In advanced settings, each products entry must match a made item in items. Use separate subassembly records for intermediate goods.
4. In Overview, compare open orders and builds by product. Inspect shared work-center loads and overloads by start week. Open Weekly planner to simulate demand for individual products while keeping all other products in the calculation. The selected product controls demand and the master schedule. The material and capacity tables always cover the whole desk.

For example, 60 kits using two fasteners and 30 larger kits using three require 210 fasteners. With 40 available and 90 due in time, a purchase proposal covers 80. If assembly takes 10 and 20 minutes respectively, the orders need 1,200 minutes. With a weekly limit of 1,000 minutes and sufficient parts, the scheduler can move ten larger kits to the previous week. It then recalculates purchase dates and quantities against the new starts.

### Automatic rescheduling

Open **Settings → Automatic rescheduling**. Existing desks default to earliest due first, priority 50 and proposed purchases allowed. Save a scheduling rule for the desk, then use **Product settings** to set each product's priority from 1 (highest) to 100 (lowest). Save each product separately.

| Rule | Which work gets first access to on-time slots |
| --- | --- |
| Earliest due first | Earlier demand week, then higher product priority |
| Confirmed orders first | Confirmed demand before forecast or replenishment, then due week and product priority |
| Product priority first | Higher priority, then earlier due week |
| Review only | Show unconstrained requirements, including overloads and past releases |

**Allow proposed purchases** assumes suppliers can deliver if an order can be released in the current week or later with the full lead time. These proposals still need purchasing approval. **Stock and confirmed receipts only** uses opening stock and recorded inbound orders. It generates no new purchase proposals. Record missing supply through Purchasing or simulate the other rule in Weekly planner.

Each recalculation preserves original demand weeks. The scheduler splits quantities into whole units and tries the latest feasible completion on or before each due date. It charges processing and setup time in the start week, requires components by that week and reserves subassembly capacity recursively. It protects on-time slots before trying later weeks. A second pass can move flexible batches to make room for constrained work when no job loses scheduled or timely units. This heuristic does not guarantee a globally optimal sequence.

### Moving to the current week

The plan starts from the desk's current week, which is Week 1 on new and existing desks. When your planning calendar passes that week, **Overview** shows a **Plan from Week N** button. You can also set it under **Settings → Current week**, including moving it back. It never changes on its own.

1. Record finished output, material issues, receipts and fulfilled sales from past weeks. Unlock production orders that have finished. The desk will not move forward while a locked order's finish week is in the past.
2. Select **Plan from Week N**. New production and purchases can then start only in that week or later.

Unfilled orders keep their original due week and show as late. Unsold forecast from past weeks lapses in the calculation, but your saved forecast is kept. Open purchase orders that are overdue are expected in the current week and listed in Overview until you receive, update or cancel them. A locked order that has started but not finished keeps its planned output, and its parts are treated as already issued. Post those issues in Inventory. The whole current week counts as available, even midweek.

If the calendar has passed the end of the horizon, extend the horizon first. Week 1 and all past records stay in place.

### Shift calendars and fixed production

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

### Time zones, daylight saving and delivery times

In **Settings → Planning calendar**, save the Monday of Week 1 and an IANA desk zone such as America/Chicago. New desks start with the current local Monday and the browser’s zone. Existing desks retain relative weeks until you save a calendar. The start date stays fixed. Changing it reinterprets weekly demand, shift and lock dates. Exact deliveries keep their absolute timestamp. A calendar change that places an existing delivery outside the horizon or before its placement week is rejected.

Recurring shifts use local clock times. Available minutes, processing and overtime use elapsed time. A midnight-to-04:00 shift in Chicago spans 180 minutes on the spring transition and 300 minutes on the fall transition. A recurring time in a skipped hour advances by the clock gap. Repeated shift and lock times use the first occurrence. Run timestamps include the UTC offset. Time zone rules come from the browser and Node runtime.

In **Purchasing**, enter an optional **Arrival** date and time, then select the zone in which the supplier quoted it. An exact arrival overrides the due week. For a repeated hour choose first or second. A nonexistent arrival time is rejected. **Update delivery** revises the expected time for outstanding units. The purchase register shows the converted desk time. Untimed orders remain available at the start of their due week.

Automatic scheduling waits for the expected arrival before using those units. A partial receipt moves the received quantity into opening stock immediately. The outstanding quantity retains its expected time. A locked run that needs later material stays in place with a warning. Proposed purchases still use weekly lead times. Arrival updates never post receipts.

### Live carrier and supplier feeds

Open **Purchasing → Suppliers** to connect OneDrive and Google Drive separately. Use the account syncing each drive. Google Drive requests read-only metadata access through rclone. Select **Check all Google Drive profiles** to test ten temporary folders and shipment files. **Drive alerts** and the Windows tray show both providers. See the [connection guide](feeds/README.md#private-monitoring).

Under **Purchasing → Suppliers**, choose **OneDrive** or **Google Drive** in **Shipment folder** when adding a supplier. For an existing supplier, change its folder and select **Save supplier**. Existing suppliers default to OneDrive. Check the path under **Synced supplier file** and give the supplier the current location. Switching leaves files and permissions on the previous drive intact. Enter a shipment reference when creating a PO to connect it automatically. See [drive setup](feeds/README.md#google-drive-options), [supplier instructions](feeds/templates/Supplier-instructions.md) and the [example](feeds/templates/example.csv).

Open [the connector guide](feeds/README.md) for direct DHL tracking, private Google Sheets, synced supplier CSVs and optional custom feeds. In **Purchasing → Carrier tracking & supplier ETAs**, link an open PO to a carrier tracking number or supplier shipment reference. Both can be linked to the same PO. The desk needs a planning Monday, a time zone and a running local server. Use one PO per separately arriving shipment.

Automatic scheduling uses only stock and confirmed inbound quantities for an item with an open tracked PO. This prevents a speculative replacement purchase from hiding a delay. The rule applies to all products using that item, including demand beyond the shipment quantity. Record additional purchases explicitly. Review only remains unconstrained.

**Overview** shows inbound changes. **Purchasing** shows connections and history. Each accepted event recalculates the plan and refreshes open views. A simulation with unsaved edits shows a notice instead. Exact deliveries outside the horizon remain visible but unavailable until the horizon includes them. Locked production stays fixed with conflict warnings.

**Overview → Production schedule** lists changes and constraints. The weekly planner shows every batch. Order means confirmed demand, Plan includes forecast and finished stock replenishment, Parts represents assemble-to-order preparation, and Safety represents a component buffer. Negative finished balances show backlog. Late jobs keep their original due dates. Unscheduled units remain visible and generate no execution releases or associated planned costs. Check those exceptions before promising dates. Approval holds remain in effect.

Changes to demand, stock, orders or settings regenerate the plan. This does not change customer commitments, post inventory movements, book resources in the prototype database or send purchase orders.

### Desk controls

1. **Settings** sets weekly forecasts, strategy, engineering approval, lead times, safety quantities, minutes and capacity. Advanced JSON supports extra BOM levels, cost rates and changing the finished output. Reference components by name. The starter input is illustrative. Set stocked to false for services completed without inventory. Production and distribution templates start with stock tracking. Change the template values to match the business.
2. **Inventory** records opening balances, issues, completions and transfers. All locations count as available. **Record a build** adds finished units and takes their parts out of stock at the same location in one step. If a part is short, nothing is posted. It does not take out parts kept in Purchasing Manager, so record their use there. Unlock a locked production order once its output is recorded. Fulfilling a sale never uses up parts.
3. **Purchasing** lets you register suppliers and prepare internal orders from MRP recommendations. Review the price, placement and arrival weeks, especially overdue suggestions. Only the remaining open quantity counts as inbound. Receiving posts stock immediately. Closing an order preserves prior receipts. No vendor message is sent.
4. **Sales & POS** records gross sales. Fulfill partially or fully to consume remaining demand and, for stocked outputs, finished goods at a specific location. For an immediate retail sale, record fulfillment as well. Use **Change a sale** to cancel open units, record a return or correct a mistake. See [Changing a sale](#changing-a-sale). The adapter accepts new bookings only. Automatic checkout deductions are outside this version.
5. **Overview** recalculates after changes. **Weekly planner** opens a simulation snapshot of the current desk. Return to Operations to change the saved plan.

### Changing a sale

Each change needs a reason and appears under **Sale changes**. Demand, purchasing proposals, revenue and margin recalculate immediately. No payment is refunded and nothing is sent to a register.

- **Cancel open units** removes units that have not been fulfilled. Fulfilled units stay on the sale.
- **Return fulfilled units** reverses a fulfillment and puts stocked products back at the chosen location. If the sale went out in several batches, choose the shipment and line under **Fulfillment source**, or **Manual fulfillment** for units recorded separately with **Fulfill**. Each choice shows how many units are still out. Record one return per source. Choose **Refunded** to take the units off the sale or **Still owed to customer** to reopen them as demand. A manual return adds all units to usable stock, so post a stock movement out for damaged ones.
- **Correct a mistake** changes the product, week, units or price. Units cannot go below the fulfilled quantity. Return fulfilled units before changing the product.

A register can safely resend the original receipt after a change. It is still recognized as a duplicate and does not undo the change.

### Sign-in and the change record

Sign-in is off until you create the first account. To turn it on, select **Turn on sign-in** at the top of Operations and choose a name and a password of at least 10 characters. From then on, everyone has to sign in. The first account is both Planner and Site admin.

| Role | Can do |
| --- | --- |
| Planner | Change plans, stock, sales, suppliers and purchasing |
| Buyer, Receiver | View only. Ordering and receiving move to Purchasing Manager |
| Site admin | Add people, change roles, reset passwords, restore backups and connect drives. Does not include Planner unless you give both |

Add people under **People & changes**. Accounts are closed, not deleted, so the record keeps their names. A session ends after 12 hours without use, when the password changes and when the server restarts. If it ends while you are editing, sign in again on the same page and your edits are still there.

**If a site admin forgets the password,** another site admin can reset it. Otherwise, run `node accounts.cjs reset "Name"` in this folder on the desk's computer. It prints a new password. Anyone who can use that Windows account can do this, so protect the Windows account too.

**People & changes** also lists every saved change to the desk with the time, the person, and the values before and after. This works with sign-in off too, but without names. Registers, delivery feeds, updates from Purchasing Manager and the Windows tray are listed under their own names. The desk cannot edit or delete an entry, and restoring a desk from a backup does not remove any. Material requirements and ID numbers follow from other changes, so they are not listed separately.

The Windows tray and monitor keep working without a password. They use a key that the server writes to `%LOCALAPPDATA%\ProductionDemandDesk\desk.key` at each start. It only reaches drive alerts, backups and the records download. The desk database and its backups contain scrambled (hashed) passwords, so keep them private.

### How the desk fits with the other apps

The desk plans production. Each of the other apps does its own part, and they share an order mostly through files in one [shared data folder](#shared-data-folder). The desk also works alone.

| App | Gives the desk | Gets from the desk |
| --- | --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) | Confirmed orders, through the [register connection](#orders-from-sales) | Which `DS-` number each line has, and how much is fulfilled |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | [Stock, open orders, costs and vendor names](#stock-and-orders-from-purchasing-manager) for purchased parts | Material requirements to buy |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | [Shipments and returns](#shipments-from-shipping--receiving) | Sales to ship, with customer and address |
| [Ledger](https://github.com/bartytime4life/Accounting) | The customer list and a [purchasing budget](#budget-from-ledger) | Agreed prices, for invoices |
| [Operations](https://github.com/bartytime4life/Operations) | Nothing. It only checks the shared files | Sales and requirements to compare with the other apps |

To connect them, set up the desk in this order. Sales has [a guide to the other apps' settings](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md).

1. Set `DESK_DATA_ROOT` to the shared data folder, with its `site.json`.
2. Save the Week 1 Monday, and match item IDs with Purchasing Manager.
3. Turn on [export files](#export-files-for-purchasing-manager-and-ledger). This choice of desk is permanent.
4. In **Purchasing**, choose **Use Purchasing Manager**.
5. Connect Sales as described below.

### Orders from Sales

1. Set `DESK_POS_TOKEN` to the same private value for the desk and for Sales, then restart both. On Windows, save it as a user variable.
2. In Sales, set `SALES_DESK_ID` to this desk's ID, shown after its name in the desk list. It must be the desk that has export files turned on, or Sales cannot follow the order.
3. Use the same product names in Sales as here.

**Send to Desk** in Sales books each line as a sale. **Sales & POS** lists it under the channel `Sales` with its order number, such as `SO-1001 line 2`. A due date must fall inside the planning weeks.

After that, make changes here. Sales does not send a changed order again. It marks the order for review when the units, price, date or customer differ. The customer order stays as Sales set it, because Sales, Shipping & Receiving and Operations find the order by it.

### Shared IDs and dates

The desk gives its records permanent IDs so Purchasing Manager and Ledger can refer to them. The formats come from the [alignment spec](docs/alignment/README.md). [Export files](#export-files-for-purchasing-manager-and-ledger) share the records with them, and the desk can [read stock and orders from Purchasing Manager](#stock-and-orders-from-purchasing-manager).

| ID | Given to | Where you see it |
| --- | --- | --- |
| Item ID, such as `WHEEL` | Every item. Made from the name at first, up to 20 capital letters, numbers, hyphens or underscores | Inventory. Change it under **Settings → Item policies** to match the SKU in Purchasing Manager |
| `DS-0001` | Each sale, and each product and week with a forecast | **Sales & POS**, for sales |
| `MR-0001` | Each purchased item and the week it is needed | **Purchasing → Purchase proposals** |

A number is never given to a different record, even after a cancellation or a restore. A material requirement keeps its number when its quantity changes. If the need moves to another week, that week gets its own number and the old one is marked covered or cancelled. If the need returns to the same week, its number returns too.

Weeks appear with the date of their Monday, which is how they will be shared. A desk without a Week 1 Monday keeps working and asks for one in Overview. Once set, the Monday can be changed but not removed. Existing desks get their IDs when the updated server first starts, after the usual startup backup.

### Stock and orders from Purchasing Manager

If Purchasing Manager runs on the same computer, the desk can plan with the stock, purchase orders and costs kept there. Both apps need the same [shared data folder](#shared-data-folder) with a `site.json`. The desk only reads Purchasing Manager's files.

1. Under **Settings → Item policies**, give each purchased item the same item ID as in Purchasing Manager. Items are matched by ID, never by name.
2. Open **Purchasing** and choose **Use Purchasing Manager**. One desk can do this at a time.

For every purchased item that matches, its free stock, open orders and cost then replace the desk's own. New files are picked up within 15 seconds.

- Free stock leaves out hold bins and lots that are held or expired. Issued, in transit and partly received orders count as incoming from their due date. Drafts and orders awaiting approval or issue are listed but not counted.
- Stock movements, orders and receipts for these items are refused in the desk. Record them in Purchasing Manager, including parts used in production.
- What the desk recorded for them earlier is kept but not counted, so enter any order you still expect in Purchasing Manager. Purchases received there count toward the desk's budget if they were due in Week 1 or later.
- An item with no cost in Purchasing Manager keeps the cost set in the desk. Lead time and safety stock are always set in the desk.
- To use another part, choose it under **Settings → Bill of materials → From Purchasing Manager**. Its ID, name and cost are filled in. Under **Purchasing → Suppliers**, the name field suggests Purchasing Manager's vendors.
- Finished products, subassemblies and items without a match keep using the desk's own records.
- Bullwhip is not measured for these items, because the shared files do not say when an order was placed.

If a file is missing or was altered, the desk keeps the last figures it could trust and says so in Overview and Purchasing. **Stop using Purchasing Manager** returns to the desk's own records and keeps the latest costs.

### Export files for Purchasing Manager and Ledger

The desk can publish its demand and material requirements as files that Purchasing Manager, Shipping & Receiving and Ledger read. It is off until you turn it on. Purchasing Manager lists the open material requirements under **Requisitions**, where they become purchase requests. Shipping & Receiving [ships the sales](#shipments-from-shipping--receiving), and Ledger uses their prices for invoices.

1. Set up the [shared data folder](#shared-data-folder) and put a `site.json` in it. Copy [the example](docs/alignment/site.example.json) and change the site, name, currency and time zone. The desk's currency and time zone must match.
2. In **Settings → Export files**, a site admin selects **Turn on**. One desk can publish for a site, and it cannot be switched later, because two desks would use the same `DS-` and `MR-` numbers.

After that, saved changes are published within a minute, or right away with **Publish now**. The files are in `outbox\desk` inside the shared data folder. The format is set by the [alignment spec](docs/alignment/outbox.md).

| Record | Status |
| --- | --- |
| Sale | `confirmed`, `fulfilled` when every unit is out, or `cancelled` |
| Forecast | `draft` while it is only a forecast, `fulfilled` when sales reach it, or `cancelled` when it is removed or its week passes |
| Material requirement | `open`, `covered` by stock and purchase orders, or `cancelled` |

Each requirement says in `stock_from` whose stock and orders were already subtracted: `purchasing` when the desk [uses Purchasing Manager's](#stock-and-orders-from-purchasing-manager), otherwise `desk`. It lists the `DS-` numbers it is for. The list is empty when only safety stock or a locked production order needs the item. Every version names the account that made the change. It says `desk` for changes made without a signed-in person, such as register sales.

Published files are never edited. A correction is a new version of the record in a later file. Before publishing, the desk checks each existing batch's size and SHA-256 checksum against the database. If a batch changed or the folder contains an unknown batch, publishing stops and pending records stay queued. **Overview** and **Settings** identify the problem. Saving in the desk still works.

If a batch was damaged, move that file outside the export folder for review and choose **Publish now**. The desk rebuilds missing batches from its records. For an unknown batch, check that the database and export folder belong together before moving any files. When you copy an older `desk.sqlite` back by hand, also put back the `outbox\desk` folder from the same time.

### Shipments from Shipping & Receiving

[Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) can ship the sales of the desk that has [export files](#export-files-for-purchasing-manager-and-ledger) turned on. Both apps need the same [shared data folder](#shared-data-folder). The desk only reads the other app's files.

1. In **Sales & POS**, give a sale its customer, address and customer order when you record it, or later under **Customer and delivery**. All are optional. Sales with the same customer and customer order are packed together, so a new customer or address applies to every open line of that order. The list of customers comes from Ledger when an owner shares it there.
2. The sale shows in Shipping & Receiving within a minute. A sale can leave in several shipments.
3. When a shipment leaves, the desk counts its units as fulfilled and takes them out of stock, once. **People & changes** lists this under Shipping & Receiving.

If several locations have enough stock, no location has enough, or someone used **Fulfill** separately on the sale, the shipment waits for review in **Sales & POS**. Review cards appear while the page is open. If you are editing a form, finish your edits and reopen **Sales & POS** when the notice appears.

- Choose **Count shipment** for additional goods that left. This records the fulfillment and takes stocked goods from inventory.
- Choose **Already recorded here** only when someone used **Fulfill** for those same goods. Each line must have enough manual units on that sale and product. The desk links them once and leaves stock unchanged. A partial match keeps the whole shipment waiting.
- If an earlier confirmation matched zero units, the desk withholds that shipment number from the affected sale's next export until you reconcile it. Check the movement history before choosing either action. Already matched lines stay counted.

Cancelling a shipment puts only its outstanding units back where they came from. For example, if four bikes came back and six more went out on a second shipment, cancelling the first shipment leaves six fulfilled. A shipment marked **Already recorded here** leaves stock and fulfillment unchanged when cancelled.

When a customer sends goods back, **Sales & POS** shows a **Customer return** card with the original shipment and line. Check these against the goods, choose whether the units are refunded or still owed, and select where the good ones go. All returned units count against that line, including damaged units. Only good units go back into stock. Units still owed can ship again. Choose **Already recorded here** if someone used **Return fulfilled units** for the same goods. It checks that the original shipment line has enough manually returned units that have not already been matched.

If Shipping & Receiving cancels both a return and its shipment, the desk tries to undo the return first. If replacements have already left or the returned stock is unavailable, both changes wait. Check the sale, movement history and physical stock before correcting the return. Use **Corrected by hand** only after reconciling the figures. It closes that record without moving stock. The desk then retries the shipment cancellation.

Older desks may have returns without shipment numbers. When the desk cannot tell which units came back, the cancelled shipment stays in **Sales & POS** for review. Compare **Sale changes** with the original shipping records. Use **Earlier fulfillment** to return only the units that still need correcting, then close the cancelled shipment with **Corrected by hand**.

### POS connector

Set DESK_POS_TOKEN to a private random value in the server process environment before launch to enable ingestion. Leave it unset to disable the endpoint. A trusted local adapter can POST JSON to `http://127.0.0.1:4387/api/pos` with `Authorization: Bearer <token>` and `Content-Type: application/json`. Map one sale line per request. For example, for the bicycle desk use

```json
{"id":"bikes","action":{"source":"Register 1","id":"receipt-47-line-1","item":"Bicycle","qty":2,"price":25000,"week":4}}
```

The outer ID selects the desk. The item must match a product name. Use a distinct line ID for every product on a receipt. Week is a number from 1 through the configured horizon used for both demand and sales monitoring. A register that does not know week numbers can send `"date":"2026-03-25"` instead, and the desk finds the week. This needs a Week 1 Monday. Price is per unit in hundredths of the configured currency. Repeating an identical source and ID returns duplicate without increasing demand. A conflicting payload is rejected. Open dashboards reload on server events. When a form is being edited, a notice protects edits and the server rejects stale writes. Reload before retrying. No specific POS vendor credentials or cloud webhook are included.

### Monitoring and financial assumptions

**Bullwhip** converts sales of each product to component quantities using its full BOM, then sums those quantities by week. The ratio divides variance of net PO quantities in placement weeks by variance of that combined demand. Cancelled quantities are excluded. Set the last observed week to exclude future weeks. If sales are constant, the ratio is undefined and changing orders trigger review. This short diagnostic cannot distinguish batching, lead times or seasonal effects.

**Financials** values inventory and booked units at current standard material costs plus processing minutes at the configured hourly rate. The purchase budget subtracts received and open PO amounts at PO prices and new purchase proposals at standard cost. Labor appears separately. Unit fulfillment is fulfilled quantity divided by booked quantity. Capacity uses only center-weeks with load. Calculations are planning estimates, exclude tax and overhead, and do not post accounting entries.

### Budget from Ledger

If [Ledger](https://github.com/bartytime4life/Accounting) shares budgets in the same [shared data folder](#shared-data-folder), choose one under **Financials → Purchasing budget → Use Ledger's budget**. The amount then follows Ledger within 15 seconds and can't be changed in the desk. In Ledger, tick **Share with Production Demand Desk and the other apps** on the budget first.

- Choose the budget for the account your parts are billed to. Each budget can be used by one desk.
- The desk compares it with everything it counts from Week 1 on, and says so when the budget starts later than that. When the period ends, choose the next budget.
- If Ledger stops sharing the budget or its files can't be read, the desk keeps the last amount and says so in Overview and Financials. **Stop using Ledger's budget** keeps the amount and lets you change it here.

### Storage and tests

Server mode saves versioned desk state in the desk table linked to business in `desk.sqlite`. This is a local single-operator tool. Until [sign-in](#sign-in-and-the-change-record) is on, any local user with access to the service can see and change all desks. Keep the server private. The folder may sync via OneDrive, but a synced live database is at risk: set `DESK_DATA_ROOT` (below) to keep the database outside it. Avoid running multiple copies on a synced database. The original work and booking tables remain an independent prototype.

#### Backups

The server saves a copy of the whole database when it starts and every hour if a desk has changed. Each copy is checked before it is kept. It retains the newest 24 copies plus the last copy from each of the 30 most recent days with a backup. If a backup fails, Overview shows a warning, the tray icon turns amber and the Windows monitor sends one desktop alert.

Copies go to the `backups` folder next to the server. If the project is in OneDrive, they sync with it. To use another drive, set `DESK_BACKUP_DIR` before starting the server. Backups contain business data and are excluded from Git.

#### Shared data folder

To keep the desk's data beside Purchasing Manager's and Ledger's, set `DESK_DATA_ROOT` to one folder that all three use. The database then lives at `desk\desk.sqlite` inside it and backups in `snapshots\desk`. `DESK_DB` (a full path to the database file) and `DESK_BACKUP_DIR` still win when set, and without `DESK_DATA_ROOT` nothing changes. On Windows, save it as a user variable as described under setup.

The folder must be on the computer's own disk. The server refuses to start if it is inside a Dropbox, OneDrive or Google Drive folder, because syncing a live database can damage it or split it into conflicted copies. The program folder can stay in OneDrive for supplier folders; only the database moves out. To move an existing desk: choose **Quit** in the tray menu, make sure a recent backup exists, move `desk.sqlite` into the `desk` folder inside the data folder, save `DESK_DATA_ROOT` as a Windows user variable, then open **Production Demand Desk** from the Start menu. The server and the monitor refuse to start an empty desk while `desk.sqlite` is still beside the server or missing from the new place. An optional `site.json` in the folder names the site, currency and time zone, and the server refuses one that breaks the shared rules. See [docs/alignment/data-root.md](docs/alignment/data-root.md).

On a computer without Windows, start the desk with `node server.cjs`. The monitor, tray and installer are Windows only.

Under **Settings → Backups**, select **Back up now** at any time. **Restore this desk** replaces only the active desk with the chosen copy, after backing up the current version. Other desks and OneDrive alert history are unchanged. Sales, receipts and other entries made after the chosen copy are removed from that desk. Files already in supplier folders are not changed.

If `desk.sqlite` itself is lost or damaged, stop the monitor and server, move aside any remaining `desk.sqlite` files, copy the newest backup into the project folder as `desk.sqlite`, then start the server.

**Download records** in the same place saves the active desk as a text file with one JSON record on each line. It holds everything on the desk and its change history, and no passwords, so other programs can read it. It cannot be restored from.

#### For backup software

Backup software can copy the desk's files at the same moment as Purchasing Manager's and Ledger's. Send these to `/api/backups` with an `Origin` header of the desk's own address and the key from `%LOCALAPPDATA%\ProductionDemandDesk\desk.key` in `X-Desk-Key`. A site admin's session also works.

1. `{"command":"pause","seconds":120}` lets running work finish, for up to 25 seconds, then refuses every change. The answer holds an `id` and the time the pause ends, 1 to 300 seconds later. People can still view the desk. Registers and feeds get status 503 with `Retry-After` and should send again. If a drive check does not finish in time, the desk is not paused and the answer is 503.
2. Copy the files listed in `backup-manifest.json`, which the server keeps in the `desk` folder of the shared data folder. Paths in it start from the shared data folder.
3. `{"command":"resume","id":"..."}` ends the pause. Status 409 means the pause ended before the copy finished, so discard that copy and start again.

`GET /api/export` returns the records of every desk as JSON Lines in the [outbox format](docs/alignment/outbox.md), plus people and their roles. Demand signals and material requirements have their shared types, and are included once a desk has its Week 1 Monday. Everything else has a type starting with `desk_`. Drive alert history is only in the database copy. Do not run `node accounts.cjs reset` during a pause, because it changes the database directly.

Opening [operations.html](operations.html) directly uses separate browser storage with no live adapter or SQLite synchronization. Prefer server mode for reliable cross-page snapshots. Browser storage behavior for local files varies.

Use Node 24. No package installation is needed for the default tests. GitHub Actions runs these commands on Windows for pushes and pull requests.

- `npm test` runs the Node suite with temporary files, local servers and simulated cloud services. It disables live OneDrive test modes.
- `npm run test:monitor` runs the Windows desktop alert checks.
- `npm run test:setup` installs and updates a temporary desk. It only runs in CI because it replaces the installed desk.

Additional checks run on demand.

- `npm run test:browser` uses Playwright and installed Chrome against an in-memory server. GitHub Actions runs it on Linux.
- `npm run test:shipping -- "../Shipping---Receiving"` runs both apps against temporary databases and shared files. Supply the path to a trusted local checkout that includes [customer returns](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/3). It verifies the remaining quantity to ship, manual confirmations, damaged goods and cancellation, then removes its test folder.
- `npm run test:google-drive` stages a [live Google Drive test](feeds/README.md#google-drive-options) with a separate OneDrive supplier in each profile. It waits for two changes from Drive web.
- `npm run test:onedrive` requires a Windows checkout inside a syncing OneDrive folder with Files On-Demand. It creates a temporary `desk-onedrive-*` folder, writes synthetic supplier updates, marks the files online-only and verifies retrieval and replanning. It removes its fixtures on completion. This checks this PC's sync path. It does not test a second device or supplier access.

## Weekly production planning

Open [the weekly planner](planning.html) directly. Select **1,000 due Week 4** to see assembly start in Week 3 and the purchase proposal for 2,000 wheels in Week 1. The four-week preset exposes missing earlier supply. Switch to Review only to see which original releases would have fallen before Week 1.

The presets set both forecast and confirmed orders to the same quantities. Reduce confirmed orders to compare strategies. Make-to-stock consumes forecasts within each week. Make-to-order uses confirmed demand. Assemble-to-order uses forecast component demand as a floor. Engineer-to-order requires approval per product. Keep independent sales forecasts separate from upstream replenishment orders to avoid counting demand twice.

Edit the JSON in the planner for other products. Each made item has a work center, processing minutes per unit and optional parts keyed by item name. Purchased parts omit the center. Enter stock once, receipts in the week available, and an optional safety floor. Shared parts are netted after all parent requirements are accumulated. Opening stock is assumed available against overdue needs. Safety targets may trigger proposals even in quiet weeks.

The standalone example starts with a single SKU and a configurable horizon. Launch the planner from a desk to include its whole catalog. Changes in the simulation never write to the operations ledger.

Open [the profile planner](index.html) locally. Pick a preset or combine profiles. This is a design preview using examples. It stores no business data. The [SQLite model](core/schema.sql) is a separate executable prototype.

## Organize around what the customer expects

One business can handle several kinds of work. Put the profile on each job. Keep the customer's requested outcomes on separate lines. This lets a studio fabricate a set, hire a crew and deliver a video under one request without counting internal tasks as customer deliveries.

```text
Business
  Party ── requests ── Demand ──< Line ──< Work_line >── Work ── optional provider (Party)
                                              │            │
                                           Receipts     Bookings >── Resource
```

| Desk view | Question it answers | Source |
| --- | --- | --- |
| Intake | Who needs what, how much and by when? | Party, demand and lines |
| Planning | Which jobs cover each line? What still needs an owner? | Work and work_line, with optional external provider |
| Calendar | What time is reserved for each person, room or machine? | Resource and booking |
| Operations | Which jobs are blocked or ready for review? | Work state and profile checklist |
| Acceptance | How much has the customer accepted? | Receipts and balance |
| Reporting | Which confirmed lines are overdue? | Positive balance with due_at before now |

## Worked example — product launch

A client orders 12 stage panels, two spare panels and one finished film. The shop makes eight main panels and both spares in one run. A supplier provides the remaining four main panels. Record eight against the main line and two against the spare line. The main balance stays at four until the supplier's pieces are accepted. The shoot and edit both support the film line. Only acceptance of the finished cut consumes its single unit.

Book the hall separately for the shoot and event. Adjacent slots are allowed. If a rental is internal, reserve the kit for the full hire period. If the client orders rental as a deliverable, add its own line and agree on the acceptance point. Never total panels, minutes and cuts together.

## Extension rules

1. Add a record to [profiles.js](profiles.js) with a unique stable ID, display name, job label, example output, unit, resource, steps, fields and acceptance evidence. The planner discovers it automatically. Existing presets are optional shortcuts in index.html.
2. Reuse a profile for vocabulary or checklist changes. Add a separate module when a rule needs its own data or enforcement. For example, inventory needs movements and lots, rentals need custody and damage records, and media needs asset versions and approval history. Link these records by business and job or line.
3. Keep the lifecycle small. Confirm demand before recording acceptance. Move jobs through planned, active, blocked and done as appropriate. Release reservations when cancelling. Derive fulfillment from receipts. Job completion alone does not close demand.
4. Use one integer unit per line and UTC epoch seconds for timestamps. Store each exclusive capacity slot separately. Replace bookings in a single transaction. Enable foreign keys on every connection.

## Implementation boundary

Run `node test.cjs` from this directory with Node 24. No package installation is needed. The checks load SQLite in memory and exercise the planner logic with a simulated document.

The schema enforces references within a business, booking conflicts and acceptance limits on ordinary inserts. The profile fields and proof labels are illustrative. The database does not save checklist progress or enforce profile definitions. The next implementation step is a service that saves versioned profile choices and validates job transitions, ownership, evidence and cancellation in transactions. Add authenticated business access, an audit trail and a correction process for accepted quantities before live use. Composite keys alone do not control read access.

## Central Storage Backup on Windows

After the server starts listening, it asks Windows Task Scheduler to run the **Central Storage Backup** task. Starting or restarting the server through the desktop monitor also requests a backup.

Windows setup includes an offline copy of [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Run **Install.cmd** to set up backups. Windows setup reuses Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On x64 and ARM64, setup downloads missing runtimes from Nodejs.org and Python.org, verifies their checksums and installs private copies for this account. Downloads require internet access. Existing installations and the system PATH stay unchanged. To run npm without a system installation, use **powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 npm --version** and replace **--version** with your npm arguments. Both setup.cmd and direct npm installs include this step. The first app installs the backup panel in a sibling folder and registers the daily 9 AM task for the signed-in account. Subsequent installs reuse it. Existing schedules and cloud settings are preserved. Open **Launch.cmd** in the backup folder to check the last archive. If setup fails, correct the reported issue and rerun Install.cmd. Set `CENTRAL_BACKUP_ON_START=0` to skip automatic setup and backup requests during testing.
