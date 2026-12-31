# Why Payroll is built this way

This page has the review of the Business Suite and of leading payroll systems that came before the code. It was written in December 2026.

## What the suite already does

Thirteen repositories were read. They have since moved into this one, and the links lead to their folders.

| App | What it means for Payroll |
| --- | --- |
| [Accounting (Ledger)](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | It deliberately works out no pay. It reads Payroll's journal file for each payday, and somebody checks and posts the entry. Its starter chart already has Checking 1000, Payroll liabilities 2300, Wages 6500, Payroll taxes 6550 and Travel 6600. Payroll uses those by default |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | It takes tasks from other apps and drops repeats. Payroll uses it for approval and tax reminders |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) and [Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) | The closest models: accounts, roles, history, a sample mode, and Workflow tasks without private details. Payroll adapts Training's page style, accounts and launcher |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) and an older version of it | Labor is a dollar amount on a job, not hours by employee, so it can't feed payroll |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | The model for pushing records to Ledger through an outbox. Ledger accepts only a fixed set of apps, and Payroll is not one |
| [Purchasing](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | The model for separating the person who asks from the person who approves |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales), [Shipping & Receiving](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving), [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | No employee pay or hours |
| [Employee Portal](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Employee-portal) | Empty when this was written. Employees now enter weekly time sheets there, and Payroll imports the approved hours |
| [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) | It had a fixed list of apps without Payroll. It now backs up Payroll's records, and its suite setup installs and updates the app |

The gap is clear: **no app recorded hours, and no app worked out pay.** Payroll therefore owns pay, tax details and payroll runs, and accepts hours from outside.

It follows the suite's shared rules: whole cents, half rounds up, one app owns each kind of record, a person approves every payment, sole-operator mode is off until an owner turns it on, and an AI model never approves or does the arithmetic.

## How leading systems are set up

| What they do | Example | What Payroll does |
| --- | --- | --- |
| Treat a payroll as steps with a cutoff, not a form you can edit | Gusto goes from pay period to review to submission days ahead, and [a submitted payroll is hard to cancel](https://docs.gusto.com/embedded-payroll/docs/payroll-fundamentals) | Draft, waiting for approval, approved, paid. Database rules block changes after approval |
| Run bonuses and corrections off cycle | Gusto's off-cycle payrolls, same source | Extra payrolls, and reversals that need approval too |
| Take hours by file with codes set up in advance | ADP's paydata batch and Paychex's [Standard Payroll Import](https://myapps.paychex.com/pngHelp_static/helpHtml/SPI_Specification_Sheet.htm) | Files for both, with your own codes in Settings |
| Let you match columns | Gusto's [CSV import](https://support.gusto.com/article/999914471000000/Run-payroll-with-CSV-upload) | One plain hours file |
| Post one summary journal for each payday | QuickBooks Online takes [a journal file](https://quickbooks.intuit.com/learn-support/en-us/help-article/import-export-data-files/import-journal-entries-quickbooks-online/L4tQBwbs7_US_en_US) | One balanced journal, never one line for each person |
| Pay people and file taxes for you | The full-service offer | Left to them on purpose |

## The main decisions

**Leave money movement and filing to a service or to you.** A missed tax payment or a leaked bank file costs far more than this app could save. So Payroll holds no bank or Social Security numbers and makes no bank transfer file.

**Support two ways of working.** Payroll can work out the amounts, or check a service's amounts against its own. The check catches wrong hours and rates before anyone is paid, and suits a business that already has ADP, Paychex or Gusto.

**Show the approver what changed.** A raise, a new employee or a changed deduction is listed with who entered it. Quiet changes to pay are how payroll fraud and mistakes get through.

**Work out balances, don't store them.** Hours left come from the dated plans and the approved payrolls each time. So a reversal gives time off back, and every balance can be explained.

**Keep dated details.** A raise is a new entry with a start date, so an old payroll can always be explained.

**Don't guess at state tax.** Fifty states with yearly changes need upkeep that this project has no source for yet. You enter the rate or amount.

**Store no unsaved forms.** Other suite apps keep drafts, which can be copied to Google Drive. Payroll forms hold wages, so an update waits for open forms instead.

**Refuse unknown years.** Payroll won't use 2027 tables for a 2028 payday.

## Sources for the numbers

| Rule | Source |
| --- | --- |
| Federal income tax, percentage method for automated systems | IRS Publication 15-T, [2027](https://www.irs.gov/pub/irs-pdf/p15t.pdf) and [2026](https://www.irs.gov/pub/irs-prior/p15t--2026.pdf) |
| Social Security 6.2% up to $184,500 in 2026 and $192,300 in 2027, Medicare 1.45%, Additional Medicare 0.9% over $200,000 | [IRS Topic 751](https://www.irs.gov/taxtopics/tc751) and [Publication 15](https://www.irs.gov/publications/p15) |
| Bonuses at 22% | [Publication 15](https://www.irs.gov/publications/p15) |
| Deposit dates | [IRS Topic 757](https://www.irs.gov/taxtopics/tc757) |
| Federal unemployment tax | [IRS Topic 759](https://www.irs.gov/taxtopics/tc759) |
| Overtime on bonuses promised for work | [Labor Department Fact Sheet 56C](https://www.dol.gov/agencies/whd/fact-sheets/56c-bonuses) |
| Qualified overtime in W-2 box 12, code TT | [IRS notes on the 2026 forms](https://www.irs.gov/node/41536) |

The tax tables were read from the IRS files, compared with a second published copy, and are tested so that each bracket starts at the tax where the one below it ends.

## Next, in order of value

1. Run it beside a real payroll for two paydays and compare.
2. Try each service's file in a test account.

### Ordering rapid edits

The store assigns one logical UTC timestamp to a write and its activity entry under the SQLite writer lock. If two writes share a millisecond, the later revision advances by one millisecond. This keeps deduction changes distinct from approvals across connections and restarts. If the computer's clock was fast and is then set back, new entries continue one millisecond after the last one until the clock catches up, so their order stays right but their times read ahead. Payroll keeps working. Existing history is never rewritten. A prior ambiguous timestamp needs independent review.
