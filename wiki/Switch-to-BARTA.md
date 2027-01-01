# Switch to B.A.R.T.A

Bring your customers, suppliers, items, stock and opening balances from the software you use now. You practice first, and one step takes it back.

> [!IMPORTANT]
> This guide needs a build newer than 212, the published one. If the B.A.R.T.A page has no **Switch to B.A.R.T.A** button, your build is older.
>
> No business has switched with this yet. Keep your old system open, and compare the totals before you rely on it.

<img src="../docs/images/screens/switch-preview.webp" width="100%" alt="The guide with made-up files. It lists things that need an answer, such as an email address that isn't right and a customer who is in the list twice">

## What comes across

| Comes across | Stays behind |
| --- | --- |
| Customers and suppliers, with contact details and payment terms | Past transactions, attachments and recurring templates |
| Items, stock on hand, costs and reorder points | Services you sell, and inactive records |
| Machines, with their next service date, and spare parts | Finished work orders, vibration readings and service every so many hours. The guide asks for days instead |
| Open inspections, obligations, hazards and actions | Closed ones, and every incident. An owner enters open incidents by hand |
| Account balances, unpaid invoices and unpaid bills, on one day | Employees, pay, health and injury records. The guide sets such files aside when it recognizes them |

Customers go to Accounting and to Sales, where they fill in quotes. If you don't use Sales, choose **We don't use Sales** in the guide. Machines and spare parts go to Maintenance, and inspections and obligations to Compliance & Safety. Put “spare parts” in the name of that file, so it isn't taken for stock you sell or build with.

## What has been tested

| From | Tested with |
| --- | --- |
| **QuickBooks Online** | Real Excel exports from Intuit's sample company in the United States, on December 29, 2026: Trial Balance, Open Invoices, Unpaid Bills, Customer Contact List, Vendor Contact List and Product/Service List. They went through the practice import, and every count and total matched. The Sales step is newer and has had made-up files only |
| **QuickBooks Online**, CSV files, other reports or other countries | Not tested with a real export |
| **QuickBooks Desktop** | Made-up files only |
| **Spreadsheets**, including machines, spare parts, inspections and obligations | Made-up files only |
| Maintenance or safety software | Not tested. Save its lists as CSV or Excel and pick Spreadsheets |

QuickBooks Online's Product/Service List had no item codes or suppliers, so the guide asks for them.

Products and what goes into them don't go through this guide. After the move, Production Demand Desk can take them from one spreadsheet: **Settings → Import products and what goes into them**.

## Do it

1. On the [B.A.R.T.A page](Launcher.md), choose **Switch to B.A.R.T.A** and pick QuickBooks Online, QuickBooks Desktop or Spreadsheets. It shows which lists to export. Use the same day for every report.
2. Drop in the files, as CSV, Excel (`.xlsx`) or ZIP. Check what each one is and how its columns match.
3. Answer what the preview asks. It explains duplicates, missing details and wrong dates in plain words.
4. **Practice.** The guide opens empty copies of the apps, apart from your real records. Import there and look around.
5. **[Make a backup](Back-Up-and-Recover.md)**, then import for real. Each app asks you to sign in and shows what it will add.
6. Compare the counts and money with your old system.
7. Run both side by side. Then choose a day to switch.

## Bring over late changes

Export the lists again and run the guide again. New records are added, and nothing comes in twice. Changed details are updated, unless you changed them in B.A.R.T.A too. Stock never moves. Opening balances and unpaid invoices come in once, so undo the import in Accounting before you bring newer ones.

## Take it back

Choose **Undo this import** in the guide. Later, use **Customers → Undo the last import** in Sales, **Suppliers → Import list** in Purchasing, **Chart of accounts → Import** in Accounting, **Equipment → Undo the last import** in Maintenance, or **Activity log → Undo the last import** in Compliance & Safety. Each app has its own undo. Records that you used or corrected since then stay, and the app names them. Accounting undoes nothing once a payment or bank reconciliation uses the opening balances.

## Who can import

| App | Can import | Can't |
| --- | --- | --- |
| Sales | Manager | Everyone else |
| Purchasing | Buyer, Admin | Everyone else |
| Accounting, online edition | Owner, Bookkeeper | Read-only accountant |
| Maintenance | Everyone who can sign in | |
| Compliance & Safety | Owner | Everyone else |

Accounting on a single PC has no sign-in, so anyone at that PC can import.

## Your files

They stay on this PC. The guide reads them in the browser and never asks for a password to another system. It matches columns by name, without AI, and you check the result.
