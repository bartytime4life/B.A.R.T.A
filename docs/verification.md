# Four-app verification

On December 22, 2026, the four source applications ran against a temporary site with fictional customers, stock and documents. Operations read the published files via its local report endpoint after each step. No production files or external payment services were used.

| Application and tested commit | Interface exercised |
| --- | --- |
| [Demand Desk](https://github.com/bartytime4life/production-demand-desk/commit/5aa40555b49bc65ed6dcc6137b5b9243e1f3af65) | Local HTTP server, bills of materials, stock, sales and shipment sync |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager/commit/28d8cf6fda6eeb971d912e8877fcc3c8438e0add) | Local API, distinct buyer and approver, order, receipt and bill status |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/8f83ad95d2afa664adc9e85e40f13f9f9a05f1ea) | Application store, dock receipts, shipping, cancellation and publisher |
| [Ledger](https://github.com/bartytime4life/Accounting/commit/e7360f647025792470dcacdb0001df20be2cbf09) | WSGI test client, customer, vendor bill, customer invoices and recorded payment |

The table identifies the builds that produced the saved fixture. A second run from an empty site with [Ledger #42](https://github.com/bartytime4life/Accounting/commit/8faad3b051dce244f40b70a8ef84bd4b31161071) and [Demand Desk #20](https://github.com/bartytime4life/production-demand-desk/commit/8cc8c79c8c40af7bd35e7062c0e3925a2e1aa64f) reproduced the results. The latter update changed only its tests and test runner.

## Results from the source applications

- **Inbound** — DS-0002 required 40 wheels for 20 bikes. MR-0001 led to PR-1001 and PO-1002 at $25 per wheel. Arrival AV-0001 appeared once despite a retry. GR-1003 posted 40 to stock. Purchasing refused a second receipt. Demand Desk showed the need as covered.
- **Payables** — Ledger approved VI-0001 for $1,000. It refused an excess bill. A recorded payment changed Purchasing from “To pay” to “Paid” and the published Operations balance from $1,000 to $0.
- **Outbound** — DS-0001 used 10 bikes from opening stock. SH-0001 dispatched four. Shipping refused seven when six were left. SH-0002 dispatched six. Repeated submission did not create another departure. Ledger invoiced $1,800 and $2,700 respectively and rejected a second invoice for the same units.
- **Reversal** — Cancelling SH-0002 left six units invoiced in Ledger. Operations withheld the remaining quantity while Desk still counted the departure. After sync, Desk stock and the remaining quantity both returned to six, including on repeat sync. Ledger’s four journal entries balanced. The cancellation requires billing review even when the entries balance.

The invoice amounts above were checked directly in Ledger. Its outbox does not publish customer invoices. OPS01 prompts review using the shipment history alone. It neither establishes an outstanding invoice nor initiates a credit.

## Repeat the checks

Run `npm test` with Node.js 24 or later. [The integration test](../test/integration.test.mjs) reconstructs 26 original batches with 27 revisions and 14 distinct records from [synthetic fixtures](../test/fixtures/prairie-test). It verifies original byte counts and hashes, checks intermediate dispatch states and confirms private fields stay out of the report. The captured outboxes can be replayed without installing the four producers. A replay tests Operations against these versions. Retest the producers when they change.

For the browser suite, install Google Chrome and run the commands below from the repository root.

```sh
npm ci --ignore-scripts
npm run preview
npm run test:browser
```

Chrome runs at 1440×900, 1024×768, 768×1024, 390×844 and 320×640. The two phone profiles emulate touch. Checks include navigation, queue counts and filters, order history, browser downloads, the offline sample, the captured cancellation, and the four-source order trace. Screenshots go to `dist/layouts`. CI keeps the **operations-layouts** artifact for seven days. These checks cover Operations in Chrome, without certifying physical devices or other browser engines.
