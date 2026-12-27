# Job profitability and reserve review

## What is covered

The launcher catalog has 13 applications. The Executive directory adds IT Helpdesk and Marketing. This is a source and ownership review, not certification of 15 live integrations.

| Owner | Use and unresolved boundary |
|---|---|
| Sales | Recognize complete generated order references only. A short order number may repeat. |
| Production Demand Desk | Match confirmed demand, material requirements and fulfillment. No job-level actual production consumption feed. |
| Purchasing Manager | Purchase commitments and receipt links. Neither is charged again as expense. |
| Shipping & Receiving | Match shipment lines, returns and billed units. |
| Accounting | Job labels, original journal lines, voids, credits, reversals, open documents and cash roles. Human review of allocation coverage required. |
| Operations | Existing quantity exceptions. Supplier quantities cannot assign shared bills to jobs. |
| Workflow | Manager checkpoint, signed-in review and isolated sensitivity calculations. |
| Maintenance | Downtime estimates cannot establish actual job expense. |
| Payroll | No export of individual pay. Loaded labor cost needs reviewed job allocation. |
| Training and Compliance & Safety | Constraints on scheduling, no inferred expense. |
| Employee Portal | No employee records collected. |
| Product Support | Warranty cases need evidence of booked costs. |
| IT Helpdesk and Marketing | Workspace activity and entered spend lack reconciled job links. |

## Manager exercise

Use the [receivables procedure](receivables.md) and its access controls. Review one isolated USD company snapshot with an authorized Ledger owner. Select every active invoice on each chosen job. Assign only journal entries supported by the job records. Verify all expenses, especially labor burden, equipment, scrap, freight and overhead. A shared invoice or job spanning several demands requires a separate allocation decision and is rejected.

From Accounting run this example against a synthetic snapshot, substituting the actual snapshot date, site and invoice journal IDs.

```sh
python src/order_economics.py sample.sqlite3 sample-site 2026-12-22 job-review.json 1 7
```

The tool opens the database in read-only mode and creates a new file. It checks journal balance, future postings, cash roles and the 1100 and 2000 document controls. It omits names, memos and employee details. Treat the file as confidential. The operator asserts the book, currency, date and site. Verify these independently. The file is unsigned. Do not distribute or use it for approval of transactions.

1. In Executive → Integration select the file. Preview and stage only the embedded Ledger v2 evidence as in the existing manager process. Complete the checkpoint. If unchanged, refresh.
2. Choose **Review job snapshot**. If the checkpoint has changed, resolve that first. Only the AR portion persists through staging. Job analysis is a separate read-only request that does not post or save the cash, scenarios or costs. Refresh clears the view. Remove the private file according to retention policy.
3. Trace the full Sales reference, demand, job and invoice IDs. Inspect underlying journal lines. Compare the scenario against the existing order and supplier reconciliation panels.
4. In the offline executive exercise choose Integration. The separate fictional job uses $1,850 revenue and $1,420 expenses. With $200 additional overhead, 10% expense reduction and $100 setup, the modeled result is $272. Delay collections 30 days to move an $850 receipt beyond the Jan 9 bill and expose a $250 shortfall.

## Calculations and safeguards

Ledger Revenue uses negative signed line sums. Expense uses positive signed sums. A void, credit or reversal follows the job of the original entry. The booked result subtracts posted expenses from posted revenue, excluding cash movements and purchase commitments. Jobs without positive expenses show unknown results. Unassigned expense activity is absolute movement across the whole book, not a cost pool. A booked result does not establish complete economic profit. Investigate tax differences and missing costs even when a job shows no flagged gaps.

The sensitivity form distributes **additional** whole-dollar overhead in proportion to positive expense, conserving integer cents by largest remainder with job ID as tie breaker. It rounds each hypothetical reduction to nearest cent, halves up, and deducts setup once across the selection. Savings and review exposures are not additive. This model neither books new costs nor optimizes the production schedule.

Cash starts from Ledger cash-role assets at the supplied cutoff. Outstanding supplier bills hit the later of their due date and day one. Selected future receipts shift by 0, 30 or 60 days. Bills precede receipts for a conservative daily low. Overdue collections and unselected receivables are excluded. Horizon starts on the snapshot date. No bank verification, future payroll, debt service, taxes, new activity, interest or probability estimation. Exposure ranking sorts by amount, without asserting recoverability.

Limits include the existing review caps and a 900,000-byte file. Large books require incremental export. No database migration. Remove the economics reader, exporter and matching assets together to revert. Retain the v2 checkpoint and protect backups.

## Validation and next gates

Run Accounting unittest discovery, Workflow Node 24 tests and scripts/layouts.mjs. With Ledger dependencies and CENTRAL_BACKUP_ON_START=0 run node scripts/economics-smoke.mjs. It uses aligned synthetic keys, generated Sales reference, completed Desk fixture, real Accounting test API, read-only exporter and Workflow review. Run scripts/network-smoke.mjs separately for the six-app flow. These are complementary tests. Automated production postings from Sales through to Ledger remain unverified.

Before wider use require authenticated snapshot identity, timing and completeness, production job cards, approved burden rates, shared cost drivers and reconciled payroll and commitments. Backtest collections before introducing probabilistic forecasts or investment recommendations.
