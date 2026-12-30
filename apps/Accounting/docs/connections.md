# Connect Ledger to other accounting software

Each system requires whoever runs Ledger to register it once as an app. That gives an ID and a secret, which stay on your server. After that, every business on your server can connect its own account.

**Status:** each connection is written from the vendor's documentation and public code, and tested against sample answers in that shape. None has been tried with a real account yet. Test each one with a trial company and compare the result with that system's own trial balance before offering it to a business.

## Set up a system

1. Register an app on the site below. For the redirect or callback address, enter `https://` + your Ledger address + `/connect/callback`.
2. On the server, copy `deploy/connections.env.example` to `deploy/connections.env`, run `chmod 600 connections.env`, and fill in the ID and secret.
   On Windows, put them in `C:\ProgramData\Ledger\settings.env` instead, using the names in `connections.env.example`.
3. Run `docker compose up -d` in `deploy`, or on Windows `Stop-ScheduledTask Ledger; Start-ScheduledTask Ledger`. The system then shows **Connect** under **Chart of accounts → Import**. Systems without keys show **Use files**.

| System | Register at | Know before you start |
| --- | --- | --- |
| QuickBooks Online | [developer.intuit.com](https://developer.intuit.com) | Accounting scope. Development keys work only with sandbox companies, so set `LEDGER_QUICKBOOKS_SANDBOX=1` with those. Live companies need production keys |
| Xero | [developer.xero.com](https://developer.xero.com) | Web app. New apps start on a [free plan](https://developer.xero.com/faq/pricing-and-policy-updates) limited to 5 connected organizations. Ledger disconnects after reading, which should free the place |
| FreshBooks | [freshbooks.com/api](https://www.freshbooks.com/api/authentication) | Add the read scopes for profile, reports, clients, invoices, bills and bill vendors |
| Wave | [developer.waveapps.com](https://developer.waveapps.com) | The business needs a [Pro or Wave Advisor plan](https://developer.waveapps.com/hc/en-us/articles/50682277703188-3-Authentication). Wave doesn't share unpaid bills |
| Zoho Books | [api-console.zoho.com](https://api-console.zoho.com) | Server-based app. Turn on multi-DC for customers outside the US |
| Sage Accounting | [developer.sage.com](https://developer.sage.com/accounting) | Read-only access |
| NetSuite | Setup → Integration → Manage Integrations, in NetSuite | Turn on authorization code grant and REST web services. An integration made this way belongs to one NetSuite account |
| Business Central | [entra.microsoft.com](https://entra.microsoft.com) | Multitenant web app with the delegated permission Dynamics 365 Business Central → Financials.ReadWrite.All. Ledger found no narrower read-only permission, but only sends read requests |
| Odoo | Nothing to register | The user pastes an API key. Works with `odoo.com` addresses, Odoo 19 or later, and only on [Custom plans](https://www.odoo.com/documentation/19.0/developer/reference/external_api.html). Delete the key in Odoo afterwards |
| QuickBooks Desktop | Not available | Files only |

## What Ledger does with the access

- The person approves access on the other system's own site. Ledger never sees that password.
- The access key stays in memory for at most ten minutes. Ledger reads once, then discards the key and asks the system to cancel it where that is supported. If someone approves access but doesn't finish, Ledger can hold the key for one more minute, only to cancel it.
- The company's change history records who read which system.
- An owner or bookkeeper can connect. An accountant can't.

## Limits

- One company at a time, as of today, in US dollars. For an earlier day, use files.
- Ledger assumes a calendar year when separating this year's income from earlier years for FreshBooks, NetSuite and Odoo.
- Up to 1,000 accounts, 5,000 new contacts and 1,000 unpaid documents.
- Past transactions, products, attachments and payroll don't come across.

### Payroll job coverage

Under Ledger answers choose “How much imported payroll expense has no job?”.
This read-only check uses the loaded journal through today, independent of the report range.
It totals expense lines on linked imports, excluding entries reversed by today. It reports
whole-entry job assignments only. Review remapped accounts and private Payroll splits separately.
A missing source list gives no answer. No employee data is requested. There is no migration.

### Recent entries

Choose Recent entries or bookmark the company-relative recent link to open the newest 50 journal entries directly. Each page reads one coherent snapshot with current whole-entry labels. Posting number order differs from effective date. Later additions do not shift the older-entry cursor. Reload Latest after a restore. Use full books for date-range totals, reversal relationships and reconciliation. The local path is /recent and the hosted path is /c/{company}/recent. No schema change.

### Posted period report

Open `/period` locally or `/c/{company}/period` after signing in. Bookmark the
direct URL to skip loading full books. Optional start and end dates are inclusive
ISO calendar dates. Income uses movement. Assets, liabilities and equity include
all postings through the end date. Open each trial balance row to inspect signed
opening and movement. Corrections take effect on their own posting dates.
The page reads a fresh snapshot, grouped by account, with work proportional
to journal history. It does not replace the detailed reports or show cash forecasts.

### Job review

Open Job review from the period report. This separate all-date view applies current
job labels to posted revenues and expenses, including credits, voids and reversals.
Use the latest posting link to inspect the related journal page. Open unassigned
payroll references in groups of 50. Some imports are shared overhead. Check with
the responsible person before changing any allocation. This page has no write
actions, compensation breakdown, estimates or certification of cost completeness.

### Contention

Within one server process, ordinary saves and heavy report reads share the
same per-file lock. A waiting save takes no SQLite write reservation. The wait
can still exceed interactive targets. The lock has no fairness guarantee and
does not cover separate processes, direct SQL or every administrative route.
Keep the same request identifier when verifying an interrupted submission.

### Open balances

Follow Aging from Period report or open `/aging?asof=2026-01-31` within the
local or signed-in company. This view uses posting dates and the current
document labels. It reconstructs payments including allocations moved to the
undo table, reversals, credits, refunds and voids. Age starts after the due date.
Party and type narrow the 50-row list only. Totals compare the entire company
to receivables 1100 and payables 2000. A manual control entry can cause a
difference. Investigate the original records without changing them here.
The scenario assumes overdue amounts settle immediately and all others on
their due dates. It omits other cash flows and is withheld on discrepancies.

### Report queue

For one process and book, saves and heavy readers wait in arrival order
within their own queues. Up to four waiting saves may run ahead of a waiting
reader. The period page stops waiting after 20 seconds or when 16 reads are
queued. On a 503 retry later. This timeout does not interrupt a running query.
Unfiltered periods sum journal lines directly. Date filters still use journal
dates. No schema, database journal mode or posted amounts change.

### Hosted payroll review

An owner can open Review import from Job review. Claim, acknowledge, request
evidence, escalate or propose a resolution. Reopen a proposal to continue.
Steps append to the existing company audit log with the signed-in actor,
time and import identity. No notification is sent. The latest 50 are shown.
Use company history for older records. A stale form requires a refresh.
After assignment or reversal the direct review URL shows history only.
Actions never approve a payment, allocate wages or close an accounting period.
The standalone edition has no signed-in reviewer and stays read-only here.

### Follow the source

Expand a job to see income and expense by account and the latest posting in
each. Expand its journal row to see recorded purchase order or shipment line
IDs, original documents, allocations, credit and refund links, voids and
reversals. Links open the original journal page within this company. Source
line IDs are stored references, not current remote data. The current job
label can change. A settlement is not a second expense. The view cannot
establish complete job profit.

### Review and upgrade notes

A backdated void offsets the original amount on its own date. If a later
payment precedes its reversal, a negative interim balance is possible. Inspect
the dated events before using the report. The scenario stays hidden until
negative balances and control differences are resolved.

On initialization, three additive indexes support reverse lookups on
documents.void_entry, credits.refund_entry and undone_payments.document.
Measure first-open time and free space on a disposable copy before rollout.
Older readers can ignore the indexes. Preserve the original backup.
