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
