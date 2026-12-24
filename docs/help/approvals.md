# Approvals and limits

By default, one other person must approve what you submit. This guide shows how to review work, set spending limits and run the app on your own.

![The Approvals page lists every request, order, count, contract and budget that waits for a decision](../images/approvals.png)

## Review something

Open **Approvals**. The number in the sidebar is how much is waiting. You see requests, orders, stock counts, contracts and budgets in one list.

1. Open a row and check the supplier, the lines, the total and who asked.
2. Choose **Approve** or **Reject**.

Approvers and Admins can decide. Nobody can approve something that they wrote, last edited or submitted themselves, unless [Admins may approve their own work](#working-on-your-own).

A rejected request or order goes back to the person who made it. They can change it and submit it again.

### Decisions that are made elsewhere

A few reviews sit on their own page, where the evidence is:

| What | Where |
| --- | --- |
| Supply plans and forecasts | **Demand intelligence** |
| Responses to a problem | **Control tower** |
| Backup suppliers and continuity plans | **Scorecards → Continuity** |
| What-if plans | **Scorecards → Digital twin** |
| Supplier documents and qualification | **Scorecards → Qualification** |

## Set the rules

Admins choose **Settings → Edit rules**.

![The approval rules: who approves, the amount that needs a second approval and the largest order allowed](../images/approval-rules.png)

| Rule | What it does |
| --- | --- |
| Who approves submissions? | **Another person** keeps every approval independent. **Admins can approve their own** is for people who work alone. |
| Second approval at or above | From this amount, two different reviewers must agree. Allow for three accounts: the person who submits and two who review. |
| Maximum per purchase order | No single order can be submitted, approved or issued above this. An order of exactly this amount is allowed. |

Leave an amount blank to turn that rule off. A few details worth knowing:

- The number of approvals is set when something is submitted. Changing the rule later does not change what is already waiting.
- With two approvals, the item stays in the list after the first one. Either reviewer can still reject it.
- A draft above the maximum can be saved, so you can work on it. It just can't be submitted.
- The rules look at one document at a time. To limit what a department spends in total, use [budgets](budgets-and-reports.md#budgets).

## Working on your own

If you are the only user, choose **Just me** when you create the workspace, or set **Who approves submissions?** to **Admins can approve their own**.

You can then finish everything yourself: requests, orders, stock counts, contracts, budgets, supplier documents, plans and scenarios. On an order, **Place order** saves, submits, approves and issues it in one press. The record still shows each step and that you did it.

- The maximum per order still applies.
- It can't be combined with a second approval.
- Only Admins get this right. If others join later, their work still needs a reviewer.
- Choose **Another person** to go back to independent approval at any time.

> [!TIP]
> Even alone, the maximum per order is a useful guard against a slipped decimal point.
