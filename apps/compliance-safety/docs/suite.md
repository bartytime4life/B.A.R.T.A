# Compliance & Safety and the Business Suite

![Workflow gets the record number, due date and urgency. Names, places, notes, injuries, training and chemicals stay in the register.](images/suite-link.png)

It works alone. The suite adds daily backups, automatic updates, an optional task in [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) and an optional view of [Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training). [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A) starts and opens it with the other apps from one page.

## What passes between them

| Direction | What | When |
| --- | --- | --- |
| Compliance & Safety → Workflow | One task: "Review safety record CS-0002", its due date, and urgent if the priority is High | When someone chooses **Send review to Workflow** |
| Compliance & Safety ← Training | Names, courses, and the dates people passed and must renew | When the app opens and when you open **Training**, if connected |
| Central Storage Backup ← Compliance & Safety | A copy of the database and program folder | Each day at 9 AM, and when the app starts. Windows only |

It adds nothing to the suite's shared folder and doesn't open another app's database. **Related reference** is only text, so it isn't checked against the other apps.

## Connect Workflow

1. Set up [Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/setup.md) first.
2. In Workflow, make an account just for this app. It must be able to create tasks, so not a viewer.
3. Give Compliance & Safety these settings, then restart it.

   | Setting | Value |
   | --- | --- |
   | `WF_URL` | `http://127.0.0.1:4370` on the same computer, or Workflow's exact HTTPS address. No slash at the end |
   | `WF_SITE` | The site ID in `site.json` in the shared folder |
   | `WF_LOGIN` and `WF_PASSWORD` | The account from step 2 |

4. Open an active record. **Send review to Workflow** now appears.

The sample never contacts Workflow.

## Send a review

1. Open the record and choose **Send review to Workflow**.
2. Check the site in the question and confirm.
3. The record shows its task number. The task goes to Workflow's site admin role.

A record can be sent once. If the due date or owner changes later, change the task too. Closing one doesn't close the other.

If you see **Task unconfirmed**, look for the CS number in Workflow, then send the same record again without changing it. Workflow recognizes it and doesn't make a second task.

## Show training from the Training app

[Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) can be the one place where training is kept. The **Training** page here then shows its people and courses, read only, and the notices count its gaps.

1. In Training, make an account just for this app, with the **viewer** role.
2. Give Compliance & Safety these settings, then restart it.

   | Setting | Value |
   | --- | --- |
   | `SAFETY_TRAINING_URL` | `http://127.0.0.1:4400` on the same computer, or Training's exact HTTPS address. No slash at the end |
   | `SAFETY_TRAINING_LOGIN` and `SAFETY_TRAINING_PASSWORD` | The account from step 1 |

Courses and certificates you entered here are kept but not shown while it is connected. Remove the settings to see them again. The injury log still uses the people entered here. The sample never contacts Training.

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
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) | Machines, repairs and spare parts |
| [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) | Who is trained, and until when |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | Installs, updates and backs up all of them |

**Next:** [settings](settings.md) or [uninstall](uninstall.md).
