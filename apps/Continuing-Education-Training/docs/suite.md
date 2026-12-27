# Business Suite connections

![A task opens when training is assigned, stays open on a retry, closes on a pass, and a new one opens 30 days before renewal. Names, hours and evidence stay in Training.](images/suite-link.png)

Training works alone. The suite adds daily backups, automatic updates and tasks in Workflow that open and close by themselves.

| I want to | Go to |
| --- | --- |
| Open tasks in Workflow automatically | [Connect it](#automatic-workflow-handoffs) |
| Check that the connection works | [Integration test](#run-the-integration-test) |
| Use passes from here in Maintenance and Compliance & Safety | [Connect them](#who-is-qualified-in-the-other-apps) |
| Know what the backup needs | [Central Storage Backup](#central-storage-backup) |
| Use Training beside another app | [Other business records](#other-business-records) |

Without a connection, **Record > Prepare Workflow task** writes a text that you can copy into a task yourself.

Training owns learner IDs, course definitions, assignments, assessment history and credit totals. Account opens the other B.A.R.T.A apps and says which are open on this computer. Each app retains its own permissions and records. Local links use the suite defaults. For a private HTTPS deployment set TRAINING_SALES_URL, TRAINING_OPERATIONS_URL, TRAINING_PURCHASING_URL, TRAINING_LEDGER_URL, TRAINING_SHIPPING_URL, TRAINING_DESK_URL, TRAINING_SAFETY_URL, TRAINING_MAINTENANCE_URL, TRAINING_WORKFLOW_URL, TRAINING_PAYROLL_URL, TRAINING_PORTAL_URL or TRAINING_BARTA_URL as needed. Use HTTPS origins without paths. Loopback links are omitted in proxy mode.

## Automatic Workflow handoffs

Set up a [Workflow site](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/setup.md). Create a dedicated Workflow member. Configure the following environment settings in the Training process and restart. Keep credentials outside the source tree, scripts, archives and shared folders. Do not point a test or restored copy at production.

| Setting | Value |
| --- | --- |
| WF_URL | Exact origin such as http://127.0.0.1:4370 or a trusted private HTTPS origin without a trailing slash |
| WF_SITE | The site identifier in Workflow’s site.json |
| WF_LOGIN and WF_PASSWORD | Dedicated Workflow account credentials supplied to the server |
| WF_DUTY | Optional Workflow duty key. The default is site_admin. Other examples include planner, buyer and receiver. |

Before enabling delivery, review outstanding assignments. The database pins the configured origin, login and site on first configuration. Use the same values after a restart or recovery. Password rotation is supported. Remove all WF settings to pause delivery. The demo never connects.

1. Training queues initial assignments immediately, including existing incomplete assignments at first connection. Renewals enter the queue 30 days before their due date. Delivery includes assignment and learner IDs, course title, due date and urgency at creation. Names, hours, certificate references and instructor fields are omitted.
2. A retry leaves the task open. Passing closes the linked task. A member account takes unassigned tasks before closing them. If a colleague owns one, ask them to close or release it. A Workflow manager can close tasks assigned to others. Manually closing a Workflow task never grants credit.
3. Moving a due date, or voiding the pass that set it, closes the linked task and opens a new one with the right date. Ending an assignment, or archiving the learner or course, closes the task. Reopening or restoring opens a new one. A new role requirement opens one task for each person it is assigned to, so check how many people hold the role first.
4. Training reconciles on startup, after changes and every minute while running. Stable request IDs make redelivery safe after a lost response. **Account → Sync now** lets managers retry. Check pending counts, last connection and errors there. Workflow task numbers update automatically on the assignment list and learner transcript. A completed cycle’s number disappears while its renewal is being delivered. Workflow reads can trigger the board’s normal shared-site reconciliation.

## Run the integration test

With Workflow connected, the enrolled Windows Training server checks the suite installation at startup and every 15 seconds. After two matching readings it tests the current installation once, then each completed suite release. If another app is deferred, a change to the Training or Workflow version can trigger the test earlier. Training leaves its own version change to the newly loaded server. No browser or signed-in manager is required. Demo and disconnected servers skip automatic checks.

Sign in as a Training manager and open **Account → Last integration test**. The panel refreshes automatically and shows the latest result, local time, trigger and next retry time. Training saves the result and the last tested update in its SQLite database. A refused connection during an update gets one quick retry after five seconds before Training records a failure.

Training retries five minutes after each failed test, including a manual test, until a check passes. No browser needs to stay open. Restarting Training preserves the deadline. If the deadline has passed, the retry runs when Training starts with Workflow configured. Only one test runs at a time. To check a fix sooner, select **Run integration test**. A pass cancels any pending retry.

If an automatic test fails, everyone signed in sees a warning on **Overview**. Managers can select **Review test result** to see the details and retry. The warning stays visible through failed retries and clears automatically when a manual or automatic test passes. A manual failure alone does not trigger it.

Training creates a temporary learner, a two-hour course and a 30-day renewal using the configured Workflow site, service login and duty. The check verifies that one task opens, a retry earns zero hours and keeps the task open, a pass closes it, and a second task becomes the current renewal with the correct due date. Rechecking delivery must leave exactly those two tasks.

The test uses the regular assignment, handoff and task rules with two private, in-memory databases. Task numbers in the result belong only to that run. They can repeat. Sample records stay out of the team queue, transcripts, drafts and backups. The check closes both databases on completion or failure. Workflow automatically expires an abandoned board after two minutes. If cleanup cannot be confirmed, wait two minutes and try again. No manual deletion or server restart is needed.

Install [Workflow with test support](https://github.com/bartytime4life/B.A.R.T.A/commit/a3e65b4fbd1d9b6a86d523b314053adcc1d29b21) before updating Training. Earlier Workflow versions still handle normal handoffs. If the check reports an update is required, finish the Workflow update and try again. No migration is needed. To roll back, restore the earlier Training program first. No business database restore is necessary.

## Who is qualified, in the other apps

Two apps can read passes from here. Neither one writes to Training.

| App | What it does with them | Settings in that app |
| --- | --- | --- |
| Maintenance | Warns when the technician on a job isn't qualified for the machine | `CMMS_TRAINING_URL`, `CMMS_TRAINING_LOGIN`, `CMMS_TRAINING_PASSWORD` |
| Compliance & Safety, once its version has this | Shows the courses and passes from here on its Training page, so they are recorded once | `SAFETY_TRAINING_URL`, `SAFETY_TRAINING_LOGIN`, `SAFETY_TRAINING_PASSWORD` |

1. **Account > Add account**, with the role **viewer**. Use it for these apps only.
2. Set the address, `http://127.0.0.1:4400` on the same computer, the username and the password in the other app. Restart it.
3. For Maintenance, use the same full names in both apps, because that is how it finds a technician.

## Central Storage Backup

Windows startup registers the app and requests a scheduled backup. An existing Central installation must support Training. Setup reports an older version without replacing it. Use the same Windows account and TRAINING_HOME for installation and launch. Central remembers custom locations in training-home.json. Look under **Account** for the latest local status. In Central, verify that the archive contains data/training/training.sqlite. The stopped-site backup tool includes Training when TRAINING_HOME is explicitly set.

Restore into a separate private directory. Stop Training, set CENTRAL_BACKUP_ON_START=0, remove all WF settings, set TRAINING_HOME to the recovered training folder and start a separate instance on an unused port. Verify sign-in, transcripts, due dates and matching Workflow history before any replacement. Keep the original database and archive. Coordinate restores with Workflow so an older copy does not reissue completed work. Archives include account hashes, evidence references and task history. Review existing cloud-copy destinations before enabling Central. Sign-in sessions stay in memory.

## Other business records

| Project | How to work together |
| --- | --- |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) | [Connect it](#who-is-qualified-in-the-other-apps) and it warns when a technician isn't qualified. Keep equipment and work orders in Maintenance. Reference the relevant assessment document in Training. |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) | [Connect it](#who-is-qualified-in-the-other-apps) and its Training page shows the passes recorded here. Keep incident reporting and inspections in Safety. Share a filtered history export only with authorized reviewers. |
| [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving) and [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | Review dock orientation, lift truck evaluations and shift training before scheduling work. |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) and [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Track buyer and controller education here. Keep supplier approvals, expenses and financial evidence in their original systems. |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) and [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Assign handover training to staff without copying client or order data into the register. |
| [Employee Portal](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Employee-portal) | Link to Training under **Apps and links**. With a [learner account](security.md#learners), each person opens their own record. |
| [Payroll](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Payroll) | Hours here are education credits, not paid time. Enter paid class time in Payroll. |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | It installs, updates and backs up all of them. |

**Next:** [backups and recovery](backup.md) or [uninstall](uninstall.md).
