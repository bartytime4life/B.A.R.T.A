# The Business Suite

![Central looks after thirteen apps: Sales, Production Demand Desk, Purchasing Manager, Shipping and Receiving, Accounting, Operations, Workflow, Maintenance, Compliance and Safety, Continuing Education and Training, Payroll, Employee Portal, and Product Support](images/suite-map.png)

Each app does one job, keeps its own records and works alone. Central doesn't read or change what is inside them. It installs, copies and updates them.

## Where each app keeps its records

These are the places unless you chose others. "Program folder" is the app's own folder, usually under `%LOCALAPPDATA%\Programs\Business Suite`.

| App | Records | Setting that moves them | How to remove it |
| --- | --- | --- | --- |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | `.sales` in your user folder, or an older folder whose name ends in `-sales` | `SALES_HOME` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/uninstall.md) |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | **Program folder**, or the shared folder | `DESK_DATA_ROOT`, `DESK_DB` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/uninstall.md) |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | **Program folder**, or the shared folder | `PURCHASING_DATA_ROOT`, `PURCHASING_DB` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/help/uninstall.md) |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | **Program folder**, or the shared folder | `SHIPPING_DATA_ROOT`, `SHIPPING_DB` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/bartytime4life-Shipping---Receiving/docs/uninstall.md) |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | **`data` in the program folder**, or the shared folder | `LEDGER_DATA_ROOT`, `LEDGER_DATA` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/uninstall.md) |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | None. It reads the others | | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/uninstall.md) |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | `.workflow` in your user folder | `WORKFLOW_HOME` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/uninstall.md) |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) | `.maintenance-desk` in your user folder | `CMMS_HOME` | [Guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/uninstall.md) |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) | `Business Suite Data\Safety` in your user folder | `SAFETY_HOME` | [Steps](uninstall.md#remove-one-app-completely) |
| [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) | `Business Suite Data\Training` in your user folder | `TRAINING_HOME` | [Steps](uninstall.md#remove-one-app-completely) |
| [Payroll](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Payroll) | `Business Suite Data\Payroll` in your user folder | `PAYROLL_HOME` | [Steps](uninstall.md#remove-one-app-completely) |
| [Employee Portal](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Employee-portal) | `Business Suite Data\Portal` in your user folder | `PORTAL_HOME` | [Steps](uninstall.md#remove-one-app-completely) |
| [Product Support](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/product-line-customer-support-) | `Business Suite Data\Support` in your user folder | `SUPPORT_HOME` | [Steps](uninstall.md#remove-one-app-completely) |
| IT Helpdesk | `.barta/helpdesk/tickets.sqlite` in your user folder | Fixed launcher location | [Recovery](recovery.md#put-records-back-in-service) |
| Marketing & Advertising | `.barta/marketing/campaigns.sqlite` in your user folder | Fixed launcher location | [Recovery](recovery.md#put-records-back-in-service) |

> [!IMPORTANT]
> Settings must be Windows user variables. One that you type into a PowerShell window is invisible to the daily backup.

## How an order travels

Sales sends a confirmed order to Demand Desk. Desk works out what to build and what is short. Purchasing buys it, Shipping & Receiving books it in and ships the result, and Accounting invoices. Operations checks that their records agree, and Workflow turns what is left into tasks. [Follow one with pictures](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/suite.md).

Maintenance, Compliance & Safety, Training and Payroll keep separate records. They can send a task to Workflow. Product Support does too, and shows the order and delivery behind a customer's case. Employee Portal is the page your staff start from. It links to the other apps but exchanges no records with them.

## Apps that share a folder

Demand Desk, Purchasing, Shipping and Accounting can share one folder, such as `C:\SiteData`. Sales, Operations, Workflow and Product Support read it.

**On a new PC, choose Start > Business Suite > Connect the apps** before you open the apps for the first time. It asks for a folder, the business name and the time zone, and points all eight apps at it. If an app already has records, it lists the files to move and changes nothing. [What to do next](../suite/README.md#connect-the-apps). No shortcut? Run the current installer once.

To do it by hand, use the [connection guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md). Each app has a setting that ends in `_DATA_ROOT`, and they must all name the same folder.

You don't have to open them all at once. An app has no database until its first start, and until then the panel lists it under **No data in the shared folder yet**. The backup still succeeds. **Once an app's records have been backed up, they must stay there**: if they go missing, the backup fails and says so.

**Want a stricter check?** Set the user variable `CENTRAL_OPERATIONS_SITE` to `1`, and sign out and in. The backup then fails unless Demand Desk, Purchasing, Shipping and Accounting all have their data in the folder, from the first day on. Sales and Workflow stay optional.

## Notes for the newer apps

- **Maintenance.** Starting it tells Central where its database is. After you change `CMMS_HOME`, start it once.
- **Compliance & Safety.** Backups contain injuries, notes about people and scrambled passwords, and are not encrypted, so check [who can read them](security.md) first. Open the app yourself first after setup or the update that adds sign-in, because the first person to open it creates the owner account.
- **Continuing Education & Training.** Backups contain transcripts and scrambled passwords. Central remembers the folder in `training-home.json`. Review that file before you move the data.
- **Payroll.** Backups contain names, wages and tax details, and are not encrypted. That includes every second copy, so check [who can read them](security.md) first. If you set `PAYROLL_HOME`, make it a Windows user variable. It keeps no drafts.
- **Employee Portal.** Central copies its database and the pictures and files people uploaded. The portal also keeps 14 daily copies of its own, which stay out of the ZIP. Backups contain staff contact details, requests, reports and scrambled passwords, and are not encrypted, so check [who can read them](security.md) first. If you set `PORTAL_HOME`, make it a Windows user variable. It keeps no drafts.
- **Product Support.** Backups contain customer contact details and messages, and are not encrypted. Its own records stay outside the shared folder. If you set `SUPPORT_HOME`, make it a Windows user variable. It keeps no drafts.

**Next:** [install](install.md) or [remove an app](uninstall.md).
