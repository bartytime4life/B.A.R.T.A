# Selected receivables · review pilot

## Source audit and decision

Follow the [15-destination inventory](integration.md). Sales owns commitments, Desk owns demand, Purchasing owns purchase orders and receipts, Shipping owns shipment quantities, and Accounting owns journal allocations. Operations supplies discrepancy rules. Workflow stores manager-reviewed evidence only. No change to the existing vendor payment schema. Maintenance, Training, Compliance, Payroll, Employee Portal, Product Support, IT and Marketing have no new ledger authority. None of their costs are inferred. An amount due is neither profit nor settled cash.

A single supplier bill can span several demands. The existing Operations line calculation supplies ordered, received and billed quantities and evidence IDs. A quantity match does not resolve price, tax, return, freight or approval questions. In the demo, PO-4002 shows 48 ordered, 36 received and 42 billed. Review the six-unit excess before paying. Never add that bill to customer collections.

## Review procedure

Upgrade Workflow first. Keep a protected, tested pre-import backup of Workflow. The exporter runs separately and needs no migration. Use an isolated authorized, consistent snapshot of one USD company's books. The site argument is an operator assertion. Independently verify site, book identity, journal IDs, currency, snapshot date and shipment links before import. This is unsigned evidence. Anyone able to edit the file can change amounts. Restrict access to the snapshot and output using the operating system. Do not put either file in a public share or repository.

From Accounting, supply the database, Workflow site, a **new** private output file and the customer invoice journal IDs. Example with synthetic names only.

```sh
python src/receivables.py sample.sqlite3 sample-site reviewed.json 1 7
```

1. In Executive Command Center → Integration select the file and preview. Compare each invoice, due date, shipment line, payment allocation, reversal, credit and refund against Accounting. INV-7 denotes journal entry 7, not the printed invoice number.
2. Stage and advance only after review. The existing manager, revision and checkpoint checks apply. Re-export the entire selected set on change, including voided documents. Keep the same book. A current checkpoint describes the loaded evidence only. It cannot detect a newer ledger snapshot.
3. Investigate quantity mismatches, cancelled shipments or missing records at source. One invoice may span several shipment lines for one demand. Cross-demand invoices require allocation rules and are blocked. No estimates for missing invoices or charges. Do not combine manual v1 mappings and v2 in the same review stream. Use a separate empty test workspace for v2 when v1 is present.
4. For a correction, pause or discard queued work and undo the latest local mapping with a recorded reason. This preserves history and never reverses an Accounting entry. Before downgrading restore the matching pre-v2 Workflow backup in isolation and reconcile any intervening work. Older clients cannot interpret v2 balances.

## Contract and assumptions

USD integer cents only. The version 2 JSON contains site, currency and rows. Each row has invoice, issued, due, void journal ID or null, totalCents, links (shipment, line, units), payments (P-entry-document, cents, reversal journal ID or null) and credits (C-entry, cents, refund, refundEntry). Whole shipment units only. Active invoice balance equals gross less credits less unreversed payments plus refunds. A void has no collectible balance. Payment allocations sharing a journal ID retain their distinct document IDs. Export excludes vendor documents, customer names, account codes and references. Preserve prior evidence. Earlier payments may acquire reversal IDs and invoices may become void. No autonomous posting, background import, bank verification or tenant discovery.

The 13-week view uses the site date and seven-day intervals starting today through day 90. A scenario shifts future receipts by 0, 30 or 60 days. Past-due balances remain separate. This sensitivity calculation covers only selected invoices, excludes operating outflows and has no probability model. The disconnected demo uses two fictional invoices independent of the year replay.

Existing 8,000 revision and 100 demand limits apply. Maximum 500 selected invoices, 100 links, payments and credits each per invoice, 900,000 bytes. This is a reviewed pilot. Production needs authenticated company/site binding, coverage checks against the AR control account, lifecycle support for unapplied deposits and allocations across demands, actual cost evidence and historical collection outcomes before financial forecasting.

## Verification

Run Python unittest discovery in Accounting, then Node 24 tests, scripts/receivables-smoke.mjs, scripts/network-smoke.mjs and scripts/layouts.mjs in Workflow. Set CENTRAL_BACKUP_ON_START=0 and point SALES_SMOKE_PYTHON at a Python with Accounting dependencies. The opt-in smoke uses the Accounting test server and CLI with an aligned sample shipment ID in the Workflow fixture. It verifies transport and arithmetic, not real company identity.
