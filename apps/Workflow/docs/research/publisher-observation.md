# Phase 7Z · Local publisher observation

**Draft. Hold production.** This is a read-only evidence monitor for four outboxes. It cannot import invoices, reserve stock, approve work, change a publisher or authorize financial activity. The existing full reader remains authoritative at approval. The separate five-minute Workflow history follow and full reporting paths still exist. A fast monitor does not accelerate those paths.

## Operator exercise

Use a new synthetic Workflow home and a new fictional site. Sign in as a manager. In Integration Command Center open Publisher monitor. Inspect a publisher once or select an interval and start observation. One publisher takes one turn at a time in round-robin order. Inspect the pending batch count, last successful check, oldest batch verification, retries and receipt. Ask BARTA “Which applications are behind?” for the last samples. Refresh after another manager acts. Pause observation before closing the workspace. Closing the panel alone stops UI polling, not the server timer. Session expiration, logout or revocation stops observation on the next turn. Process restart always defaults off. Start again explicitly to resume durable cursors.

An observed feed means the published manifest matched the local cursor at the indicated sample. It says nothing about unpublished changes, delivery truth, stock balances, Ledger books.json, accounting approval or application uptime. An idle sample checks file metadata, not every byte. No result means unknown. Never approve using a saved observation.

Retry delays begin at 5 and 10 seconds and are subject to scheduling. Three failures quarantine one feed. Preserve files and logs, inspect the owner, verify sequence, contract version, batch sizes and checksums, then restore the original publication or publish the missing contiguous revisions. Inspect that publisher manually to retry. Changed historical hashes require reconciliation. Never delete checkpoints to force acceptance.

## Contract and recovery

See src/reader.mjs, lib/observer.mjs, server.mjs and public/fabric-view.js. The observer uses existing 0.2.x validation. Each turn scans one manifest and file metadata. One batch of at most 10,000 rows and 8 MiB is read per turn with a 4 MiB manifest budget. Larger inputs require publisher-side splitting or the existing full review. Changed file stamps trigger rechecks. After one hour batches become eligible for rolling revalidation. Backlogs can extend the audit duration. This is synchronous local I/O. No latency guarantee for slow drives. Observation is not a consistent multi-owner snapshot.

Board settings under observe:v1 retain content receipts, per-ID revision heads, batch starting revisions and cursor metadata. Each accepted batch commits atomically. No raw business rows are copied. Idle timestamps stay in memory. Restoring a backup restores the last durable sample. Reconcile against matching outboxes and run full verification before use. The fixture recovery test restores only Workflow SQLite with unchanged synthetic publishers. Retain a matched pre-upgrade backup. Stop observation, close Workflow, verify backup copies, then upgrade Workflow readers and UI together. Older builds ignore the new settings. Preserve them on rollback. Do not mix unrelated site histories.

## Integration coverage

Reviewed the root inventory and app guides at c3a6973. This is a contract-level audit. Only the four owner paths ran through the new observer. Existing integration tests are separate.

| Application | Scope and remaining dependency |
| --- | --- |
| Sales | Orders reach Desk through existing handoff. No independent Sales freshness cursor. |
| Production Demand Desk | Observed. Order revisions, changes, gaps and scale tested. |
| Purchasing Manager | Observed. Reservation remains a separate approval. |
| Shipping and Receiving | Observed. Delivery confirmation remains owner evidence. |
| Accounting | Ledger outbox observed. Books and reviewed invoice files require separate reconciliation. |
| Operations | Full reader and discrepancy reporting remain independent. |
| Workflow | Hosts observer. Existing checkpoints and approvals unchanged. |
| Maintenance | Existing equipment evidence only. No observer cursor. |
| Payroll | No payroll observation or approval. Runtime unverified. |
| Continuing Education and Training | Existing qualification checks only. No new cursor. |
| Employee Portal | Task handoffs do not certify upstream freshness. |
| Compliance and Safety | No owner contract in the four feeds. |
| Product Support | Existing downstream order references only. |
| Central Storage Backup | Verify installed backup coverage separately. |

