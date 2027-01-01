# User guide

## Set up once

1. **Settings.** Enter the business name, how often you pay, the first day of your workweek, your federal deposit schedule and your state unemployment rate and wage base. The rate is on the notice your state sends.
2. **Settings, Payroll service.** Choose who files taxes and pays people. For ADP or Paychex, add your company code or client ID and check the pay codes with the service.
3. **Account.** Give each person their own account.

   | Role | Can do |
   | --- | --- |
   | Owner | Everything, including settings and accounts |
   | Preparer | People, hours, drafts, files, marking as paid and recording tax payments. Can't approve |
   | Approver | Return or approve a payroll, and download files |
   | Viewer | Look and download files. This includes everyone's pay |

   **Make a recovery code.** An owner makes one under **Account**. If you forget your password, choose **Forgot your password?** on the sign-in page and enter the code. It works once, so make a new one afterwards. Write the code down with your username and lock it away, not on this computer. Anyone who has both can sign in as you. Without a code or a second owner, nobody can let you back in.

4. **People.** Add each employee, then use **Change pay** and **Change taxes**. Copy the tax details from a 2020 or later Form W-4.
5. **Amounts from before.** If you start partway through a year, enter what each person was paid and had withheld earlier in that year. Without it, the yearly tax limits are wrong. For more than a few people, choose **Import amounts from before** on **People** and give it a CSV file with one row per person: **Employee number** or **Employee name**, **Gross pay**, and the year-to-date columns your old system's report has. A column you leave out counts as zero, and one wrong row stops the whole file.

6. **Time off plan** (optional), on each person's page. Enter the hours they have left, how many they earn for each regular payroll or for hours worked, and the most they can keep. Leave the balance empty in a later plan to carry it on.

If you work alone, an owner can turn on **Sole-operator mode**. Payroll then lets one person prepare and approve, and records it on the payroll.

If two people share the work, let the preparer enter pay and tax changes. An owner who enters a raise can't approve the first payroll that uses it.

## Run a payroll

1. **Payrolls, Start payroll.** Check the period and payday.
2. Enter all hours worked in each workweek, or use **Import hours** with the file from [Employee Portal](files.md#from-employee-portal) or a time clock. Hours over 40 in a week become overtime. A workweek belongs to the period in which it ends.
3. Fix everything under **Fix before you submit** and read **Worth a second look**.
4. **Submit for approval.** The amounts are now frozen.
5. Someone else opens the payroll, reads **Changed since the last approved payroll**, compares each change with the signed letter or form, and chooses **Approve**. It can't be anyone who helped prepare this payroll, or who entered a pay rate, tax details or a deduction that it uses for the first time.
6. Pay people through your bank, by check or through your service. Then choose **Mark as paid** and enter the check numbers or bank reference.
7. Download the journal file and enter it in your accounting program. In Ledger, choose **Journal**, **New entry**, **Fill in from Payroll**. You can do this as soon as the payroll is approved: Ledger's **Make payday** then shows this payday and its cost, and tells you whether the bank balance covers it.
8. **Taxes** lists what is due and when. Pay on the agency's site, then record the confirmation number. Under **Paid**, choose **Journal for Ledger** and fill in an entry from that file the same way, so the taxes you owe go down in your books too.

## Time off

Enter paid time off and sick hours in the payroll. The balance changes when the payroll is approved, and the pay stub shows hours before, earned, used and left. **Reports** lists what everyone has left. Payroll warns when somebody takes more than they have, but doesn't stop you.

For somebody on a salary, time off lowers the balance and changes no pay. A reversed payroll gives the hours back. A new plan has to start after the last approved period, so balances on old pay stubs stay the same.

## When a service pays

Submit the payroll and download the hours file for your service. When the service has worked out its amounts, upload its register under **Compare**. Payroll shows each difference. Choose to use the service's amounts, then approve. Those taxes are left off the **Taxes** page because the service pays them.

## Fix a mistake

- **Before approval:** use **Return to draft**, correct it and submit again.
- **After approval:** an approved payroll never changes. **Reverse** makes an opposite payroll that also needs approval. Then run the period again. A reversal corrects the records only. You still have to recover the money.
- **Missed hours or a bonus:** start an **extra payroll**. Late hours count toward overtime in the week they were worked.

## Year end

**Reports** has the figures behind Forms 941 and W-2, and a download for the year. Give it to your accountant or payroll service. Payroll does not file forms.
