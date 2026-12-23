# Metrics and reports

[Field guide](Home.md) / Data reference · [Detailed check coverage](../operating-guide.md)

## Read the four totals

| Overview metric | What counts | Interpretation |
| --- | --- | --- |
| Open requirements | Open material requirement IDs | Demand Desk already nets the requirement. Adding forecasts or sales again double counts demand |
| Active orders | Distinct purchase orders with active lines | Several lines from one PO count once |
| Dock arrivals | Recorded purchase arrivals without a published posted receipt link | A manual match may exist outside the shared files |
| Open bill balance | Current published vendor bills less paid and credited amounts | Draft and void bills are excluded. Disputes remain. Missing or impossible amounts can suppress the total |

A dash means unavailable evidence. A measured zero applies only within the published scope. The balance excludes unpublished bills and cannot establish the full accounts payable control total.

## Avoid double counting

![30 sold, 6 confirmed by Desk, 4 shipped awaiting Desk, 2 packed and 18 remaining](../images/dispatch.svg)

**Dispatch** · In the sample, subtract six confirmed, four additional departures and two packed from thirty. Never subtract six again from the ten shipped. A conflicting pack or incomplete return link can suppress the estimate.

**Payments** · A $1,000 bill showing $900 paid and $100 credited has zero left due. A gross $1,000 payment can remain in the history after a refund. The current bill already accounts for it. A payment split across bills has allocations, not a new full payment per order line.

**Price checks** · R07 flags a price difference above both 1% and $5 per unit. Quantity or order conflicts can trigger the same check independently. See [the rule table](../operating-guide.md) for unavailable inputs, including payment approval identity and customer invoices.

## Choose the right output

| Output | Scope | Destination |
| --- | --- | --- |
| Overview → CSV | Current queue filters. From other views, export covers the full queue | Browser downloads |
| Export review → JSON | All findings, checks, coverage and digest without document histories | Browser downloads |
| `--report` | Detailed snapshot including record history, orders, sales, returns and dispatch | Standard output |
| `--watch` | Summary without document histories or line collections | Site's `reconcile` folder |

```sh
node server.mjs --demo --report
node server.mjs --root /srv/site-data --report
node server.mjs --root /srv/site-data --watch
node server.mjs --root /srv/site-data --watch --report
```

The last command immediately saves a summary and prints the full report, then exits. Use the third command for an ongoing server. Replace the example path with the actual absolute path. Do not paste detailed output into public issues.

**When it runs** · Watch checks immediately at startup and then once a minute. It saves when the site clock is at or after 02:00 and this process has not already saved for that date. It retries failed saves. It cannot backfill a missed date while stopped. A restart with changed evidence can create another file on the same date.

**File identity** · `operations-<date>-<digest>.json` uses a fingerprint of the site, day, feeds and events. An existing identical target is left intact. The filesystem must support hard links. Watch rejects demo data and a changed site ID. Summaries can feed Sales and Workflow. A digest does not establish that a transaction was authorized.

**Exit status** · Report mode exits with 2 if any feed is rejected. A missing feed alone can still produce exit 0. For readiness, inspect all four `feeds.*.state` values and compare record counts and freshness. A configuration failure exits with 1. [Troubleshoot a feed](Troubleshooting.md).
