# Connect and share Workflow

[Installing](install.md) gives you an empty task list. This guide fills it from your other apps, then opens it to the team.

1. [Connect the other apps](#connect-the-other-apps)
2. [Give people duties](#give-people-duties)
3. [Share it with the team](#share-it-with-the-team)
4. [Link the apps to each other](#link-the-apps-to-each-other)

The rest is optional:

- [Let other apps send tasks](#let-other-apps-send-tasks), for Maintenance, Compliance & Safety and Training
- [Add a Sales export](#add-a-sales-export), for orders that have not reached production, with an older Sales
- [Set up Ask Qwen](#set-up-ask-qwen), an assistant that runs on your own computer
- [Save a nightly Operations report](#save-a-nightly-operations-report)

## Connect the other apps

The apps share one folder, called the site folder. Each app publishes its records there, and Workflow reads them.

| You have | Use |
| --- | --- |
| Windows with the whole suite, and no shared folder yet | [Connect the apps](#on-windows-with-one-shortcut), one shortcut for all of them |
| Only some of the apps, Linux, or a shared folder that is already in use | [Your own settings](#by-hand) |

### On Windows, with one shortcut

Do this before you open the other apps for the first time. Then they keep their records in the right place from the start.

1. Open **Start > Business Suite > Connect the apps**. If it is not there, [run the newest installer](backup-and-updates.md#get-the-newer-apps) once.
2. Press **Enter** to accept the folder `C:\SiteData`. Type the name of your business. Press **Enter** again if the time zone it suggests is right.
3. Close the apps that are open and start them again. In Demand Desk, choose **Restart desk** in the tray menu. Create the first account in each app that asks for one.
4. Create your desk in Demand Desk. Then open **Connect the apps** once more and type the ID shown after the desk’s name. Now Sales can send orders there.
5. Turn on sharing in Demand Desk and in Ledger, as described in [Enable the feeds](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#enable-the-feeds).
6. [Check the connections](#check-the-connections).

The shortcut checks everything before it changes anything. If something is in the way, it says what and stops. The usual reason is an app that already has records in its old place. The message then lists the files to move.

> [!IMPORTANT]
> Decide on the folder, the business name and the desk with care. The apps stay with the first site they were connected to, and only one desk can ever publish there.

### By hand

**1. Find the site folder.** If Sales, Purchasing or Operations already uses one, you have it. It contains `site.json` and a folder named `outbox`.

If not, create it by following [Prepare one site](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#prepare-one-site) and [Enable the feeds](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#enable-the-feeds). Those steps cover every app in the right order.

**2. Point Workflow at it.** On Windows, save the folder as a permanent setting. Paste this into PowerShell with your own path:

```powershell
[Environment]::SetEnvironmentVariable('WORKFLOW_DATA_ROOT', 'C:\SiteData', 'User')
```

Then [stop Workflow](uninstall.md#stop-workflow) and start it again from the Start menu or with **Launch.cmd**.

On Linux, add the setting in front of the command, or as an `Environment=` line in [the service file](install.md#start-it-with-the-computer).

```sh
WORKFLOW_DATA_ROOT=/srv/site-data node server.mjs
```

Workflow only needs permission to read this folder. Keep it on the computer’s own disk, not in a synced folder. Point all your apps at the same one, because [the backup](backup-and-updates.md#when-the-apps-share-a-folder) stops if two apps disagree.

### Check the connections

Open **Connections** and select **Refresh**.

![The Connections page has a card for each app with its state, the date of its latest records and a link to open it.](screens/connections.webp)

| You see | It means | What to do |
| --- | --- | --- |
| **Files verified** | The app’s files are complete and unchanged | Check that the date is recent. Workflow checks the files, not whether the app is running |
| **Linked via Desk** | Sales orders are arriving through Demand Desk | Nothing |
| **List shared** | Sales keeps its list of confirmed orders that wait to be sent | Nothing |
| **Export loaded** | Your [Sales export](#add-a-sales-export) was read | Replace it when Sales changes |
| **Computed here** | Workflow ran the Operations checks itself | Nothing. This is normal without a saved report |
| **No files** | This app has not published anything | Turn on publishing in that app, or ignore it if you do not use the app |
| **Check files** | Something in the files is damaged or does not add up | Open that app and publish again. Never edit the files by hand |
| **Not connected** | Workflow has no site folder | Check the setting `WORKFLOW_DATA_ROOT` and restart Workflow |

> [!NOTE]
> The first site you connect stays tied to this Workflow. That keeps tasks from one business out of the list of another. To follow a second site, use a second `WORKFLOW_HOME` and a second port.

Billing and credit reminders start with goods that moved up to 30 days before you connected, so years of old shipments do not land on your list.

## Give people duties

Every task belongs to a duty, such as Buyer or Receiver. **My work** shows the tasks of your own duties, so the duties decide who sees what first.

1. Open **Team** and select **Add member**.
2. Enter a username and a first password of at least 12 characters. Choose the access and the duties.
3. Give the person the address and the password in private. Ask them to choose their own password by selecting their name at the bottom left.

![The Team page lists each person with their access and duties.](screens/team.webp)

| Duty | Looks after |
| --- | --- |
| **Planner** | Changed requirements and customer returns |
| **Sales / requester** | Delivery promises, bookings and what a customer wants done with a return |
| **Buyer** | Requesting parts, sending orders, chasing late deliveries and settling damaged goods |
| **Purchase approver** | Requests, orders and stock counts that wait for a decision |
| **Receiver** | Matching what arrived to what was ordered, and stock that went back to a vendor |
| **Shipper** | Packing, shipping and pickups |
| **Payables clerk** | Vendor bills and credits, and checking that shipped goods were billed |
| **Payment approver** | Approving bills and checking what is still owed |
| **Site admin** | Files that fail their checks, who approves what, and tasks from Safety and Training |

One person can have several duties. Make sure each duty has somebody. Otherwise its tasks only appear under **All work**. [What creates a task](tasks.md) lists every task by duty.

| Access | Can do |
| --- | --- |
| **Manager** | Everything, including accounts and other people’s tasks |
| **Member** | Take, finish, hand over and add tasks, and write notes |
| **Read only** | Look at everything and change nothing |

A duty never gives permission in another app. A **Payment approver** in Workflow still needs the right to pay in Ledger.

## Share it with the team

Out of the box, Workflow only answers on its own computer. To let others in, give it a private web address with HTTPS.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/network-dark.svg">
  <img src="art/network-light.svg" width="100%" alt="Office computers and phones reach Workflow through a private web address on your own network. Workflow and the other apps run on one computer. Demand Desk and Operations only open on that computer. The public internet has no way in.">
</picture></p>

Before you start:

- Create your manager account on the server first. With a web address and no manager, Workflow refuses to start.
- Give the server a fixed private IP address and a name in your internal DNS, such as `work.example.internal`.
- Never open the port on your internet router. People outside the office connect through your VPN.

### With Caddy, for several apps

[Caddy](https://caddyserver.com/) is a small free web server that handles HTTPS for all the apps at once. Choose this if you also share Sales, Purchasing or Ledger.

1. Follow [Same-host HTTPS with Caddy](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#same-host-https-with-caddy). Its example file already has a block for Workflow. If you share only Workflow, start from [this shorter example](Caddyfile.example).
2. Tell Workflow its address, then restart it. On Linux, set the same variable in the service file.

   ```powershell
   [Environment]::SetEnvironmentVariable('WORKFLOW_ORIGIN', 'https://work.example.internal', 'User')
   ```

3. Install Caddy’s root certificate on each device, as step 5 of that guide explains.

### Without Caddy, for Workflow alone

Workflow can serve HTTPS itself. You need a certificate that your team’s devices trust, with its key.

| Setting | Example |
| --- | --- |
| `WORKFLOW_BIND` | `192.168.50.10`, the server’s private IPv4 address |
| `WORKFLOW_ORIGIN` | `https://work.example.internal:4370` |
| `WORKFLOW_CERT` | `C:\Certificates\work-chain.pem` |
| `WORKFLOW_KEY` | `C:\Certificates\work-key.pem` |

Allow the port through the server’s firewall for your own network only.

### Check it from another computer

1. Open the address. There must be no certificate warning.
2. Before signing in, no tasks are visible.
3. Sign in, open **Connections** and check that the business name is right.

From now on, use the web address on the server too. The old `http://127.0.0.1:4370/` stops working once an address is set.

## Link the apps to each other

Tasks and records have an **Open** link that takes people to the right app. On the server these links work by themselves. For other computers, tell each app where the others are.

| To link to | Set this for Workflow |
| --- | --- |
| Sales | `WORKFLOW_SALES_URL` |
| Purchasing Manager | `WORKFLOW_PURCHASING_URL` |
| Shipping & Receiving | `WORKFLOW_SHIPPING_URL` |
| Ledger | `WORKFLOW_LEDGER_URL` |
| Production Demand Desk | `WORKFLOW_DESK_URL`, usually left out |
| Operations | `WORKFLOW_OPERATIONS_URL`, usually left out |
| Maintenance | `WORKFLOW_MAINTENANCE_URL` |
| Compliance & Safety | `WORKFLOW_SAFETY_URL` |
| Continuing Education & Training | `WORKFLOW_TRAINING_URL` |
| Payroll | `WORKFLOW_PAYROLL_URL` |
| Employee Portal | `WORKFLOW_PORTAL_URL` |
| B.A.R.T.A, the page that starts every app | `WORKFLOW_BARTA_URL`, usually left out |

Use each app’s HTTPS address without a slash at the end, such as `https://buy.example.internal`. Demand Desk, Operations and B.A.R.T.A only open on the server itself, so leave them out.

To link back to Workflow, set `SALES_WORKFLOW_URL` for Sales, `PURCHASING_WORKFLOW_URL` for Purchasing and `TRAINING_WORKFLOW_URL` for Training to Workflow’s address. [The Business Suite](suite.md#links-between-the-apps) shows every link in one table.

A link opens the app’s front page. People still sign in there with that app’s own account.

## Let other apps send tasks

Maintenance, Compliance & Safety, and Continuing Education & Training do not use the shared folder. They sign in to Workflow with an account of their own and add a task when there is something to do. [The Business Suite](suite.md#tasks-from-other-apps) shows what each one sends.

First [connect the shared folder](#connect-the-other-apps), because these apps check that they reach the right business. If you want [a web address](#share-it-with-the-team), set that up first as well. Training stays with the address it used first and refuses to start with a different one.

1. In Workflow, open **Team** and select **Add member**. Enter a name such as `apps` and a long password, choose **Member** and leave the duties empty. One account is enough for all three apps.
2. On the computer that runs the apps, search the Start menu for **Edit environment variables for your account**. Under **User variables**, add these with **New**:

   | Variable | Value |
   | --- | --- |
   | `WF_URL` | Workflow’s address without a slash at the end: `http://127.0.0.1:4370`, or your web address once you have one |
   | `WF_SITE` | Your site ID, such as `smoky-hill-cycles`. You find it after `"site"` in the file `site.json`, which is in the shared folder |
   | `WF_LOGIN` | The username of the new account |
   | `WF_PASSWORD` | Its password |
   | `WF_DUTY` | Usually left out. Training tasks then go to the **Site admin**. For another duty, enter `planner`, `requester`, `buyer`, `purchase_approver`, `receiver`, `shipper`, `payables_clerk` or `payment_approver` |

3. Close the three apps and start them again.
4. Try each one with a real record:

   | App | Do this there | You should see |
   | --- | --- | --- |
   | Maintenance | Open a work order, choose an app under **Send review to** and select **Prepare draft**. Then open **Business apps** and select **Send to Workflow** | The task number beside the draft, and the task in Workflow |
   | Compliance & Safety | Open a record and select **Send review to Workflow** | The task number in the record, and the task in Workflow |
   | Training | Sign in as a manager, open **Account** and select **Run integration test** | A passed test. It uses made-up records that never reach your list |

- **Keep the password to yourself.** Windows stores these settings as plain text for your account. Use a password that opens nothing else.
- **With a web address,** the three apps have to trust its certificate. Add the variable `NODE_EXTRA_CA_CERTS` with the full path of the root certificate you installed on your devices, such as `C:\Certificates\root.crt`.
- **Everyone in Maintenance can read along.** Its page **Business apps** shows the titles of Workflow’s tasks and where each sale stands to all its users.
- **Training starts at once.** It sends a task for every training that is still open, so look through the assignments there before you connect it.
- **To stop,** remove the `WF_` variables, restart the three apps and disable the account under **Team**.

On Linux, add the same variables to the service file of each app.

The guides of [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/suite.md#connect-workflow), [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/suite.md#connect-workflow) and [Training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/suite.md#automatic-workflow-handoffs) describe the same step from their side.

### Training integration test

Training checks the connection by itself after each update, and a manager can check it at any time. Workflow gives each check a separate list in memory, which works by the same rules as the real one. Its tasks never appear on the shared list, and their numbers mean nothing outside the check. The list is deleted when the check ends, or after two minutes if it was interrupted. There is nothing to clean up. If Training says that Workflow has to be updated first, [update Workflow](backup-and-updates.md#updates) and try again.

## Add a Sales export

You only need this with an older Sales. The current one keeps a list of confirmed orders that have not been sent, in the `sales` part of the shared folder, and Workflow reads it by itself. **Connections** then says **List shared**, and an export is ignored.

Sales orders reach Workflow by themselves once they are sent to Demand Desk. An export also covers the ones that have **not** been sent yet, so a forgotten booking becomes a task.

1. In Sales, choose **All orders** and export the list as CSV.
2. Save the original file in a private folder on the server. It contains customer names and prices, which Workflow does not keep or show.
3. Set `WORKFLOW_SALES_CSV` to its full path and restart Workflow.
4. When Sales changes, export again over the same file and select **Refresh**.

- Use a complete export from the same business. The file does not say which site it came from, and a filtered list leaves orders out.
- A booking task closes when a person confirms it, when the order is cancelled in the export, or when the order is sent and also appears in Demand Desk. An order that is only missing from the file proves nothing, so its task stays.
- The file must be an unchanged Sales export with up to 10,000 orders and 8 MB. Exports from the Sales demo are refused.
- To stop using it, remove the setting and restart.

## Set up Ask Qwen

**Ask Qwen** is a button at the bottom right of every page. It answers questions about text you give it, for example to turn a long note into a checklist. The answer comes from an AI model on your own computer, and nothing goes to the internet. Without that model, the button only shows a short message, and everything else works as usual.

1. Install [Ollama](https://ollama.com/download) on the computer that runs Workflow. It is free and needs no account.
2. Open a terminal there and download a model that fits the computer:

   | Computer | Command | Download |
   | --- | --- | ---: |
   | Ordinary office computer | `ollama pull qwen2.5-coder:latest` | 4.7 GB |
   | At least 32 GB of memory, better with a strong graphics card | `ollama pull qwen4:latest` | 37 GB |

3. Workflow uses `qwen4:latest` unless you say otherwise. For the smaller model, set `SUITE_QWEN_MODEL` to `qwen2.5-coder:latest` and restart Workflow. [Make a setting stick](settings.md#make-a-setting-stick) shows how.
4. Open **Ask Qwen**, select **Use example**, then **Ask locally**. The first answer can take a few minutes.

To switch the assistant off, set `SUITE_QWEN_MODEL` to `off`. The setting counts for every app in the suite that runs under your account. The [user guide](user-guide.md#ask-qwen) explains how to use it, and [Security](security.md#the-local-assistant) what it can and cannot see.

## Save a nightly Operations report

Workflow includes the [Operations checks](operations.md) and runs them itself, so you do not need this. If you use the Operations app and want its own dated report each night, start it from its folder:

```sh
node server.mjs --watch --root /srv/site-data
```

Workflow uses the saved report while it matches the records. When the records are newer, Workflow runs its own check and says so under **Connections**.

**Next:** [the user guide](user-guide.md), or [all settings](settings.md) on one page.
