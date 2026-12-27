[Central Storage Backup](../README.md) / Customer tour

# Find the original order before the truck leaves

At Prairie Cycle Works, a fictional bicycle shop, Shipping has 24 wheels ready. Sales order **#1042** now says **12**. The buyer is on the phone. Can the team see what the order said this morning without rolling back everyone’s work?

[Download the offline walkthrough](https://github.com/bartytime4life/B.A.R.T.A/raw/refs/heads/main/apps/Business-Central-storage-Backup/docs/demo.html) · [Share the one-page brief](customer-brief.pdf) · [Try the recovery code](#run-a-real-recovery-with-sample-data)

Open the downloaded HTML file in a browser. Use the four numbered buttons to move between stages. **Print customer brief** produces a handout. The walkthrough simulates the decisions with fictional records and never connects to your apps.

## 1. Find the morning archive

At **9 AM**, the shop’s signed-in Windows account runs the scheduled backup. Open **Backups** and look for **Local backup verified**. In the sample below, the database list includes Sales, Purchasing and Shipping. That gives the operator a reason to look for the earlier order in this ZIP.

![Sample backup panel showing the 9 AM archive and the three databases it contains](images/backups.png)

![The nine o'clock backup keeps 24 wheels. Someone changes the order to 12 later.](images/morning-order.png)

A ZIP alone cannot tell you whether an order was already wrong. Check the time and the database list before choosing a recovery point. A project listed as empty has no records to recover.

## 2. Check the second copy

At **9:05 AM**, OneDrive shows **Verified in sync folder** in Central. That tells the operator the second local file passed verification. To rely on it after a disk failure, first confirm the upload in OneDrive. [Set up a second destination](backups.md#keep-a-second-copy).

## 3. Recover without replacing current records

At **10:15 AM**, the team notices the quantity change. The operator follows the [recovery commands](recovery.md#recover-to-a-new-folder) to verify a trusted archive and extract it into a **new directory**. Those example commands select the latest ZIP. To recover an earlier version, select the archive from before the change.

| Order #1042 | Morning copy | Current order |
| --- | ---: | ---: |
| Wheels | 24 | 12 |

The team now knows the quantity changed. The buyer still needs to confirm which number is correct. The recovery command extracts the archive. It does not merge individual orders into a running app.

## Run a real recovery with sample data

Use a [downloaded copy of this repository](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and Python 3.13 or later. Extract the ZIP, open PowerShell in its `apps/Business-Central-storage-Backup` folder and run the command below.

```powershell
python docs/recovery_demo.py
```

[The demo](recovery_demo.py) creates a small SQLite database in a temporary folder, keeps the connection open during backup, changes the order and unpacks the verified ZIP into another folder. It checks both values and removes its sample files. It uses Central’s archive and recovery functions with a simplified order table. It does not install the suite, scan your projects, schedule tasks or contact a cloud provider.

```text
Original order       24 wheels
Edited order         12 wheels
Recovered order      24 wheels
Current order        12 wheels
```

## What if the change was still a draft?

For an unfinished form, check **Google Drive draft sync** when draft sharing is connected. In this sample, Sales has two active drafts and its first retry is pending. Purchasing and Shipping have verified theirs. **Sync history** lets you check which computer reported a delay and when it cleared.

![Sample draft sync results with Sales pending a retry and two other apps verified](images/drafts.png)

A draft can help someone resume an edit. It cannot replace the saved order database. [See draft setup and privacy guidance](drafts.md).

## Pilot checklist

- [ ] Choose a test PC, a Windows account and a non-sensitive sample order. Record its quantity.
- [ ] [Set up Central](install.md), choose **Back up now** and check the expected database appears in the verified set.
- [ ] Make a controlled change in the test workspace. Keep the original ZIP.
- [ ] If you need protection from disk loss, confirm a separate protected copy is available and can be downloaded.
- [ ] Ask another operator to verify and recover the original ZIP into a fresh folder. Keep recovered apps isolated from live paths and services.
- [ ] Record how long it took to find the original value. Confirm the current order still shows your change.
- [ ] Assign someone to review failures and storage space. Agree on how long to keep the unencrypted archives.

[Windows installer and checksums](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) · [All guides](README.md)

## Try the other teams’ demos

Choose a question your team hears often. On GitHub, select **Download raw file** for the interactive example and open the saved HTML in a browser. Each exercise runs independently with fictional records.

| Customer question | Offline example | Printable overview |
| --- | --- | --- |
| Where are the rest of my bikes? | [Sales order review](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/order-review.html) | [Sales PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/sales-brief.pdf) |
| Which delivery dates depend on new parts? | [Demand Desk supply comparison](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/compare.html) | [Planning PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/buyer-brief.pdf) |
| How much of the order is still open? | [Purchasing Manager partial delivery](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/Tour.html) | [Purchasing PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/brief.pdf) |
| How many tires arrived undamaged? | [Shipping & Receiving dock count](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/bartytime4life-Shipping---Receiving/docs/dock-count.html) | [Dock PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/bartytime4life-Shipping---Receiving/docs/brief.pdf) |
| Why flag a bill below the order total? | [Operations invoice review](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/bill-review.html) | [Operations PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/Operations-brief.pdf) |
| What does the customer owe after a deposit? | [Ledger payment example](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/payment.html) | [Ledger PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/ledger-overview.pdf) |
| Who’s following up on the late delivery? | [Workflow shift timeline](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/late-delivery.html) | [Workflow PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/workflow-brief.pdf) |
| What did the repair cost in parts? | [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/demo.html) | [Maintenance PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/brief.pdf) |
| When is the next inspection due? | [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/demo.html) | [Compliance & Safety PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/brief.pdf) |
| Did the assessment change the renewal date? | [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/demo.html) | [Continuing Education & Training PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/brief.pdf) |
| Who may approve Friday’s payroll? | [Payroll](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Payroll/docs/demo.html) | [Payroll PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Payroll/docs/brief.pdf) |
| What does a new hire need to do today? | [Employee Portal](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Employee-portal/docs/demo.html) | [Employee Portal PDF](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Employee-portal/docs/brief.pdf) |
