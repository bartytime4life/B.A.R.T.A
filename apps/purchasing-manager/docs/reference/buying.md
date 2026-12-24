# Buying in detail

Every rule behind requests, orders, sourcing, contracts and suppliers. For the everyday steps, start with [Requests and orders](../help/requests-and-orders.md).

## What each role may change

Internal members share purchasing records. Supplier users receive a separate order view scoped to their supplier organization. There is one purchasing organization, one workspace currency and one shared production plan.

| Role | Permitted changes |
| --- | --- |
| Admin | Team, workspace and all workflows, subject to independent approval unless [working alone](#working-alone) |
| Requester | Submit requests and revise own rejected requests |
| Buyer | Requests, sourcing, quotes, suppliers, contracts, order drafting and issue, demand decisions, return authorizations, supplier responses and CSV import |
| Approver | Approve or reject budgets, requisitions, purchase orders, contracts and count adjustments |
| Receiver | Record receipts, movements, transfers, cycle counts, physical audits and return shipments |
| Quality | Inspect deliveries, record supplier responses and verify corrective actions |
| Finance | Manage cost centers, propose budgets, assign funding, manage invoices, confirm opening costs and vendor credits |
| Planner | Manage base plans, forecast scenarios, demand decisions and CSV import |
| Viewer | Read only |
| Supplier | Respond to own released orders, announce shipments, submit invoices and exchange order messages |

## Requests and orders

Requisitions start in the approval queue. A buyer can record quotes on an approved request or run an RFQ, then create a PO. A PO draft requires submission and independent review before issue. The author, most recent editor and submitter cannot review their own document, including Admins. Rejected documents can be revised. Review actions appear in Activity. Sending orders to vendors and moving money happen outside the app.

If a supplier will not deliver the rest of a partly received order, a buyer can choose **Close short**. The received quantities become final, the order total and incoming supply follow them, and the original quantities stay visible. For a tracked item in automatic mode, a remaining shortage can create a new request for approval. After an order is cancelled, a buyer can open its request and choose **Reopen request** to order again.

Requesters can withdraw their own requests, and buyers can withdraw any request that has no order yet. A receiver can undo a delivery recorded by mistake from the order. Its units leave stock and the order waits for them again. Undo is refused after the stock has been used or moved, after a paid invoice recorded here covers it, or for receipts recorded before this option was added.

Supplier names that differ only in capitals or spacing are treated as the same supplier.

## Saving at the same time

The server checks every write against the current workspace revision. A form saves normally when others have changed unrelated records. If someone changed the same record, the save is refused and the form stays open with your entries so you can copy them before reopening it. While a form is open, the app defers automatic refresh, and closing it with unsaved entries asks for confirmation. The shared database is designed for one small team on one server.

## Approval rules and spending limits

Admins can open **Settings → Edit rules**. Both amounts use the workspace currency. A blank second-review threshold keeps one independent approval for every submission. A blank order maximum leaves the order size unrestricted.

- At or above the second-review threshold, a requisition or purchase order needs two different independent reviewers. Allow for at least three accounts including the submitter. The first approval leaves the document in the approval queue. Either reviewer can reject the document before final approval.
- The review count is set at submission. Previously submitted documents keep their existing requirement. A rejected document must be revised and submitted again.
- The per-order maximum applies when submitting, approving and issuing a purchase order. An order exactly at the maximum is allowed. Buyers can save larger drafts for revision. **Return to draft** clears reviews and requires a new submission. Existing activity records remain available.
- These controls apply to each document individually. They do not track cumulative budget usage or convert amounts when the workspace currency changes.

### Working alone

By default another person must approve everything you submit. If you are the only user, choose **Just me** when you create the workspace, or open **Settings → Edit rules** and choose **Admins can approve their own**. Admins can then approve everything they submit: requests, orders, count adjustments, contracts, budgets, supplier evidence and qualification, corrective plans, alternate sources, continuity plans, supply plans, scenarios and control tower responses. You still press Approve or Review on each one, and the record shows who did it. On a purchase order, **Place order** saves, submits, approves and marks it issued in one press, and Activity records each step. **Save draft** keeps the order for later. The order maximum still applies. Other roles still need another reviewer. This setting cannot be combined with a second approval. Choose **Another person** to return to independent review if others join.

## Competitive RFQs

1. Open **Sourcing & RFQs** and select an approved requisition. The quick quote path is still available. For a competitive event, choose **Start RFQ**, enter the scope, selection criteria and closing date, and invite at least two distinct suppliers. Use the exact supplier names from Scorecards.
2. **Download RFQ** generates a document to distribute externally. Buyers record each supplier's quote reference, validity, lead days, freight, terms and line prices. Supplier communication and receipt of bids happen outside the app. This is an internal bid register. All workspace members can view the bids.
3. Bids are accepted through the closing date in the server's local time. A revised bid replaces that supplier's previous offer and keeps its history. Prices use the workspace currency. Compare total cost including freight, line prices, earliest delivery, past on-time rates and risk. Export the comparison to CSV. The order of offers reflects total price. The buyer chooses the winner.
4. Close bidding after all invited suppliers respond or on or after the closing date. Choose **Select** on a valid offer, record the selection rationale and delivery date, and optionally attach a supplier agreement. A single response can be awarded after closing. Cancel the RFQ with a reason to restart if no offer is suitable.
5. An award creates one draft PO for all lines. Quoted freight becomes a separate service line. Receive that line when applicable and avoid duplicating it in landed charges. Awarded prices and quantities are locked. Submit the PO for independent approval. Issue it before the bid expires. To change the award before receipt, cancel the uninvoiced PO and return to the closed RFQ.

The sourcing summary compares the original requisition estimates with current award totals, including unissued drafts. This difference is a planning measure. The separate PPV report measures received purchases. Demand Desk displays RFQ progress by material, the awarded supplier, the linked PO, and supplier contract balances. Only issued orders enter scheduled supply.

## Contracts

1. A Buyer or Admin creates a draft in **Contracts** with supplier, effective dates, spending ceiling and document reference. Submit it to **Approvals**. An Approver or Admin who did not prepare or submit that draft can approve it or send it back with a reason.
2. After approval, record the signed document reference. The actual signature is collected externally. A signed contract becomes available on its start date. Existing contracts from earlier versions are treated as signed. Agreements within 30 days of expiry appear in notifications.
3. Select a contract on an RFQ award or ordinary PO. Supplier and dates must match. Pending and approved POs reserve capacity. Issued, in-transit, partial and received orders consume their full PO value. Returning to draft, rejection or cancellation releases the reservation. The ceiling applies only to linked orders. Review the linked orders and history from the contract detail.
4. **Renew** creates a separate draft with its own approval, signature and spending ceiling, starting after the old term. **Terminate** records the reason and blocks new commitments under the agreement. Existing issued orders remain in the receiving workflow.

## Supplier performance and risk

Open **Scorecards** for all-time metrics by exact supplier name. Search by supplier, material ID or PO number. Select a supplier to inspect delivery history, purchase price variance (PPV) and previous risk reviews. Select an order in either table to review its source document. The list, delivery history and PPV lines have separate CSV exports.

- **On-time rate** divides orders fully received by the due date by all orders completed with known dates plus outstanding overdue orders. An order counts once, even with partial deliveries. A receipt on the due date qualifies. Open orders due today or later, cancellations and completed orders with unknown receipt dates stay outside the denominator. A dash means no eligible observations.
- **Purchase price variance** uses cumulative received quantity times the difference between PO unit price and the positive SKU estimate captured at issue. If no positive estimate exists, a single matching approved requisition line with a positive price supplies the benchmark. Match by SKU and unit, or item description and unit for non-stock purchases. Later price edits leave the benchmark unchanged. Costs above benchmark are positive. The calculation excludes landed charges and rounds each line to cents. Older orders without benchmarks display a dash and are excluded from net variance.
- **Risk reviews** are available to Buyers and Admins. Choose Watch or High, record the next action and set a follow-up date. The notification panel links to due reviews. Mark Reviewed to clear a manual flag and preserve the review history. Overdue orders automatically trigger Watch unless the supplier is already High. Unreviewed means no manual assessment has been recorded.
- **Demand Desk** displays delivery, open PO and risk information under Live inventory. The action queue flags Watch and High suppliers. Risk ratings are advisory. Qualification holds separately restrict new commitments. Review notes stay in Purchasing Manager.

## Supplier qualification

1. Open **Suppliers → Qualification** as a Buyer, Quality user or Admin. Enroll a registered supplier. Choose 1–20 distinct requirements, including any certificates, general documents and up to one insurance coverage with a minimum limit. Check these carefully before saving. Requirements are fixed at enrollment.
2. The linked supplier can open **Compliance documents** in the portal. Complete the business profile and upload a PDF, PNG or JPEG up to 3 MiB per submission. A Buyer or Admin can enter this information on the supplier's behalf. Certificates and insurance require expiration dates. Upload replacements as new versions.
3. A Quality user or Admin other than the uploader reviews each file. Confirm coverage with the insurer or broker independently, then record the check date and private confirmation reference. The app checks dates and minimum coverage. It does not contact insurers, authenticate certificates or scan attachments for malware. Return incomplete submissions with feedback or revoke invalid evidence.
4. An Approver or Admin independent of the submissions can qualify the supplier once all requirements are current. Record a reason and next review date. Suspend a qualified supplier before editing its profile. Changing legal identity requires fresh evidence.

Enrollment immediately blocks new PO submissions, approvals, issues, RFQ awards and contract signatures until qualification. Admins can extend this rule to all suppliers under **Qualification policy**. Existing receipts and payments can continue. Verified evidence remains valid through its expiry date while a replacement awaits review. A missing current document or overdue qualification review causes a lapse.

The server checks internal risk signals after changes and on its daily check. Review changes in **Risk history**. Portal notices cover onboarding and decisions, with renewal reminders at 30 days, 7 days, on the due date and after expiry. The optional supplier webhook also relays these notices without a PO number. Demand Desk shows qualification, next renewal and holds on new commitments. Evidence and private verification details stay in Purchasing Manager.

Use a full SQLite backup to retain uploaded files. JSON exports omit the attachment bytes. Protect the database and backups as confidential supplier records.

## Supplier audits and development

Open **Suppliers → Development** or **Scorecards → Development**. Select a supplier, including one without a qualification file. Buyers, Quality staff and Admins can start work. Approvers can review records. Export the cross-supplier summary or an individual supplier's work list as CSV.

1. **Schedule audit** with a scope, owner and due date. Quality or an Admin records the result and internal observations. A pass closes the audit. A finding creates a corrective plan. Add further plans from the audit while it is in follow-up. The audit stays open until every linked plan is verified.
2. **Corrective plan** records the required outcome, severity, owner and deadline. A supplier can open **Improvement actions** in its portal and submit the root cause, correction, preventive measures and evidence notes. Buyers, Quality or Admins may also enter responses. A different Quality user or Admin checks effectiveness and closes or returns the response. Returned work keeps its history. Receiving actions remain separate and contribute to the combined action count.
3. **Evaluate supplier** records a period, observations and next review date. Rate quality, delivery, service and value from 1 to 5. Each contributes up to 25 points. The evaluation preserves the on-time rate, overdue orders and open corrective action count at submission. The summary compares the last two scores in submission order. Only the latest evaluation sets the next review.
4. **New goal** sets a numeric baseline, target, unit, owner and deadline. Start from an audit, plan or evaluation to retain the link. Staff or the supplier can log measurements with supporting notes. Reaching or passing the target in either direction sends the latest measurement for independent verification. Only closed goals count as achieved.

Suppliers see their own plan and goal details, including owners, responses and verification feedback. Keep confidential information in internal audit observations and evaluation notes. Evidence for this workflow is entered as text. Owner names describe responsibility and do not grant account access.

Demand Desk shows the latest evaluation score, open audit and plan counts, verified goals, overdue follow-ups and next due date alongside supplier risk. A critical open plan raises risk to High. Other open plans, overdue work or a score below 70 trigger at least Watch. An audit in follow-up uses the deadlines of its plans. These signals do not automatically suspend qualification.

## Supplier portal

1. A Buyer creates a supplier. In **Settings → Add member**, an Admin chooses **Supplier** and the exact supplier organization. Create a separate account for each contact. Give the contact the HTTPS workspace address and initial credentials through a secure channel. The same login opens the portal automatically. Localhost is only reachable on the host PC.
2. All accounts for that supplier see the same released orders, including historical received orders. Check supplier names before issue. Supplier accounts cannot switch organizations, become staff accounts, access Demand Desk or read other suppliers’ orders. Disable obsolete accounts in Settings. Vendor access changes revoke existing sessions.
3. Open **Supplier activity** on Purchase orders, Receiving, Suppliers or Invoices. The supplier can confirm quantities and delivery date, propose a new date or decline. The Buyer may accept a proposed date or request another response. The original PO due date remains available for performance reporting. Declined orders no longer contribute expected supply until reopened. The Buyer handles cancellation or replacement.
4. After confirmation, use **Announce shipment** for each dispatch. Supply carrier, tracking number, ETA and shipped quantities. The server limits quantities to outstanding balances. Notices can be withdrawn before receiving. **Receive items** can target a specific notice. A blank selection allocates receipts to earliest arrivals first. Stock, inspection and costing still depend on actual receipt.
5. Demand Desk shows **Supplier responses and shipments** alongside linked POs. Within the plan horizon each open shipment replaces the corresponding quantity at the original date. Unshipped quantities use the confirmed date or the original due date. Arrival notices do not increase on-hand balances.
6. In the demo workspace, **Submit invoice** sends structured invoice lines, tax and gross total in the order currency. Finance can return it with a reason or select a tax code and accept it for existing three-way matching. One current invoice covers a PO. Supplier submissions do not post journals, release payments or bypass receiving. Suppliers can follow recorded, scheduled and paid status.

### Communications

Order messages are shared with all contacts for that supplier. Keep confidential internal notes out of these messages. The portal records order issue, responses, shipment notices, receipts, cancellations and invoice updates. The daily check reminds suppliers of unanswered orders and confirmed deliveries due within two days or overdue. Activity on the same day suppresses reminders.

External notification delivery is disabled by default. To relay new Buyer and system messages to an email or messaging service, configure `SUPPLIER_WEBHOOK_URL` and `SUPPLIER_WEBHOOK_TOKEN` on the server. The HTTPS receiver must map the exact supplier name to a verified recipient. It receives bearer-authenticated JSON with `id`, `company`, `supplier`, `order`, `from`, `message` and `time`. Deduplicate by the event ID in the `Idempotency-Key` header, treat message text as plain text and acknowledge with HTTP success. Only suppliers with active portal accounts are eligible. Queued events persist in SQLite. Retries back off from 30 seconds to one hour. Admins can see the pending count under **Supplier activity**. There is no built-in email delivery service.

## Incoming quality and vendor returns

1. Under **Inventory → Edit rules**, set **Incoming inspection** to Required for items that must be checked. Existing SKUs default to Optional. A Receiver can select Inspect when receiving any inventory line. Services without a SKU go through normal receiving.
2. The app records physical receipt and value immediately. Inspected deliveries enter a protected QC bin at the destination warehouse. The app creates one inspection per receipt line or serial. Counts can verify those balances, but transfers, direct movements and count adjustments cannot change them. Demand Desk excludes quarantined units from available stock. New automatic requests for the SKU pause until pending inspections are decided.
3. Under **Quality**, open the inspection and enter the accepted quantity and findings. This decision is final. Accepted units move to the selected destination. Normal hold, expiration and warehouse rules still apply. The balance is rejected and stays quarantined. Each rejection creates a return-to-vendor record and a supplier corrective action due in 14 calendar days.
4. A Buyer records the vendor's return authorization. A Receiver enters the shipment reference after dispatch. Dispatch removes the rejected quantity from inventory using normal costing rules. Finance confirms a credit memo for the rejected quantity at the PO unit price, excluding landed charges. Payment requires full physical receipt, no unresolved inspections or returns and a matching invoice net of confirmed credits. Correct an existing unpaid invoice if necessary. Replacements require a separate order.
5. A Buyer or Quality team member records the supplier's root cause and corrective action. Quality records effectiveness evidence to close it. An open corrective action triggers Watch unless a High assessment applies. Verification and vendor credit are tracked separately.

Use the Quality filters for upcoming work and export the filtered list. Demand Desk shows outstanding inspections, returns awaiting dispatch and open corrective actions. The app records references only. Supplier correspondence, shipping and actual credit settlement take place outside it.
