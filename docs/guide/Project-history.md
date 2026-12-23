# Project history

[Field guide](Home.md) / Engineering · [Verification record](../verification.md)

This review covers the 35 commits from [initialization](https://github.com/bartytime4life/Operations/commit/3b4ba15) through [the site settings merge](https://github.com/bartytime4life/Operations/commit/76c2ddf), December 22–23, 2026. It describes changes in the repository. Test fixtures establish sample behavior, not the condition of any customer installation.

## How the review developed

| Milestone | Decision and consequence | Evidence |
| --- | --- | --- |
| First four publishers | Use file snapshots to trace orders and shipments locally. Keep approvals and writes in the owning apps | [Initial implementation](https://github.com/bartytime4life/Operations/commit/599700c) |
| Browser coverage | Test desktop, tablet and touch layouts. Keep cancelled departures visible to the billing reviewer | [Five sizes](https://github.com/bartytime4life/Operations/commit/703fe63) · [Cancellation replay](https://github.com/bartytime4life/Operations/commit/8e84d2a) |
| Returns | Follow customer and vendor movements. A cancelled return can leave a credit that still requires review | [PR 1](https://github.com/bartytime4life/Operations/pull/1) |
| Sales trace | Retain the Sales order identity through Desk, related needs, purchases, shipment and published billing evidence | [PR 2](https://github.com/bartytime4life/Operations/pull/2) |
| Pickup decisions | A sale changed after packing can make a remaining quantity misleading. Withhold an unsupported answer and surface the conflict | [PR 3](https://github.com/bartytime4life/Operations/pull/3) |
| Payment evidence | Link payments to bills and disclose that approval identity cannot be established from the published evidence | [PR 4](https://github.com/bartytime4life/Operations/pull/4) |
| Corrections | Keep voids searchable separately from current balances. Flag inconsistent bill and payment snapshots | [PR 5](https://github.com/bartytime4life/Operations/pull/5) |
| Windows lifecycle | Install or reuse Central, provision runtimes and coordinate safe restarts across the suite | [Backup setup](https://github.com/bartytime4life/Operations/commit/325afb3) · [Restart](https://github.com/bartytime4life/Operations/commit/de66698) |
| Draft continuity | Add local persistence, optional Drive recovery, online verification, retry notices and per-computer histories | [Local drafts](https://github.com/bartytime4life/Operations/commit/4fb421a) · [Verification](https://github.com/bartytime4life/Operations/commit/bf016fe) · [History](https://github.com/bartytime4life/Operations/commit/29af805) |
| Multiple sites | Use the report's actual site identifier to separate drafts. Add a local path option independent of other applications | [PR 6](https://github.com/bartytime4life/Operations/pull/6) · [Companion backup change](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/1) |

## What a refresh does

1. [Server](../../server.mjs) selects the local root or explicit demo. A running process refuses a different site ID until restart.
2. [Reader](../../src/reader.mjs) checks the site, source manifests, batch sizes and SHA-256 hashes, then validates published revisions. An invalid publisher loses coverage without making the other feeds unusable.
3. [Report builder](../../src/report.mjs) uses the current records and history to assemble the review. It groups sales, derives purchase lines, counts open needs, computes balances and carries check coverage alongside the findings.
4. [Dashboard](../../public/app.js) renders the local report. [Watch mode](../../src/watch.mjs) can save a smaller summary. The report endpoint can contain operational history. Keep it local.

## Lessons worth preserving

**Data arriving out of order matters.** In one payment exercise, a bill revision became visible before the payment change. The intermediate read raised a temporary reminder. The later Ledger build published the pair together. Both builds agreed at the completed checkpoints. See [payment verification](../verification.md).

**A cancellation is a new fact.** Deleting the original from the review would hide why an invoice might still exist. That is why dispatch history and payment corrections remain navigable.

**Availability is part of the answer.** An unavailable payment approver, customer invoice or comparison field cannot be treated as a successful check. See the [rule matrix](../operating-guide.md).

## Maintain the evidence

Run `npm test` for the synthetic reader, UI and HTTP tests. With Chrome installed, run `npm ci --ignore-scripts` and `npm run guide` to rebuild both previews, run five layouts and refresh the fictional figures, screenshots and PDF. Review changes at phone and desktop widths. Use `npm run wiki` to check the guide and stage wiki pages locally.

Keep the [proposed alignment 0.2.3 contract](../alignment/README.md) synchronized with its owners. Replay producer changes against non-sensitive fixtures. If `src` or `docs/alignment` changes, update the copy in [Workflow](https://github.com/bartytime4life/Workflow) and run its tests. Never commit real outboxes, screenshots of live records or exports.
