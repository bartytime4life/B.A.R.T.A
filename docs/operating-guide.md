# Running a review

## Site setup

The four publishers must describe the same business and use the same site identifier, USD and time zone. A folder with an unrelated site's outboxes will not produce a usable review. Do not point a running app at a new, empty data folder. Back up and migrate each source with its own instructions first.

1. Pick an existing local absolute folder outside synced storage. Confirm its [site.json](alignment/data-root.md) with the site owner. Keep the folder and exports restricted to trusted staff because published records include business data.
2. In [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager#readme), check **Settings** for export errors and confirm it uses `PURCHASING_DATA_ROOT`. Purchasing demo workspaces do not publish.
3. In [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk#readme), use `DESK_DATA_ROOT`. Check the planning Monday and site settings. Enable **Export files** for one desk.
4. [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving#readme) uses `SHIPPING_DATA_ROOT`. Look for an arrival in Shipping before looking for its posted receipt in Purchasing. A manual match may only exist inside Shipping.
5. Use the [online edition of Ledger](https://github.com/bartytime4life/Accounting#readme) and `LEDGER_DATA_ROOT`. Link the correct company in **Settings → Purchasing Manager**. Vendor bill sharing covers bills for shared orders. The optional customer export is unnecessary for this review. Leave it off unless the site has a separate reason to share customer data.
6. Set `OPERATIONS_DATA_ROOT` to that same folder. Launch Operations and check **Checks & feeds** for the expected record types. If a port is taken use `node server.mjs --port 4352` and open the address printed by the server.

Without changing any producer, you can test with a separate read-only copy of `site.json` and the four complete `outbox/<module>` directories. Include manifests and every batch. No database or attachment is needed.

## Reading the results

- **Verified** means the reader accepted a module's manifest and batches. An empty manifest is possible. **No feed** means no data was available. **Rejected** means a feed failed verification. A dash represents unavailable evidence. A numeric zero is measured within the shared records.
- **Checked** means the check ran with its required inputs. **Partial** identifies a limit, such as an unpublished manual link. **Unavailable** means a required input or exchange field is absent. Always inspect coverage before interpreting an empty queue.
- A review is a snapshot. Refresh after correcting a source record. Operations has no dismiss or approval action. An item disappearing during a feed outage does not establish resolution. Retain prior reports and verify the corrective record in the owning app.
- Open needs use the planner's current, already-netted requirement. Forecasts and sales never get added together. Inbound progress uses purchase order cumulative receipts. **Posted** in an order detail is a separate total of linked receipt lines. A difference can reflect older unpublished receipts.
- Vendor balances use integer cents and subtract paid and credited amounts once per current bill. Draft and void bills are excluded. Unknown or inconsistent payment evidence suppresses the aggregate. Disputed balances are included. This figure is only for published bills.
- Outbound **Remaining** is the sale quantity less Desk fulfillment, departures still awaiting Desk confirmation, and packed units. The projection is withheld if counted shipment IDs and current shipment status disagree, or if fulfillment fields are missing. Verify before acting in Shipping.

## What each check can establish

| Rule | Evidence and interpretation |
| --- | --- |
| R01–R03 | Missing requirement link or explicit non-production mark, open need past its release date without a current request, or a quantity revision after a published purchasing commitment. A quantity difference alone does not establish a change. |
| R04 | Closed order quantity compared with cumulative received units and available posted lines. A deliberate short closure may be valid. |
| R05–R06 | Posted receipt over 10 days old without a linked bill, or a published bill without a known order. Additional freight on a linked bill is allowed. |
| R07 | Cumulative billed quantity above ordered or received units, missing lines, vendor or order state conflicts. Partial bills are allowed. Unit price variance is flagged when it exceeds **both** 1% and $5, an explicit interpretation of the two contract thresholds. |
| R08, R14 | Requires payment or actor evidence for payment checks. Compares gross payments and current bill state, and surfaces possible requester conflicts. Explicit sole-operator flags are reported independently. Actor IDs spanning apps need human confirmation. |
| R09–R11 | Known catalogs, conflicting identifiers or units, and file integrity. Wrong site currency rejects a feed during import. Finished goods from Desk need not be purchased parts. |
| R12, R13, R17 | Unavailable until payables control totals, inventory valuation and customer invoices are published with comparable dates and references. |
| R15–R16 | Purchase arrival over two days old without a shared posted receipt link, or different gross quantities grouped by order, line and item. Check recorded damage before reposting. |
| R18 | Shipped and delivered units above demand for the matching item. Packed and cancelled shipments do not count as dispatched. |
| OPS01 | Operations also flags a currently cancelled sale shipment with an earlier shipped or delivered revision. Open the shipment, review the prior quantities and look up any invoice, credit or reversal in Ledger. Packed-only cancellations are excluded. |

OPS01 is a local reminder. It cannot tell whether a customer was billed or credited. It stays visible while the published history shows a cancelled departure, even after the billing review. Keep the outcome in Ledger. R17 remains unavailable. See the [tested example](verification.md).

## Integrity and recovery

Operations reads each feed independently. It checks the module, owner, site, batch sequence, exact bytes, SHA-256, row count, revision sequence, record shape and applicable numeric fields. It ignores `.partial` files. An invalid module contributes no records to the review. A producer can briefly be between a file rename and a manifest update. Refresh after publication finishes. If the problem persists, compare the source application's notices and restore its original matching set through the owner. Never hand-edit a manifest to make a check pass.

The input digest fingerprints the site ID, site date, feed summaries and accepted events in reader order. It is reproducible for the same input. It is not a signature or proof of completeness. A producer defect, omitted business record or coordinated change to data and manifest can still escape detection. The four publishers do not share a single transaction. This version rereads the entire history into memory on each refresh and is intended for small sites.

The browser export and optional schedule omit detailed record histories and order and dispatch tables. The command-line report contains operational detail. All should remain private. `--watch` saves summary JSON using a date and input digest under `reconcile` without replacing an existing snapshot. It needs a filesystem supporting hard links. The running process checks each minute, catches up on a start after 02:00 and runs after the spring clock change if 02:00 is skipped. It does not install a service. Archive old reports per site retention rules. A CLI report returns exit code 2 for rejected feeds and 1 for configuration or runtime errors. Review missing feeds and findings in the report even after exit code 0.

## Compatibility evidence

Operations uses the [0.2.2 contract](alignment/CHECKSUMS.json). Its file set matches [Shipping #2](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/2), [Demand Desk #19](https://github.com/bartytime4life/production-demand-desk/pull/19), [Ledger #41](https://github.com/bartytime4life/Accounting/pull/41) and [Purchasing #16](https://github.com/bartytime4life/purchasing-manager/pull/16). Older 0.2.0 and 0.2.1 records are still supported. The inbound and bill flows use [Shipping #1](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/1), [Ledger #40](https://github.com/bartytime4life/Accounting/pull/40) and [Purchasing #15](https://github.com/bartytime4life/purchasing-manager/pull/15).

The test suite uses synthetic data. Run `npm test` and `npm run preview`. To check a new producer version, compare its alignment checksum set, replay non-sensitive test outboxes, then inspect all four feed states and record revisions. Keep generated exports outside source control.
