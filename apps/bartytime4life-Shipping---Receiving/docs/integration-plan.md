# Integration plan

Status: December 23, 2026. Everything in this plan is built and merged, steps 0 to 5. The separate repositories it names are gone since December 28, 2026. Each app is now a folder under [`apps/`](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps).

This is the plan that the app was built from, written on December 22, 2026 from the code of the three sister apps listed under [Sources](#sources). It's kept for its reasons. To learn how things work today, read [How it works](how-it-works.md) and [The suite](suite.md).

Three more apps have joined since: Sales, Operations and Workflow. They read the shared folder and nothing in this plan changed for them. Sales sends its orders to the desk, which shares them as described here. “Ledger” is the product name of the Accounting app.

## Summary

Shipping & Receiving joins as a fourth module, `shipping`, in the shared contract the other three already use (`docs/alignment/`). It records what happens at the dock: goods arriving and goods leaving. The other apps keep the records they own today.

```text
Purchasing Manager ── orders, items, stock ──▶ Shipping ── arrivals, shipments ──▶ Purchasing Manager
Production Demand Desk ── sales to ship ─────▶ Shipping ── shipments ────────────▶ Production Demand Desk
Accounting (Ledger) ── customers ────────────▶ Shipping ── shipments ────────────▶ Accounting (Ledger)
```

Apps exchange append-only files in one shared folder. No app opens another's database.

## What exists today

| App | Shares | Reads | Missing for shipping |
| --- | --- | --- | --- |
| Purchasing Manager | Vendors, items, stock by bin, requisitions, purchase orders, receipts | Desk material requirements | A reader for arrivals and shipments |
| Production Demand Desk | Sales and forecasts (`DS-`), material requirements (`MR-`) | Purchasing items, stock and orders | Customer, price and ship-to on a sale. A reader for shipments |
| Accounting (Ledger) | Nothing | Purchasing vendors and orders, to enter bills | A writer. Permanent customer numbers. A link from an invoice to a shipment |

Three facts in the code shape this plan:

1. **Purchasing already owns receipts.** Its Receiving screen posts the `GR-` receipt, stock, lots, serials and the order's received quantity together. Ledger bills from that received quantity.
2. **Readers accept only contract versions 0.2.x.** Ledger refuses files marked 0.3.0, and so does the desk's reader. They also refuse status values they don't know. The contract change must be 0.2.1 and must only add.
3. **Finished goods stock stays in the desk.** Fulfilling a sale there also reduces finished stock. Purchased items are held in Purchasing.

## Who owns what

| Record | Owner | Change |
| --- | --- | --- |
| Purchase order, item, vendor, stock, receipt (`GR-`) | Purchasing | None |
| Sale to ship (`DS-`) | Desk | Adds optional customer, price and ship-to |
| Customer (`CUS-`) | Ledger | New. Ledger already keeps the names and addresses |
| Arrival (`AV-`) | Shipping | New. What reached the dock, before it is posted to stock |
| Shipment (`SH-`) | Shipping | New. What left, for whom, by which carrier |
| Customer invoice | Ledger | Stays inside Ledger, with a link to the shipment |

### Decided: Purchasing posts receipts

- **Chosen: Purchasing keeps the receipt.** Shipping records an arrival, and Purchasing turns it into a `GR-` receipt. Stock, lot and serial rules stay in one place, and Ledger's billing keeps working.
- **Not chosen: Shipping takes over receipts.** One fewer step on the dock, but stock and lot handling must be rebuilt, and Ledger and the desk must change where they read received quantities.

## How the work flows

### Receiving a purchase

1. Shipping lists open orders from Purchasing: `issued`, `in_transit` and `partially_received`.
2. The receiver picks the order and enters carrier, tracking number, quantities, damage, and lots or serials.
3. Shipping publishes the arrival as `AV-0001`.
4. Purchasing shows it under Receiving. A receiver confirms the bin and posts the receipt, which stores the arrival number.
5. Shipping reads that receipt and marks the arrival posted. Ledger then shows the order as ready to bill, as it does now.

An arrival number can be posted once. Purchasing refuses a second receipt for it.

### Shipping a sale

1. Shipping lists `confirmed` sales from the desk.
2. The shipper picks, packs, and enters carrier, tracking number and quantities. Partial shipments are allowed.
3. Marking it shipped publishes `SH-0001`, with the `DS-` number on each line.
4. The desk raises the sale's fulfilled quantity and reduces finished stock.
5. Ledger offers a draft customer invoice for the shipped units. A person checks and posts it.

**One stock reduction per line.** The shipment line names the app that holds the item's stock. The desk handles finished goods. Purchasing handles purchased items, for example vendor returns. The other app ignores that line. The desk sells only finished goods, so every line in step 4 says `desk`, and Purchasing reads shipments with vendor returns since step 5.

### Freight and returns

- **Carrier software (optional):** UPS WorldShip and FedEx Ship Manager can print the labels. They exchange files with Shipping only, so the shared rules don't change. See [carriers.md](carriers.md).
- **Freight bills:** the carrier is a vendor, so its bill is entered in Ledger. The `SH-` or `AV-` number goes on it as a reference.
- **Customer returns:** Shipping records an arrival of kind `customer_return` that names the shipment. The desk records the return. Ledger issues any credit.
- **Vendor returns:** Shipping records a shipment of kind `vendor_return`. Purchasing removes the stock.

## Contract changes (versions 0.2.1 and 0.2.2)

Version 0.2.1 added the table below. Version 0.2.2 made Ledger a reader of `demand_signal`, for prices, and added the optional fields from `description` on.

| File | Addition |
| --- | --- |
| `ownership.json` | Module `shipping`. Records `arrival`, `shipment` and `customer`. Shipping becomes a reader of `demand_signal`, `item`, `stock_balance`, `vendor`, `purchase_order` and `receipt` |
| `ids.json` | `AV` and `SH` issued by shipping, `CUS` issued by ledger |
| `statuses.json` | `arrival`: `recorded`, `cancelled`. `shipment`: `draft`, `packed`, `shipped`, `delivered`, `cancelled`. `customer`: `active`, `inactive` |
| `records.json` | The fields below |
| `data-root.md` | `shipping/`, `outbox/shipping/`, `snapshots/shipping/` and the setting `SHIPPING_DATA_ROOT` |
| `roles.json`, `glossary.md` | A `shipper` role, and definitions of arrival, shipment and customer |
| `reconciliation.json` | The four checks under step 5 |
| `README.md`, `outbox.md` | Four modules and repositories instead of three |

| Record | Fields, besides `id`, `status`, `updated_at`, `updated_by` |
| --- | --- |
| `arrival` | `kind`, `purchase_order`, `shipment`, `arrived_date`, `carrier`, `tracking`, `lines` |
| `arrival_line` | `line`, `po_line`, `item`, `qty`, `damaged_qty`, `lot`, `serials` |
| `shipment` | `kind`, `customer`, `vendor`, `ship_to`, `shipped_date`, `carrier`, `tracking`, `lines` |
| `shipment_line` | `line`, `demand_signal`, `item`, `qty`, `stock_module` |
| `customer` | `name`, `address`, `terms_days` |
| `demand_signal`, optional | `customer`, `price`, `currency`, `ship_to`, `order_reference`, `description`, `fulfilled_qty`, `shipments` |
| `shipment_line`, optional | `description` |
| `receipt`, optional | `arrival` |

Two details to keep:

- Arrivals have no `posted` status. Shipping works that out from the matching receipt, so each fact has one owner.
- The desk stores one sale per product. `order_reference` groups the lines of one customer order into one shipment.

`ship_to` puts customer addresses in the shared folder. Limit the folder to the accounts that run the apps, and exclude it from public or synced locations.

## Build order

Each step is its own set of pull requests and leaves every app working if the next step never happens.

| Step | Repositories | Work | Done when |
| --- | --- | --- | --- |
| 0. Starting point (done) | Shipping | Start the app in Node | It runs and has tests |
| 1. Contract (done) | All four | Publish 0.2.1 with new checksums. One pull request in each repository | The `set` checksum matches in all four, and Ledger and the desk still read Purchasing files |
| 2. Foundation (done) | Shipping | Shared folder setting, `site.json` checks, outbox writer and reader | It passes `data-root.cases.json`, and refuses altered, missing and out-of-order files |
| 3. Receiving (done) | Shipping, Purchasing | Arrival screen. Purchasing reads arrivals and posts receipts from them | A partial delivery reaches stock once, and Ledger shows it ready to bill |
| 4. Outbound (done) | Desk, Shipping, Ledger. Purchasing takes the contract only | Customer numbers, sale details, shipment screen, shipment readers, draft invoices | One sale ships in two parts, stock falls once for each, and two correct invoices are drafted |
| 5. Checks and returns (done) | All four | Returns, plus the checks below | Each check finds a planted error |

Receiving comes first. Purchasing already publishes everything Shipping needs for it, while outbound needs changes in all four apps.

Within step 4, the order is: Ledger publishes customers, the desk adds sale details, Shipping publishes shipments, then the desk and Ledger read them.

How the open points of step 4 were settled:

- `fulfilled_qty` and `shipments` in a sale say what the desk already counted, so Shipping never offers the same units twice.
- The desk takes stock from the one location that holds enough. If several do, or none, a person chooses.
- Shipping more than was sold is refused. The sale is changed in the desk first.
- Cancelling a shipment that left is a correction. The desk puts the units back, and Ledger says which invoice to void.
- Sharing customers is a separate choice in Ledger, because it puts names and addresses in the shared folder.

New checks for step 5, using the next free numbers in `reconciliation.json`:

| Check | Finds |
| --- | --- |
| R15 | An arrival with no receipt after the allowed days |
| R16 | A receipt whose quantity differs from its arrival |
| R17 | A shipment with no customer invoice after the allowed days |
| R18 | More units shipped than sold |

How step 5 was settled:

- Both returns start from what was recorded: a customer return from its shipment, a vendor return from its arrival.
- A person in the desk says whether returned units are refunded or still owed. Damaged units stay out of stock.
- Purchasing asks which units to take out, because damaged ones may never have gone in. The order keeps its received quantity.
- Ledger works out what to credit from what was shipped, returned and invoiced.
- Each check runs where its data already is: R15, R16 and R18 in Shipping, R17 in Ledger. They run whenever the page is read, not only at night. A person can close one with a reason, and it opens again if its figures change.
- Version 0.2.3 adds optional fields only: `returns` on a demand signal, `demand_signal` and `description` on arrival lines, `arrival` on a shipment, and `purchase_order`, `po_line`, `lot` and `serials` on shipment lines.

## What Shipping must do

- Keep its own database, in `<data root>/shipping/`, on the computer's own disk.
- Publish only to `outbox/shipping/`, and record each batch in the same transaction as the change.
- Read the other three outboxes and never write to them.
- Match by ID, never by name. Use whole quantities, whole cents, and dates in the site's time zone.
- Keep working when another app's files are missing or refused: show the last good data and say why.
- Use port 4340. Purchasing uses 4320, the desk 4387 and Ledger 8766.
- Never post stock, an invoice or a payment.

A receipt that carries an `arrival` number is matched without help. One posted without it can be matched by hand.

## Risks

| Risk | Handling |
| --- | --- |
| The same delivery is entered in Shipping and in Purchasing's Receiving screen | Purchasing warns when an open arrival exists for that order |
| Goods arrive for an order Purchasing can't share, such as one with a fractional quantity | Receive it in Purchasing directly, as today |
| A sale has no customer | Shipping asks for one when Ledger shares its customers, or takes “Not in this list” for a buyer Ledger doesn't have. Otherwise it ships without one. Register sales already fulfilled never appear |
| An older database is restored | Restore that app's outbox folder from the same time, as Purchasing already requires |
| Cost of goods sold is not posted on shipment | Out of scope here. Agree the method with the accountant before automating it |

## Sources

Read on December 22, 2026, on each default branch:

- `bartytime4life/purchasing-manager` at `cb34357`
- `bartytime4life/Accounting` at `7be4c58`
- `bartytime4life/production-demand-desk` at `9942f5b`

The contract, version 0.2.0, is identical in all three.
