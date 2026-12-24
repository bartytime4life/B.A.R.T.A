# Maintenance and the Business Suite

![Maintenance writes a draft, Workflow turns it into a task, and one of six roles reviews it](images/suite-handoffs.png)

Maintenance works alone. With [Workflow](https://github.com/bartytime4life/Workflow) it can also show what the other apps know and give their teams a task. It has no direct link to the other apps.

## What passes between them

| Direction | What | When |
| --- | --- | --- |
| Workflow → Maintenance | The state of six apps, open tasks, and orders with their documents | When someone chooses **Refresh Workflow** |
| Maintenance → Workflow | One task: a title, the details you read in the draft, and who prepared it | When someone chooses **Send to Workflow** |
| Central Storage Backup ← Maintenance | A daily copy of the database and program folder | Each day at 9 AM, and when the app starts |

Maintenance keeps its own records. It adds nothing to the suite's shared folder and doesn't open another app's database.

### What it does not do

It places no orders, posts no receipts or journal entries, changes no production plan and sends no payments. Its spare parts are separate from the stock in Purchasing Manager. Closing a task in Workflow doesn't close the work order, and the other way round.

[Compliance & Safety](https://github.com/bartytime4life/compliance-safety) and [Continuing Education & Training](https://github.com/bartytime4life/Continuing-Education-Training) are part of the suite but have no link here. Assigning a technician doesn't check their training.

## Connect Workflow

1. Set up [Workflow](https://github.com/bartytime4life/Workflow/blob/main/docs/setup.md) with its shared folder first.
2. In Workflow, make an account just for Maintenance. It must be able to create tasks, so not a viewer.
3. Give Maintenance these settings, then restart it.

   | Setting | Value |
   | --- | --- |
   | `WF_URL` | `http://127.0.0.1:4370` on the same computer, or Workflow's exact HTTPS address |
   | `WF_SITE` | The site ID in `site.json` in the shared folder |
   | `WF_LOGIN` and `WF_PASSWORD` | The account from step 2 |

4. Open **Business apps** and choose **Refresh Workflow**. Six cards should show their state.

> [!IMPORTANT]
> Check the site and login before the first start. The database remembers this pair, so that a retried task is recognized. Another pair later stops the app from starting.

## Send a task

1. Open the work order, choose a team under **Workflow handoff** and select **Prepare draft**. For low stock, use **Prepare purchasing review** under **Parts**.
2. Read it under **Business apps**. The text is fixed at this point.
3. Choose **Send to Workflow**. The draft shows its task number.

![A draft for purchasing that says two sealed bearings are available and the minimum is four](images/handoff.png)

If the connection fails, send **the same draft** again. Workflow recognizes it and doesn't make a second task. If the work order changed, prepare a new draft.

## Link an order to a business record

Type a number such as `SO-…`, `PO-…` or `DS-…` in **Suite record ID** and save. After a refresh, the order shows matching orders and tasks. The snapshot lasts until you reload the page.

## The rest of the suite

| App | Its job |
| --- | --- |
| [Sales](https://github.com/bartytime4life/Sales) | Quotes and orders |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | What to build and what is short |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | Requests, purchase orders and stock |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | The dock |
| [Accounting](https://github.com/bartytime4life/Accounting) | Bills, invoices and the books |
| [Operations](https://github.com/bartytime4life/Operations) | Checks that the records agree |
| [Workflow](https://github.com/bartytime4life/Workflow) | Who does what next |
| [Compliance & Safety](https://github.com/bartytime4life/compliance-safety) | Incidents, inspections and obligations |
| [Continuing Education & Training](https://github.com/bartytime4life/Continuing-Education-Training) | Who is trained, and until when |
| [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) | Installs, updates and backs up all of them |

**Next:** [settings](settings.md) or [uninstall](uninstall.md).
