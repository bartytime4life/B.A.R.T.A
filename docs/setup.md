# Connect and share Workflow

[Installing](install.md) gives you an empty task list. This guide fills it from your other apps, then opens it to the team.

1. [Connect the other apps](#connect-the-other-apps)
2. [Give people duties](#give-people-duties)
3. [Share it with the team](#share-it-with-the-team)
4. [Link the apps to each other](#link-the-apps-to-each-other)

Two extras are optional: [a Sales export](#add-a-sales-export) for orders that have not reached production, and [a nightly Operations report](#save-a-nightly-operations-report).

## Connect the other apps

The apps share one folder, called the site folder. Each app publishes its records there, and Workflow reads them.

### 1. Find the site folder

If Sales, Purchasing or Operations already uses one, you have it. It contains `site.json` and a folder named `outbox`.

If not, create it by following [Prepare one site](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md#prepare-one-site) and [Enable the feeds](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md#enable-the-feeds). Those steps cover every app in the right order.

### 2. Point Workflow at it

**Windows.** Save the folder as a permanent setting. Paste this into PowerShell with your own path:

```powershell
[Environment]::SetEnvironmentVariable('WORKFLOW_DATA_ROOT', 'C:\SiteData', 'User')
```

Then [stop Workflow](uninstall.md#stop-workflow) and start it again from the Start menu or with **Launch.cmd**.

> [!IMPORTANT]
> Set up all the apps on the same folder before you rely on the daily backup. With the whole suite installed, the backup expects the records of every app as soon as one of them uses a shared folder, and it fails until they are there. [More about this](backup-and-updates.md#when-the-apps-share-a-folder).

**Linux.** Add the setting in front of the command, or as an `Environment=` line in [the service file](install.md#start-it-with-the-computer).

```sh
WORKFLOW_DATA_ROOT=/srv/site-data node server.mjs
```

Workflow only needs permission to read this folder. Keep it on the computer’s own disk, not in a synced folder.

### 3. Check the connections

Open **Connections** and select **Refresh**.

![The Connections page has a card for each app with its state, the date of its latest records and a link to open it.](screens/connections.webp)

| You see | It means | What to do |
| --- | --- | --- |
| **Files verified** | The app’s files are complete and unchanged | Check that the date is recent. Workflow checks the files, not whether the app is running |
| **Linked via Desk** | Sales orders are arriving through Demand Desk | Nothing |
| **Export loaded** | Your [Sales export](#add-a-sales-export) was read | Replace it when Sales changes |
| **Computed here** | Workflow ran the Operations checks itself | Nothing. This is normal without a saved report |
| **No files** | This app has not published anything | Turn on publishing in that app, or ignore it if you do not use the app |
| **Check files** | Something in the files is damaged or does not add up | Open that app and publish again. Never edit the files by hand |
| **Not connected** | Workflow has no site folder | Check step 2 and restart Workflow |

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
| **Buyer** | Requesting parts, sending orders and chasing late deliveries |
| **Purchase approver** | Requests and orders that wait for a decision |
| **Receiver** | Matching what arrived to what was ordered |
| **Shipper** | Packing, shipping and pickups |
| **Payables clerk** | Vendor bills, and checking that shipped goods were billed |
| **Payment approver** | Approving bills and checking what is still owed |
| **Site admin** | Files that fail their checks, and who approves what |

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

1. Follow [Same-host HTTPS with Caddy](https://github.com/bartytime4life/Sales/blob/main/docs/companions.md#same-host-https-with-caddy). Its example file already has a block for Workflow. If you share only Workflow, start from [this shorter example](Caddyfile.example).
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

Use each app’s HTTPS address without a slash at the end, such as `https://buy.example.internal`. Demand Desk and Operations only open on the server itself, so leave them out.

To link back to Workflow, set `SALES_WORKFLOW_URL` for Sales and `PURCHASING_WORKFLOW_URL` for Purchasing to Workflow’s address. [The Business Suite](suite.md#links-between-the-apps) shows every link in one table.

A link opens the app’s front page. People still sign in there with that app’s own account.

## Add a Sales export

Sales orders reach Workflow by themselves once they are sent to Demand Desk. An export also covers the ones that have **not** been sent yet, so a forgotten booking becomes a task.

1. In Sales, choose **All orders** and export the list as CSV.
2. Save the original file in a private folder on the server. It contains customer names and prices, which Workflow does not keep or show.
3. Set `WORKFLOW_SALES_CSV` to its full path and restart Workflow.
4. When Sales changes, export again over the same file and select **Refresh**.

- Use a complete export from the same business. The file does not say which site it came from, and a filtered list leaves orders out.
- A booking task closes when a person confirms it, when the order is cancelled in the export, or when the order is sent and also appears in Demand Desk. An order that is only missing from the file proves nothing, so its task stays.
- The file must be an unchanged Sales export with up to 10,000 orders and 8 MB. Exports from the Sales demo are refused.
- To stop using it, remove the setting and restart.

## Save a nightly Operations report

Workflow includes the [Operations checks](operations.md) and runs them itself, so you do not need this. If you use the Operations app and want its own dated report each night, start it from its folder:

```sh
node server.mjs --watch --root /srv/site-data
```

Workflow uses the saved report while it matches the records. When the records are newer, Workflow runs its own check and says so under **Connections**.

**Next:** [the user guide](user-guide.md), or [all settings](settings.md) on one page.

## Training integration test

A Training manager can run the check from Account on a connected Training server. Workflow authenticates the configured non-viewer account and matches the site. Each test session gets its own in-memory board using the regular task rules. Its numbers are local to that run. Test tasks cannot appear on the shared board. Closing the check or signing out releases the board. Abandoned runs expire after two minutes. The test needs no restart or manual deletion.
