# How the apps share data

The apps never open each other's databases. Four of them publish files to one folder, and the others read those files. Everything else travels as one small task, or as a file that a person moves.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/data-flow-dark.svg">
  <img alt="Which app publishes what, and who reads it. Demand Desk, Purchasing, Shipping and Accounting each publish their own records to the shared folder. Sales, Operations, Workflow and Product Support read them." src="images/graphics/data-flow-light.svg" width="100%">
</picture>

## Four ways that records travel

| Way | Who uses it | What goes along |
| --- | --- | --- |
| **Shared site folder** | Demand Desk, Purchasing, Shipping and Accounting publish. They also read each other. Sales, Operations, Workflow and Product Support read | Orders, stock, arrivals, shipments, bills and more |
| **A sale sent to production** | Sales to Demand Desk, when someone chooses **Send to Desk** | One line for each product, with a permanent ID |
| **A task for the team** | Maintenance, Compliance & Safety, Training, Payroll, Employee Portal and Product Support to Workflow | A short title, a due date and who should do it |
| **A file you move yourself** | Employee Portal to Payroll, and Payroll to Accounting | Approved hours, then one balanced journal |

Two apps also ask Training a question. Maintenance checks whether a technician is qualified, and Compliance & Safety shows whose safety training has run out.

## Who owns what

One app writes each kind of record. If two apps disagree, this table says which one to correct.

| Owner | Records it publishes |
| --- | --- |
| **Demand Desk** | Demand signals (sales to fulfil), forecasts, production schedule, bills of materials, material requirements |
| **Purchasing** | Items, stock balances and movements, vendors, requisitions, purchase orders, receipts |
| **Shipping** | Arrivals and shipments. Returns are one or the other |
| **Accounting** | Customers, accounts, budgets, vendor invoices, match results, payments, ledger postings |

An owner in Accounting decides what it shares. Customers and bills are off until then. The full list, with every reader, is [`ownership.json`](../apps/Operations/docs/alignment/ownership.json).

## Inside the shared folder

```text
<site folder>/
  site.json       the business: ID, name, currency, time zone
  outbox/         one folder for each publishing app
    desk/  purchasing/  shipping/  ledger/
  snapshots/      each app's own daily copies
```

- **One batch, one file.** For example `purchasing.purchase_order.000042.jsonl`: plain text, one record on each line.
- **Numbers have no gaps,** so a missing file is noticed.
- **A published file never changes.** A correction is a new version in a later file.
- **A manifest** lists the size and SHA-256 fingerprint of every file. A reader refuses a file that doesn't match, imports nothing from it and says so.

```mermaid
flowchart LR
    A[An app saves a change] --> B[Writes the batch<br>under a temporary name]
    B --> C[Renames it<br>when complete]
    C --> D[Updates the manifest]
    D --> E{Reader checks<br>number, size, fingerprint}
    E -->|All match| F[Uses the newest version<br>of each record]
    E -->|Something is off| G[Uses nothing from that file<br>and reports it]
```

## Rules every app follows

- **Match by number, never by name.** `SO-` is a sales order, `PO-` a purchase order, `AV-` an arrival, `SH-` a shipment and `GR-` a receipt. A number is never used again.
- **US dollars only.** A record in another currency is refused.
- **One time zone,** taken from `site.json`.
- **Not in a synced folder.** An app refuses to start when the site folder is inside Dropbox, OneDrive or Google Drive, because syncing can damage open databases. It recognizes them by name, so it can miss a renamed one.
- **One desk.** Only one planning desk can publish for a business, and that choice is permanent.

The contract is version 0.2.3, in `docs/alignment` of six apps: Accounting, Operations, Workflow, Shipping, Demand Desk and Purchasing. All six copies were identical on December 29, 2026. Start with [its README](../apps/Operations/docs/alignment/README.md) and [the outbox format](../apps/Operations/docs/alignment/outbox.md). It still calls itself a proposal, although the apps already use it.

## Checking that the records agree

Operations has 23 checks. Eighteen (R01 to R18) come from the contract, and five (OPS01 to OPS05) cover dispatches and returns. One of them, R14, can't run in full yet, because Accounting doesn't share who approved a payment. The app shows it as **Unavailable** and never as passed. [What each check means](../apps/Operations/docs/checks.md).

## Connect the apps

On Windows, **Start > Business Suite > Connect the apps** sets up the folder for all eight apps. The [step-by-step guide](../wiki/Connect-the-Apps.md) covers it. By hand, give every app the same full path:

| App | Setting |
| --- | --- |
| Sales | `SALES_DATA_ROOT` |
| Demand Desk | `DESK_DATA_ROOT` |
| Purchasing | `PURCHASING_DATA_ROOT` |
| Shipping | `SHIPPING_DATA_ROOT` |
| Accounting | `LEDGER_DATA_ROOT` |
| Operations | `OPERATIONS_DATA_ROOT` |
| Workflow | `WORKFLOW_DATA_ROOT` |
| Product Support | `SUPPORT_DATA_ROOT` |

On Windows these must be user variables, or the daily backup won't see them. [All steps by hand](../apps/Sales/docs/companions.md).