## Reproduce

Use Node 24 from apps/Workflow and unset live site configuration. Set CENTRAL_BACKUP_ON_START=0 for synthetic servers.

    node --test --test-isolation=none test/observer.test.mjs test/fabric.test.mjs test/sync-capacity.test.mjs
    node scripts/observer-bench.mjs --smoke smoke.html
    node scripts/observer-bench.mjs --million acceptance.html

Use new output paths. The large run can consume over a gigabyte of temporary storage and substantial RAM. Measurements cover generated local files, four publishers, distinct additional demand IDs in 1,000-row batches, 78 seed events and one appended revision. The observer and full reader agree on event counts. The full reader materializes all events while the observer retains evidence indexes. The benchmark drains without scheduler sleeps. CPU is process time, peak RSS is cumulative, growth uses SQLite page counts, writes count changed rows. File metadata, manifest scans and index size still grow with history. The interactive year simulation and SQLite replay are independent from recorded timings.

## Release gates

- VERIFIED locally on synthetic files: bounded incremental observation, no idle row writes, revalidation, duplicate rejection, failure isolation, rollback, restored cursor and replay.
- PARTIALLY VERIFIED: manager controls, readiness and Ask BARTA, single-writer continuity, existing business integration. Check CI for actual platforms and skips.
- NOT IMPLEMENTED in this change: streaming invoice staging, cross-owner transaction coordination, selective business projection updates, complete 25-step workflow, relationship map and automated all-app recovery.
- BLOCKED from production: prove sustained load, independent end-to-end reconciliation, verified multi-app restore, real platform coverage and a storage budget. Preserve human approval throughout.

## Fair revalidation and storage review

**Review candidate. Production HOLD.** A successful visit now records its order in
the existing protected file metadata. Time and changed stamps still determine
eligibility. The oldest eligible visit wins, including across equal timestamps or
a backward clock step. Legacy entries come first, ordered by check time and then
filename. No journal rewrite, seed deletion or schema migration is required.

When both kinds of work are available, the existing persisted rechecked flag
alternates an audit with an append. At the start of each group of new files,
the cursor freezes the highest sequence visible per record type. Later
arrivals cannot overtake the group. The reader still enforces contiguous
numbering, batch framing, revision continuity and stable manifest metadata.
This can change the order of new journal entries across record types under
concurrent arrivals. No prior receipt changes. Do not compare receipt chains
from different publication schedules as though they proved content equality.

For a continuously eligible file among N previously accepted files, at most
N−1 older files can win first. Every successful visit moves behind that file.
Newly accepted files also go to the back. With both queues busy, allow at most
2N successful publisher turns. A visible new file waits at most the remaining
current group plus its position in the next finite group, in append turns.
These bounds assume a valid stable publication, available storage, a continuing
authorized observer and successful turns for this feed. Failures, quarantine,
stopped timers and out-of-budget manifests suspend progress. Reopening the
Board preserves per-feed order. The outer timer starts off and restarts its
module rotation with Desk. Do not repeatedly stop it mid-rotation.

At the fastest nominal 20 seconds per publisher, an hour fits at most 180
visits, or 90 audit turns when both queues stay busy, before I/O. Eligibility
after one hour is not a one-hour verification guarantee. Monitor distinct
coverage, oldest check and pending counts separately. A backlog can grow even
with fair scheduling. Manifest and cursor work remain linear in file count.

From apps/Workflow on Node 24, in an isolated fictional home, run

    node --test --test-isolation=none test/observer.test.mjs test/observer-fairness.test.mjs test/fabric.test.mjs test/sync-capacity.test.mjs
    node scripts/observer-stress.mjs
    node scripts/observer-bench.mjs --million

The stress script warms 214 Desk batches at one timestamp, makes all due,
then advances a simulated clock by 20 seconds per Desk turn. Its second run
adds one file before each turn and reopens the Board six times. Drain happens
with publication and time frozen. Inspect the JSON before and after drain.
The million-ID run is separate. Use fresh temporary storage outside any site.

