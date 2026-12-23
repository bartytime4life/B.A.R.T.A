# Buying and approvals

## Bring your list into an empty workspace

1. Set company and currency first. Create any additional warehouse and bin locations you intend to use.
2. Open **Suppliers → Import list**. Download the template and save your populated copy as UTF-8 CSV. The name is required. Check for duplicates that differ only by spaces or capitalization.
3. Repeat in **Inventory → Import list**. Provide SKU, name and supplier. On-hand quantities become opening stock in the named bin or `MAIN/GENERAL`. Identify lots and serials before using tracked stock.
4. Review the preview. Fix flagged rows in the file and try again. Each upload accepts up to 2,000 rows, saves as one batch and leaves existing suppliers and SKUs unchanged. Verify one supplier, item, opening quantity and bin before continuing.

Automatic requests start off for imported items. Review lead time, order multiple and reorder settings before enabling them. [Review replenishment rules](../../REFERENCE.md#inventory-and-automatic-replenishment).

## From request to issue

| Stage | Person | Action and evidence |
| --- | --- | --- |
| Requisition | Requester or Buyer | Enter the need, due date and estimated cost. Submit and note the request ID. |
| Review | Approver | Check purpose, price and budget. Approve or reject with feedback. A rejected request must be revised. |
| Sourcing | Buyer | Compare supplier pricing and lead times. For a competitive event use [Sourcing and RFQs](../../REFERENCE.md#strategic-sourcing-and-competitive-rfqs). Record the chosen offer. |
| Order | Buyer | Create the purchase order from the approved request. Check supplier, units, destination, due date and funding. Save the draft and submit. |
| Authorization | Approver | Review the order separately. Approval of the request alone does not issue an order. |
| Issue | Buyer | Choose **Mark issued** and confirm the status in Activity. Confirm delivery of the order to the vendor through your agreed channel. |
| Delivery | Receiver | [Post a receipt](Receiving.md). Compare the open quantity with the supplier’s remaining commitment. |

For office supplies or services, mark **Not for production** on the relevant lines. For recurring nonproduction items set **Not used in production** in Inventory rules. This helps Operations distinguish intentional purchases from missing production links.

## Choose a review policy

In **Settings → Edit rules**, the Admin selects a policy. Keep individual logins so Activity identifies each decision.

- **Another person** is the team default. The author, most recent editor and submitter cannot approve their own submission. A second-review threshold requires two distinct reviewers at or above that amount. The first approval leaves the document pending.
- **Admins can approve their own** supports a solo operator. The Admin can also review their own budgets, counts, qualifications, corrective plans and supply decisions. Other roles still need a reviewer. **Place order** records the draft, submission, approval and issue together. **Save draft** leaves the decision open. Solo mode cannot be combined with a second approval.
- **Order maximum** applies even in solo mode. For example, at a $5,000 maximum, $5,000 is allowed and $5,001 can only be saved for revision. A second-review threshold of $2,000 in team mode requires two approvals at exactly $2,000. These amounts are examples.

The required review count is set at submission. **Return to draft** clears approvals. Resubmit after edits. A per-order limit does not replace departmental [budget controls](../../REFERENCE.md#department-budgets-and-production-forecasts).

## Correct the record

A requester can withdraw their own unconverted request. Buyers can withdraw eligible requests. If an order was cancelled, inspect the original requisition and use **Reopen request** when available. If Ledger has an active bill, Finance must resolve it there before cancellation. For a short shipment with no balance coming, use **Close short** with a reason after checking the supplier’s confirmation.

[Roles and access](../../REFERENCE.md#permissions) · [Supplier portal](../../REFERENCE.md#supplier-portal) · [Common problems](Help.md)
