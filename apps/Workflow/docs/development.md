# Development

Workflow is plain Node.js 24. There is no build step, no framework and nothing to install.

```sh
git clone https://github.com/bartytime4life/Workflow.git
cd Workflow
node server.mjs --demo     # the sample, on http://127.0.0.1:4371/
npm run check              # syntax and unit tests, no network needed
```

> [!WARNING]
> A change on `main` reaches users. The Windows suite collects the newest `main` of every app as soon as its checks have passed, and installed computers update themselves within minutes. Work on a branch and merge only when all checks are green.

**On this page:** [Where things are](#where-things-are) · [Files that belong to others](#files-that-belong-to-others) · [Tests](#tests) · [Add a task rule](#add-a-task-rule) · [Pictures and screenshots](#pictures-and-screenshots) · [The guides and the wiki](#the-guides-and-the-wiki) · [House rules](#house-rules)

## Where things are

```text
server.mjs          the web server, its routes and the 5-minute check
local-qwen.cjs      passes a question to the assistant on this computer
lib/
  config.mjs        reads the settings and refuses unsafe ones
  storage.mjs       opens the database, for one process only
  accounts.mjs      accounts, passwords and sign-ins
  steps.mjs         the task rules
  payables.mjs      the rules for vendor bills
  integration.mjs   adds bookings, returns, damaged files and Operations findings
  board.mjs         stores tasks and everything people do with them
  source.mjs        puts the records, the report and the Sales export together
  project.mjs       follows a sale through all its records
  sales.mjs         reads the optional Sales export
  report.mjs        reads the optional saved Operations report
  demo.mjs          the sample company
  training-checks.mjs  separate lists in memory for Training’s own test
src/                the reader and the checks, copied from Operations
public/             the page, its styles and the help
docs/               these guides, the pictures and the shared contract
scripts/            browser tests, cross-app tests, pictures and the wiki
test/               unit tests and recorded files from the real apps
```

### From files to a page

1. `src/reader.mjs` checks the shared folder and returns a snapshot.
2. `src/report.mjs` runs the Operations checks on it.
3. `lib/steps.mjs` and `lib/integration.mjs` turn both into steps. Each step has a key that stays the same while the same record needs the same action, and a `basis` with the facts behind it.
4. `lib/board.mjs` compares the steps with the stored tasks. It adds, updates, finishes or reopens them, and writes the history.
5. `server.mjs` sends the result to `public/app.js`, which draws it.

Steps 1 to 3 change nothing, so they are easy to test with a made-up snapshot.

## Files that belong to others

Some files are copies that must stay identical. Change them where they come from, or the next update overwrites your work.

| Files | Come from | How to update |
| --- | --- | --- |
| `src/` and `docs/alignment/` | [Operations](https://github.com/bartytime4life/Operations) | [Bundled Operations checks](operations.md) |
| `CentralStorage.zip`, `disk-drafts.js`, `suite-drafts.cjs`, `suite-restart.cjs`, `restart-client.js`, `Install-Backup.ps1`, `install-backup.cjs`, `Ensure-Node.ps1`, `Ensure-Python.ps1`, `Install.cmd`, `lib/central-backup.mjs` | [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) | Change them there. It rolls them out to every app |
| `local-qwen.cjs`, `public/qwen.js` and `public/qwen.css` | Seven apps of the suite have a copy | Only the words about Workflow differ. Change all of them in the same round |
| `BUSINESS-SUITE.md` | The same text is in nine repositories | Change it in all of them |

Other repositories rely on these. Keep them stable, or change the others in the same round:

- Workflow’s settings and its API. Maintenance, Compliance & Safety, and Training send their tasks through it, and tests in Sales and Maintenance start a Workflow of their own.
- The path `docs/setup.md`, which the guides of the other apps link to.
- `docs/late-delivery.html`, `docs/workflow-brief.pdf` and `docs/screens/my-work.webp`. They go into the [customer demo kit](https://github.com/bartytime4life/Business-Central-storage-Backup/blob/main/suite/README.md#customer-demo-kit) under these names.

[BUSINESS-SUITE.md](../BUSINESS-SUITE.md) says which repository owns what, and [AGENTS.md](../AGENTS.md) has the ground rules for coding assistants.

## Tests

| Command | What it proves | Needs |
| --- | --- | --- |
| `npm run check` | Rules, accounts, storage, damaged files, settings, guides and wiki links | Nothing |
| `npm run test:layouts` | Every page of the sample and the help fit on five screen widths, from a small phone to a desktop, without errors | Playwright |
| `npm run test:team` | A manager gives a task to a buyer, who adds a note on a phone that a read-only colleague can see | Playwright |
| `npm run test:operations -- <folder>` | `src/` matches Operations, and both give the same answers | A copy of Operations |
| `npm run test:dock -- <folder>` | Returns, a held pickup and a canceled vendor return from the real dock app lead to the right task | The other apps |
| `npm run test:purchasing -- <folder>` | An order in the real Purchasing Manager goes through two reviews, issue and a partial receipt until nothing is left to do | The other apps |
| `npm run test:purchase-cycle -- <folder>` | One purchase, step by step, through a running Workflow and the real Purchasing Manager and Operations | The other apps |
| `npm run test:suite -- <folder>` | One order through Sales, Demand Desk, Purchasing, Shipping, Ledger and Operations, followed by one task list | The other apps |

The browser tests use a tool that is not part of the app:

```sh
npm install --no-save --ignore-scripts playwright@1.56.0
npx playwright install chromium
```

For the cross-app tests, `<folder>` holds a copy of each app. [The checks on GitHub](../.github/workflows/checks.yml) list the exact versions. Set `CENTRAL_BACKUP_ON_START=0` on a Windows computer with real data, so that a test never starts a real backup.

GitHub runs everything in this table on each pull request, and the unit tests on both Linux and Windows.

## Add a task rule

1. Describe the rule in one sentence: when it appears, who does it, when it is due and which record proves that it is done. If no app shares that proof, the rule needs `confirm`.
2. Add it to `kinds` in `lib/steps.mjs`, then add the condition that creates it.
3. Give it a `key` that does not change while the work is the same, and a `basis` that changes when the facts do.
4. Test four cases: it appears, it disappears with proof, it stays when the files are missing, and it comes back when the facts change.
5. Describe it in [what creates a task](tasks.md). A test fails if a rule is missing there.

## Pictures and screenshots

The pictures are drawn by code from the same sample that people can try, so their numbers are never invented.

```sh
npm install --no-save --ignore-scripts opentype.js@2.0.2 @fontsource/inter@5.3.2 playwright@1.56.0
npm run art            # diagrams and charts in docs/art, light and dark
npm run screens        # screenshots in docs/screens, from the running app
npm run walkthrough    # the short film in docs/screens, also from the running app
npm run brief          # the one-page PDF, made from the pictures above
```

- `scripts/art/diagrams.mjs` holds the diagrams, `scripts/art/charts.mjs` the charts and `scripts/art/kit.mjs` the colors and shapes.
- `scripts/art/stage.mjs` starts the sample company for the screenshots and the film, with a fixed date and a made-up team.
- Text is stored as outlines, so the pictures look the same everywhere and load no fonts.
- Look at every changed picture in light **and** dark mode before you commit it.
- `docs/art/social-preview.jpg` is the picture shown when somebody shares a link. GitHub takes it only by hand, under **Settings > General > Social preview**.

## The guides and the wiki

Everything is written once, in `docs/`. The [wiki](https://github.com/bartytime4life/Workflow/wiki) is made from it. Do not edit wiki pages, because the next change replaces them.

```sh
npm run wiki       # builds the pages in dist/wiki and checks every link
```

After a merge to `main` that changes the guides, [an action](../.github/workflows/wiki.yml) publishes the wiki by itself. GitHub creates the wiki’s storage only when somebody saves a first page by hand, so do that once in a new copy of the repository.

To publish without waiting for GitHub:

```sh
git clone https://github.com/bartytime4life/Workflow.wiki.git ../Workflow.wiki
node scripts/wiki.mjs ../Workflow.wiki
cd ../Workflow.wiki
git add -A && git commit -m "Update from docs" && git push
```

The help inside the app is `public/help.html`. It also opens from disk with **Help.cmd**, so it uses no script and no outside files.

## House rules

- **Sentences that anyone understands.** The page and the guides are for people who run a workshop. Say what happened and what to do next.
- **Never invent.** If the records do not say it, Workflow does not either.
- **Never write to another app.** Not even to fix something.
- **Only fictional data** in tests, pictures and issues.
- **No new packages** without a very good reason.
- **Small file names.** Avoid `:`, `?` and names such as `aux` or `con`, and do not add `.pem`, `.key`, `.exe`, `.log` or database files. The Windows installer refuses them.

There is no license file in this repository yet. Ask [Barta AI Solutions](https://bartaaisolutions.com) before you reuse the code elsewhere.

**Next:** [bundled Operations checks](operations.md).

## Decision Center

### Operator walkthrough

Use Order progress in the sample workspace. Choose Decision Center demo and
Combined disruption. River needs 8 bikes at 10 minutes each. Trail needs 18 at
5 minutes each but only 12 are ready. Of 120 minutes, 40 are lost. River takes
all 80 remaining minutes. Trail has 18 short at $10 each, so no action costs
$180 in the model. Restore 30 minutes for $20, add 40 for $55 and expedite
6 units before shift start for $15. Now 150 productive minutes cover River
and 14 Trail bikes. Four short cost $40. The combined $130 leaves a projected
$50 advantage. Spending nothing and changing priority are also available.

Set the recovery budget to zero and examine the new comparison. Select IT
outage to see a withheld recommendation. Save a scenario in the combined
exercise and try an actual total of $135. The $5 difference is a forecast
error, not realized savings. Reset restores inputs. Closing the panel or
reloading the offline file discards the journal. It is not an audit record.

### Ownership and assumptions

- Demand Desk owns sale IDs and day-level promises. Workflow joins reconciled
  Shipping counts, receipt stages, linked references and open Maintenance notes.
  No order is submitted. The shared planner covers all visible sales, even if
  the list is filtered. Close and refresh when source records change.
- The operator verifies one station, net break-adjusted minutes, outage overlap
  and finished units assigned exclusively to each line. Enter the union of
  overlapping outages once. No device telemetry or skill roster is assumed.
  A closed receipt is not permission to consume stock. Zero-ready lines from
  the shared planner stay on hold. Reopen the planner to release them.
- Operations verifies the staffing and safety of overtime. Maintenance verifies
  recoverable minutes. Purchasing verifies a rush offer for one sale, usable
  before packing. The all-in quotes must use separate resources with no shared
  charges. No substitution, quality release or certification is inferred.
- The original queue, aggregate time, stock limits and quoted costs are
  assumptions about this window. The displayed sequence is productive time,
  not clock time. Packing does not establish carrier or customer delivery.
  A handoff preview has no write path.

### Calculation contract

`public/recovery.js` takes version 1, USD, ISO day, minutes (0–1440),
down, budget, first ID or empty string, goal (cost or service), reorder,
checked, gaps, and lines. Each line has a unique id, due, left, rate,
available and optional cost. The three optional offers restore, extra and
rush have amount, price and confirmed. Rush uses target. Inputs are whole
safe integers. Quote totals and shortfall arithmetic use BigInt in whole USD.
Do not add revenue, sunk costs, money already booked or an existing penalty
a second time. Only marginal cost per unit still unpacked by this day belongs
in the estimate. A missing price on a due line, unknown date, excluded
dispatch, known stale or invalid feed, or missing operator confirmation blocks
the recommendation. Freshness otherwise requires manual confirmation.

The graph is fixed and acyclic. Work orders inform the downtime assumption.
Time and ready stock feed one serial station. For each sale, units equal
the minimum of ready units and remaining minutes divided by rate rounded
down. Deduct productive minutes once. Split the gap into unavailable and
time-limited units. Count each due sale once and add each selected quote
once. Never sum repeated work-order notes or multiply linked purchase lines.
There is no arbitrary dependency graph or multi-station solver.

Enumerate subsets of three compatible offers. Drop over-budget combinations.
Use the current first pick and, when allowed, earliest due and up to twelve
alternative first picks in reference order. Tie-break remaining lines by ID.
Deduplicate identical sequences within a subset. Compare cost first or short
due lines first, then the other criterion, then spend. Stable ties keep the
first encountered plan. Dominance means no worse on all three measures and
better on at least one. Net benefit equals baseline total less response total.
A negative number is additional expense. Optimality is limited to these
evaluated responses. This is deterministic sensitivity analysis, not a
probability estimate or a promise of recovery.

### Verification and operating limits

No new packages, schema migration, service, scheduled poll or model are
required. The browser computes on input. Revert the feature commit to remove
the view. Run npm run check and npm run test:layouts. The latter also runs the
generated file without network access. Run node scripts/decision-bench.mjs
with Node 24 for one queue versus response comparison. Local Linux x64,
Node 24.24.0, 25 warm trials, initial measurements in milliseconds follow.

| Lines | Plans | Queue p95 | Compare median | Compare p95 | CPU per comparison | Process peak MiB |
|---|---|---|---|---|---|---|
| 10 | 80 | 0.03 | 0.78 | 0.94 | 1.18 | 71.2 |
| 100 | 96 | 0.07 | 6.79 | 7.93 | 7.63 | 105.2 |
| 500 | 96 | 0.29 | 31.68 | 38.74 | 34.22 | 218.4 |

Peak memory is cumulative across the benchmark process. Review repeated
p95 above 20 ms at 100 lines or 75 ms at 500 and peak above 300 MiB on
comparable hardware. These are investigation thresholds. Browser rendering,
startup on installed PCs and long sessions need separate measurement.

The eight fictional presets change shift inputs. Workforce absence means
lost qualified time, a cash squeeze limits spend and an IT outage blocks
reliance on dispatch. They do not simulate payroll, treasury, network recovery
or a full factory. Before a pilot validate site data age, multi-station
capacity, shared component reservations, late-arriving supply, actual outcome
retention and approval routing. Keep the simulation isolated during this work.

## Facility twin

### Walkthrough

Choose Facility twin under Order progress. In sample mode the three plant
calendars are fictional. They are matched to real sample dispatch references.
The plan includes 8 River, 18 Trail and 12 of the 28 remaining Commute bikes.
Other work must be reflected in existing reservations. In regular mode no
sample schedule is applied to company records. Load a JSON snapshot manually.
The standalone HTML does not connect to Workflow and cannot check live data.

Select E103 as absent. On-time arrivals drop from 32 to 10 and 22 units have
no feasible assignment in this run. Reset. Delay incoming lot L-51 by 3,000
minutes and inspect the frame shortage. Reset again and compare the effect
of extending E106's Quality credential through the horizon. Verify any
credential with Training before changing an assignment. This switch only
changes a simulation. The original plant plan remains fixed. The second
home-only count uses the current disruption and delivery assumptions.

Drag the slider to a UTC instant. The replay shows projected time, not live
telemetry. Balances exclude prior reservations, held stock and future supply.
The simulator issues parts at the first production start. A batch waiting for
inspection counts as work in progress. Arrival means arrival at the order site,
not delivery to a customer. Expand a machine, person, order or lot for evidence.

**Export plan JSON** downloads a hypothetical result to this device. Its
scenario property contains the modified inputs, while options and assumptions
record the toggles. Reload the original snapshot to discard changes. Exported
files can include employee identifiers. Handle them like internal planning
records. Use pseudonymous identifiers and omit personal or financial details.
The app makes no automatic export or reservation. No server endpoint receives
the snapshot. Refresh Workflow and reopen after source records change.

### Snapshot contract v1

Use Sample JSON for a complete example. Enter a single JSON object of at most
500,000 bytes. The time origin is start in UTC with seconds and milliseconds
zero, such as 2026-12-29T14:00:00.000Z. All other times are nonnegative whole
minutes from that origin. Calendars contain pairs [start,end) and may span
midnight. Convert each local time to the common UTC axis before import.
Only the order workspace uses zone to compare calendar dates.

| Collection | Data owner and meaning |
|---|---|
| Header | version 1, sample boolean, workspace site ID, asOf site date, zone, start and horizon up to 10,080 minutes |
| sites | Planning IDs and names for up to 12 facilities |
| machines | Maintenance ID, site, operation, required skill, minutes per unit, down and reserved intervals |
| people | Workforce ID and site, shifts, reserved intervals and skills. Training supplies id, passed and validity from through exclusive until. Use a unique workforce ID even if names match. One site per worker. |
| lots | Unique lot ID, site, part, qty, reserved, at and state. On-hand stock starts at zero. Confirmed and pending deliveries require vendor and po. Only confirmed receipts are eligible prospectively. Hold and pending are never issued. |
| orders | Demand Desk ID, item, home site, qty explicitly authorized for production, batch size, release minute, due minute, ordered operation names in steps, components in parts with id and each per finished unit |
| routes | Logistics ID, from, to, minutes of finished-goods transfer, aggregate unit limit and confirmed flag. One directed lane per pair. |

Workflow checks mode, site, date, time zone, Desk and Shipping feed state,
confirmed sale, item, due day and remaining dispatch ceiling. Unpacked demand
is not necessarily unbuilt demand. Reconcile finished goods, in-process work,
supplier references, lots, roster and credential status before preparing the
file. Site names, equipment, times, lots, personnel, course evidence and routes
are operator-supplied snapshots. No automatic plant connectors are claimed.
Use distinct lot IDs for disjoint quantities only. No name-based employee joins.

### Scheduling and limits

The deterministic scheduler sorts by due instant then reference. It splits each
order into fixed batches and a possible smaller remainder. For each candidate
site, allocate earliest eligible local lots first and wait for the last needed
arrival. Schedule every serial step on one machine with one qualified person,
using the earliest finishing common opening. Both resources must be free for
the entire step. The whole batch stays at a single plant. No partial step,
employee travel or cross-site raw material transfer is modeled.

Compare complete candidates by final arrival, preferring home on ties. Commit
stock, lane quota and intervals only for the winning route. Late batches can
still be scheduled. An unscheduled batch is a gap in this greedy plan, not
proof that no other schedule exists. Additional capacity can change queue
choices and sometimes worsen the overall result. No global optimum, price
advantage or approved staffing decision is implied. Transport models fixed
travel time and a shared unit quota, not individual vehicle calendars.

Limits include 60 machines, 100 people, 500 lots, 60 orders, six steps per
batch, 300 batches and 200,000 potential machine/operator shift windows.
The last guard counts candidate shifts across every operation before booking.
Reduce the scope or use larger batches if rejected. Include occupied time and
stock from other work before solving subsets. Never combine independent
schedules without reconciling their shared resources.

### Verification and maintenance

Run npm run check, npm run test:layouts and npm run test:suite -- .. with the
sample dependencies described above. The test suite checks boundaries,
shipment delays, held stock, source mismatches, duplicate IDs and replay,
including 200 seeded disruptions with independent resource checks.
Run node scripts/twin-bench.mjs to reproduce the following Linux x64 Node
24.24.0 measurements. Fifty trials measured scheduling alone.

| Orders | Batches assigned | Median ms | p95 ms | CPU ms/run | Process peak MiB |
|---|---|---|---|---|---|
| 3 | 16 | 0.188 | 0.437 | 0.495 | 68.2 |
| 15 | 82 | 3.368 | 4.552 | 4.159 | 92.1 |
| 45 | 238 | 31.108 | 34.075 | 33.722 | 150.5 |

Peak memory is cumulative. The view computes home and network comparisons,
then renders them separately. Slider movement replays the plan without
rescheduling. No background timer, new dependency, data migration or backup
change is needed. Roll back the feature commit to remove the view.

## Phase 6 equipment workflow

Start with Maintenance on a synthetic local desk, enable its availability reporters, verify the baseline and map equipment in Workflow settings. Older desks without history fail closed. The local reader uses one SQLite statement per refresh. The HTTP response omits Maintenance credentials, notes, private file paths and actor names. Each version 1 event carries a desk sequence, asset, boolean down state and UTC epoch milliseconds. Latest state must match the desk. The client checks current site, mode, day, feeds and confirmed dispatch bounds on every calculation. Earlier report times round down and returns round up to whole minutes. Open outages block through the horizon.

Run `node --test test/pulse.test.mjs test/server.test.mjs` with Maintenance alongside Workflow. Run the Maintenance tests too, then `npm run test:layouts` for the sample panel and offline export. Close or hide the panel to stop polling. A read failure clears projections. Unchanged history is allowed. Successful reads prove database access only, not that a reporter is on duty. The reader caps the database at 32 MiB and history at 4096 rows. Review retention before reaching either limit. Never truncate a sequence. Reconcile before restarting after restore, since the high-water mark lives only in the server process.

Sample acceptance uses a clean Salina calendar. The original earliest-arrival policy delivers 28 of 38 on time, missing the short Emporia inspection window and allocating too many early batches to Salina. Delaying Salina by an hour changes dispatch order and delivers 32. Phase 7 evaluates earliest arrival and a qualification-expiry then batch-load tie-break on every Pulse comparison. It chooses more on-time units, then fewer unplanned units, then fewer transfers, then earliest arrival. Both the clean baseline and one-hour return deliver 32. A full outage leaves 18 under hold versus 16 under network replanning. The separate facility twin still defaults to earliest arrival for reproducibility. Neither method proves global optimality. Exposure sums order-specific declines times one assumed whole-dollar value without netting improvements. A blank value means unknown.

The live panel handles future windows only. Production calendars, staff, supply and transfer assumptions still come from the file. The sample clock is isolated. No telemetry subscription, in-progress rescheduling, automated approvals, accounting postings or outbound alerts. Disable Workflow first, then Maintenance reporting for rollback. No table migration. Retain all history and reconcile after recovery.

## Phase 7 supplier delays

Run `node --test test/pulse.test.mjs test/server.test.mjs` and `npm run test:layouts`. The standalone simulation uses the same calculations. A 72-hour delay to PO-51 blocks 10 frames in Hutchinson. On-time counts are 32 baseline, 22 delayed, 8 combined with a full Salina press outage. Blocked jobs are a union, so overlapping disruptions cost a batch once. First need means earliest interrupted batch in the original schedule. The system cannot infer an exact inventory depletion instant, idle payroll, other suppliers or a freight quote.

A manager POST to /api/pulse-supply carries site, po, line, rev, through and eta (UTC epoch milliseconds or null to withdraw). The server reads the verified Purchasing outbox, uses latest revisions, then appends a versioned, actor-stamped entry to Workflow settings under a board transaction. Concurrent or repeated submissions return 409. A new PO revision requires reconciliation. Changes to another application between reading and saving cannot be locked across stores. Revision mismatches prevent use on the next refresh. No Purchasing writes. After restore compare the latest notice sequence with saved reviews before resuming. The history limit is 4096. Disable the setting and restart for rollback, retaining history. No schema migration.

## Phase 7C rolling forecasts

Run `node --test test/forecast.test.mjs`, `node scripts/forecast-bench.mjs` and the layout checks. Generate an offline demo with `node scripts/pulse-demo.mjs`. No new API, background service, database changes or external calls. Ship both forecast modules with the server and Pulse assets. Roll back those files together. Previous review files remain independent. Review export v3 includes the version 1 forecast.

The server's feed time anchors each refresh. All calculations use UTC elapsed minutes. The active shift is the earliest-starting employee window covering that instant. The next shift starts after the active window or at the earliest future opening. These are representative shifts across the network. Displayed due counts include the closing boundary and exclude the opening boundary except at plan origin. Coverage ends at the snapshot limit. Longer choices never extrapolate. Machine minutes sum scheduled operations, not spare capacity. Skill windows ending at horizon are censored. Outage end at horizon is a planning limit, never a repair prediction.

Original scheduled draws consume a pooled site/part balance after usable confirmed arrivals at the same minute. Reserved, pending and held stock are excluded. A negative balance measures unmet original demand. This cannot account for jobs absent from the baseline. The expedite comparison preserves original lot assignments and all other disruptions. One full lot is expedited with a supplied lead. Only previously on-time batches unblocked by its arrival are rescued. The first cutoff protects the earliest original draw. Later action may protect fewer units. The quote is an extra cost separate from the change in hypothetical unit exposure. Never interpret that exposure as profit, penalties, cash or realized savings.

For evaluation keep an untouched forecast JSON, then supply a second JSON with version 1, matching workspace, sample flag and start, observedAt in epoch milliseconds and an orders array. Each fully observed order carries the matching id, qty, due in epoch milliseconds and measured onTime count. Example order shape is available in the forecast orders array. Include only orders due after forecast creation and by observation. The score is mean absolute error and signed prediction minus outcome per matched order. These are user-supplied files without source attestation. Never substitute the forecast itself for measured outcomes.

The independent fictional 90-day scenario tracks daily component stock, shipments and backlog in three sites. Each day inherits prior closing balances. The day-15 Hutchinson replenishment can slip. Its demand score compares a trailing seven-day mean to the previous day using only earlier demand through the slider selection. It measures a synthetic series, not factory accuracy. Real reliability, liquidity, supplier probability, shift staffing forecasts and long-range production require additional evidence.

## Phase 7D recovery search

Run `node --test test/feasible.test.mjs test/optimizer.test.mjs test/investment.test.mjs`, `node scripts/recovery-bench.mjs`, and `npm run test:layouts`. Research and solver trade-offs are in [the recovery research notes](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/research/recovery-research.md). No new dependencies, writes to operational systems or migrations. Ship or roll back the Pulse view, static files and server map together.

The browser worker enumerates permitted subsets and four policies, including holding intact original jobs. Full and partial freight are mutually exclusive. The fixed prefix commits every unaffected batch started before the simulated decision, including its later steps, route usage and material. Additional jobs cannot start before the decision. Compare frozen disruption evidence at each time. The timeline does not use later observations. Late decisions cannot undo an earlier shipment. An independent validator reconstructs each schedule against the modified snapshot, including operation compatibility, credential windows, machine and employee intervals, batch quantity, lot balances and transfer capacity. It verifies modeled constraints only. Action eligibility and cost checks live in the optimizer. Eligibility for safety, labor rules, supplier approval and freight bookings outside the snapshot must be reviewed separately.

The fictional catalog assumes a dedicated eight-frame truck with a three-hour lead, eight approved alternative frames with a twelve-hour lead, a four-hour qualified inspection shift with two hours of notice and four-frame partial freight. The truck debits the origin immediately. Existing lane commitments are priced as sunk. New units over each baseline lane incur the entered rate without credit for released units. Each selected action is charged once. Net incremental contribution in cents is the change in on-time units times one assumed per-unit contribution, less incremental costs. Negative deltas count. The model does not infer permanent sales losses, penalties or capital availability. The displayed frontier removes dominated cost, service and unscheduled-count combinations and shows a representative of each tie.

Manager snapshot mode admits neither synthetic actions nor hypothetical employees. The worker receives local copies only. A 5-second primary and 1-second comparison budget are checked between subsets, with a 7-second timeline limit and 12-second UI cancellation. Timeouts may yield a partial search. No result establishes mathematical optimality or global infeasibility. Input edits, closing or new evidence invalidate results. Closed panels discard the search. Reopen and replay saved demo settings after interruption. The version 1 review JSON has execution disabled. Revalidate every assumption and source before using a review. Exported data may be sensitive.

In the combined exercise the 8-unit hold improves to 22 with a $300 expedite and $240 relief shift. At $125 contribution per unit this is 14 × $125 less $540, or $1,210 incremental modeled contribution. A $140 truck alone achieves 14. The 24-unit target remains unmet under the default budget. Larger benchmarks replicate demand on fixed resources to expose saturation. Measure search and dispatch separately. Process peak memory is cumulative across the benchmark, not incremental worker memory.