Keep legacy per-ID starting revisions. In newer histories, a protected
startsAtOne flag only substitutes for seeds when every ID began at one.
Mixed batches still require all seeds. Current heads, proofs, receipts and
publisher history are essential. Fresh database savings do not shrink old
databases. Never prune settings or change evidence to meet a size target.

Before a future rollout, stop observation and preserve a matched backup of
Board and outboxes. On rollback use the matched pre-change version and verified
backup in isolation, retain later evidence separately and reconcile all later
publications. An older writer can drop scheduling metadata. Avoid alternating
writers. Manual approval always requires fresh full verification. No observer
result establishes authority or production readiness.

## Phase 7Z-B candidate • production HOLD

The authorized timer now runs a cooperative slice per publisher. Each slice
attempts up to four batches within 20,000 rows and 16 MiB. The default
50 ms budget stops additional starts. It cannot preempt synchronous work.
The slice API accepts smaller batch counts and larger record or byte caps.
Manual inspection remains one tick. Backlogs select the existing 5-second
delay. Under load each batch still gets a fresh manifest and metadata scan.
Between commits the event loop can service UI requests and check authority.
Stopping invalidates scheduled continuations. Reopen defaults off.

New feeds lazily create observer_heads on the first committed batch. Its
WITHOUT ROWID primary key is the full binary SHA-256 of the site-qualified
revision key. The integer head and original full proof digest are stored
together. Legacy feeds stay in settings. No old heads or seeds are deleted.
There is no automatic conversion. Older storage code rejects the new table.
Keep the Board file together with its publisher set and a verified pre-change
backup. A rollback must preserve later history separately for reconciliation.
No approval paths change. Run tests in a disposable copy before review.

## Phase 7Z-C review candidate

For a bounded cooperative slice the Operations reader and Workflow mirror
retain one manifest index per private token. Reuse requires the same site,
directory, manifest identity and byte-for-byte content. Each turn still
checks directory membership, all file stamps and sizes. The size and stamp
now use a single lstat. Payload verification and post-read checks are unchanged.
A changed manifest forces full parsing. A failed visit ends the slice.
Manual inspection has no token. No persistent manifest cache is trusted.

The observer keeps at most one decoded cursor per publisher, keyed by exact
settings bytes. Rollback or external changes force a new proof check. A
successful visit preserves per-batch atomicity. Old histories stay intact.
The number of matched unique entries must equal the archived file count.
Fresh approvals continue to require an independent full snapshot.
Run test/observer-fairness.test.mjs with the observer, sync-capacity and
fabric tests and run scripts/operations-smoke.mjs against matching Operations.
Keep production on HOLD. Do not mix older writers with the new Board format.

## Phase 7Z-D • timer and responsiveness

The authorized recurring timer starts eligible work at 55 minutes to allow
five minutes for contention. Manual checks retain the hourly threshold.
Status reports the age of the oldest recorded check as within, approaching,
due or unknown. These signals cannot attest to current business truth.
A later visit can still miss an hour. Check the deployment-specific service
rate, oldest age and pending count independently. No files expire.

Each successful timer batch saves the publisher ID with its cursor so a new
timer can resume rotation after the last committed publisher. Idle visits
write nothing. Progress requires recurring successful visits to each feed.
The timer remains stopped after restart until an authorized human starts it.
The slice gives I/O a second event-loop turn after 8 ms of elapsed work.
The soft 50 ms budget cannot interrupt an atomic batch. A batch is the
smallest resumable unit. The next turn independently reopens the source.
Validated path components are reused within the private manifest index.
The settings proof covers exactly the same bytes as before.
Production HOLD remains mandatory. Approval requires fresh full verification.

## Phase 7Z-E • isolated review

