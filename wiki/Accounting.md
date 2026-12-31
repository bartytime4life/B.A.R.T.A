# Accounting

<img src="../docs/images/graphics/app-accounting.svg" width="100%" alt="Accounting">

**Send invoices, enter bills and keep the books.** Its own pages call it **Ledger**.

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

## Follow a figure back

These need a build newer than 212. [Which build do I have?](Update-the-Suite.md#check-that-it-worked)

| To | Do this |
| --- | --- |
| See what made up your profit | On **Income statement**, set Columns to **Total**, then choose **Net income** or **Net loss** |
| Find every entry for one shipment, order or job | In **Journal**, choose **All dates** and search for its number |
| Compare what customers owe with the books | In **Journal**, open **Check the books** |
| Get a quick answer | In **Journal**, open **Ask B.A.R.T.A.** and pick a question. The app works it out itself, without an AI model |
| See who changed something | An owner searches the changes in company **Settings** |

**Linked records** shows what an entry was booked from. It can't tell whether another app has corrected that record since.

## Good to know

> [!IMPORTANT]
> A posted entry is never erased. You void or reverse it. Look up your own sales tax rate, because the app doesn't.

- **Works with:** It reads orders from Purchasing and shipments from Shipping, once an owner turns each on under **Settings**. Payroll's journal comes in as a file.
- **Roles:** Owner, bookkeeper, accountant (read-only)

**More:** [the full guide](../apps/Accounting/docs/README.md)
