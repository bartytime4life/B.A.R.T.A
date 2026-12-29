# Accounting

<img src="../docs/images/graphics/app-accounting.svg" width="100%" alt="Accounting">

**Send invoices, enter bills and keep the books. Its own pages call it **Ledger**.**

<img src="../docs/images/screens/accounting-home.webp" width="100%" alt="Accounting home page with cash, money owed, profit and a year of income and expenses">

## What you can do

| To | Do this |
| --- | --- |
| Invoice a shipment | **Invoices → Shipments → Create invoice** |
| Enter a bill from an order | **Bills → Orders → Enter bill** |
| Credit a return | **Invoices → Shipments → Credit return** |
| Match the bank | Import the statement, then reconcile it |
| Close a month | **Journal → Close books** |

<img src="../docs/images/screens/accounting-reconcile.webp" width="100%" alt="Matching a bank statement against the books">

<img src="../docs/images/screens/accounting-income.webp" width="100%" alt="The income statement with a chart of revenue, expenses and net income by month">

## Follow a financial figure

On **Income statement**, set Columns to **Total** and choose **Net income** or **Net loss**. Each entry shows its effect in the selected period. Expand **Linked records** to see related documents across all dates. A payment allocation shows the portion for one document. Do not add it to revenue again.

In **Journal**, choose **All dates**. Search for a shipment, purchase order, job name or document number. Enter only a number with a hash such as `#12` for one exact journal entry. A link identifies the recorded source, without checking whether another app has changed it since.

## Good to know

> [!IMPORTANT]
> A posted entry is never erased. You void or reverse it. Look up your own sales tax rate, because the app doesn't.

- **Works with:** It reads orders from Purchasing and shipments from Shipping, once an owner turns each on under **Settings**. Payroll's journal comes in as a file.
- **Roles:** Owner, bookkeeper, accountant (read-only)

**More:** [the full guide](../apps/Accounting/docs/README.md)

## Check a posting from your phone

In Journal, expand **Check the books** to compare all-date open documents with accounts 1100 and 2000. **Show unassigned costs** includes corrections, even when they cancel. Choose **Ask B.A.R.T.A.** for dated answers from the loaded books. Refresh first. Questions run locally without sending anything to a model.

For a payroll CSV, choose a job only if the whole entry belongs to that job. Otherwise leave it unassigned for review. Reattach a file after restoring a draft. Ledger checks the amounts against the submitted text and records its SHA-256 fingerprint with the entry. This identifies the text, not approval by Payroll. The books export includes payroll-sources.csv. Older entries keep their original evidence.

In company Settings, owners can search individual changes by actor, UTC date, request ID or recorded text. Load additional pages, then download the displayed changes. The JSON indicates whether more results exist. It can contain personal details. Keep it private.