Normal startup is unchanged. A host can opt into the experimental controller
through the fourth argument of observer.start after independent permission
checks. Supply an options object with minDelay (1000 to 5000 milliseconds),
maxBatches (1 to 4), maxMs (1 to 50), arrivals (nonnegative hourly file
rate for the busiest publisher), and an optional interactive callback.
Without the options object the 7Z-D timer cadence remains in effect. The
product UI does not enable this policy. Restart still requires authorization.

The controller uses process CPU, free system memory, late timer callbacks,
measured cost per file, history size, waiting work and age. Under pressure
it limits service to one batch, and it requires four stable observations
before relaxing the limit. It uses an eight-turn cooldown for faster
polling. At least 560 files plus forecast intake or an approaching check
can request a faster cadence. The host must authorize the resource budget.
The capacity hint uses one average cost and a five-minute lead. The most
recent hint is available under status().policy. Stale hints, policy states
and an apparent healthy queue are never authority for a business decision.

The reader retains at most one checked index per feed for a running observer.
A turn still compares the complete manifest bytes, checks source identity,
directory membership, stamps and lengths and validates the selected bytes.
No cache entry grants permission. All history remains recheckable, the 4 MiB
manifest limit stands and approval always requires a new independent snapshot.
No automatic conversion or retention change is included. Keep production HOLD.

From an isolated Workflow folder, run node scripts/archive-trial.mjs for the
fictional, versioned compression and rollback experiment. The archive trial
never reads a configured site. Run node scripts/window-trial.mjs adaptive
to replay a three-hour simulated service window with synthetic resource inputs.

## 7Z-F isolated review

Keep one journal sequence per admitted file. Refuse a count mismatch before
advancement. Track the earliest and next-earliest checks during membership
validation so replacing the oldest timestamp needs no extra file traversal.
No stored format or permission change. Both readers retain exact stamps.

An optional synchronous responseMs callback on the fourth start argument
reports a recent local read latency in milliseconds. At 50 ms limit interactive
work to at most two files within a soft 20 ms budget. At 150 ms use one
operation until four healthy samples. Omit this option if no measurements
exist. No production caller enables it here. No scheduler state authorizes
a decision. Require independent verification and keep production HOLD.

## Phase 7Z-G · isolated performance review

A slice yields across consecutive publishers after a long synchronous tick.
Authorization is checked again after yielding. Membership, fresh stamps and
independent approval reads remain mandatory. Outstanding work reduces the
advisory reserve and can overlap due files. Never use estimates as evidence.

GET /api/state may reuse one serialized task array per exclusive Board,
up to 4 MiB, while SQLite change counters and schema versions still match.
Time-triggered repeats still run. Transactional reads bypass reuse. Explicit
refresh rebuilds the task array. Session, roles, paperwork and approvals stay
outside the view. Do not use this projection as an authorization source or
replace independent reconciliation. No schema migration. Production HOLD.

## Phase 7Z-H • conditional display transfer

For a lab session open the local Workflow URL with #compact-reads appended.
The default page continues requesting complete responses.
GET /api/state accepts the optional X-Workflow-Tasks header. Use initial
for a full response and then the last returned value within the current
signed-in page. A matching tag omits the tasks and sales arrays and marks
both unchanged. All other fields still come from the current authenticated
request. Missing tags, changed content, a new session, an explicit refresh
or exceeding the 4 MiB combined projection budget return the full arrays.
This preserves the legacy client and the server's existing five-second
record cache. An older server always returns full arrays.

Keep these arrays in page memory only. Never treat a tag as an approval,
freshness receipt or permission. Independent full verification, review
authority and all publisher formats stay unchanged. No migration. HOLD.

### 7Z-I isolated display experiment
Workflow holds one immutable serialized sales array per Board up to 4 MiB.
Combined task and sales responses above the existing limit use full transfer.
Display hints remain opt-in with #compact-reads. They never authorize actions.
Normal state reads still rebuild synchronously on cache expiry. Manual refresh
and approval verification retain independent source reads. Pagination limits
DOM work only. All matching rows remain available to CSV export. A refreshed
snapshot may reorder rows. Recheck before acting. No schema or publisher change.
Production HOLD. Human review required.
