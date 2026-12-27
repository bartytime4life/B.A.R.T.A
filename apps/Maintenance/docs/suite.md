# Maintenance and the Business Suite

![Maintenance writes a draft, Workflow turns it into a task, and one of six roles reviews it](images/suite-handoffs.png)

Maintenance works alone. With [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) it can also show what the other apps know and give their teams a task. It can also [check a technician's training](#check-training). It has no other direct links.

## What passes between them

| Direction | What | When |
| --- | --- | --- |
| Workflow → Maintenance | The state of six apps, open tasks, and orders with their documents | When someone chooses **Refresh Workflow** |
| Maintenance → Workflow | One task: a title, the details you read in the draft, and who prepared it | When someone chooses **Send to Workflow** |
| Training → Maintenance | Names, courses, passes and renewal dates | When someone opens or refreshes a page, at most every 30 seconds |
| Central Storage Backup ← Maintenance | A daily copy of the database and program folder | Each day at 9 AM, and when the app starts |

Maintenance keeps its own records. It adds nothing to the suite's shared folder and doesn't open another app's database.

### What it does not do

It places no orders, posts no receipts or journal entries, changes no production plan and sends no payments. Its spare parts are separate from the stock in Purchasing Manager. Closing a task in Workflow doesn't close the work order, and the other way round.

[Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) is part of the suite but has no link here.

## Connect Workflow

1. Set up [Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/setup.md) with its shared folder first.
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

## Check training

Maintenance can warn when the person on a work order isn't qualified in [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training). It only reads, and **it never stops a job**.

1. In Training, a manager opens **Account > Add account** and makes an account just for Maintenance, with the role **viewer**.
2. Give Maintenance these settings, then restart it.

   | Setting | Value |
   | --- | --- |
   | `CMMS_TRAINING_URL` | `http://127.0.0.1:4400` on the same computer, or Training's exact HTTPS address |
   | `CMMS_TRAINING_LOGIN` and `CMMS_TRAINING_PASSWORD` | The account from step 1 |

3. Open a machine under **Equipment**. In **Qualifications needed**, choose **Change qualifications**, tick the courses and save. Every open order on that machine is now checked, including the ones that open by themselves.

An order says **Check training** when the technician has no pass, the pass has expired, or it expires before the job is due. **Not checked** means that nobody can tell, for example because Training is closed. Finished orders aren't checked.

> [!IMPORTANT]
> The two apps match people **by name**. Pick the technician from the suggestions, so the name is the same as in Training. A name that Training doesn't have, or has twice, gets a warning.

Everyone who signs in to Maintenance can see these results. Assessment evidence, credit hours and the reasons for ended assignments aren't shown or kept here.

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
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Quotes and orders |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | What to build and what is short |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Requests, purchase orders and stock |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) | The dock |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Bills, invoices and the books |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Checks that the records agree |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | Who does what next |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) | Incidents, inspections and obligations |
| [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) | Who is trained, and until when |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | Installs, updates and backs up all of them |

**Next:** [settings](settings.md) or [uninstall](uninstall.md).
