# How a purchase moves

Every purchase follows the same path, and the app shows where each one stands. This page is the whole story in five minutes.

![A purchase moves from the need, to a request, an approval, an order, the delivery and the bill](../images/purchase-flow.png)

## From need to request

A request is called a **requisition** and gets a number such as PR-1042. It can start in three ways:

- **Someone asks.** Anyone with the Requester or Buyer role fills in what they need and when.
- **Stock runs low.** An item set to reorder itself creates a request when it reaches its reorder point, or when the production plan will need more than you have.
- **Production needs it.** If you use the Production Demand Desk, the parts its orders need are listed under **Requisitions**, ready to turn into requests.

## From request to order

A second person looks at the request and approves or rejects it. Then a buyer decides how to buy:

- **Order it directly** from the supplier.
- **Record a few quotes** and pick one.
- **Run a competitive request for quotes** with a closing date, so that every supplier is compared on the same terms.

The result is a **purchase order** with a number such as PO-1043. It needs its own approval before it can be issued, because the price and supplier are now final. A rejected order goes back to the buyer to fix.

![A purchase order shows how far it has come, its lines, its approvals and its deliveries](../images/order.png)

## From order to shelf

**Mark issued** records that you have sent the order. If the supplier uses the [supplier portal](supplier-portal.md), they confirm the date there and announce each shipment.

When goods arrive, someone with the Receiver role records what came. Part of an order can arrive at a time. Each delivery gets a receipt such as GR-1044 and goes into stock straight away. Items that need checking wait in quarantine until Quality accepts them.

## From shelf to paid bill

Bills are entered and paid in **Ledger**, not here, so that nothing is typed twice. Ledger reads the orders and receipts this app shares, checks the bill against them and holds the payment until the goods are here. This app then shows each bill's amount, due date and status beside its order.

You can use Purchasing Manager without Ledger. Orders, stock and approvals work the same, and you handle bills wherever you do today.

## The states you will see

| Request | What it means |
| --- | --- |
| Requested | Waiting for approval. |
| Approved | A buyer can order it now. |
| Sourcing | Quotes are being collected. |
| Converted | An order has been made from it. |
| Rejected or Withdrawn | Stopped. |

| Order | What it means |
| --- | --- |
| Draft | Still being written. |
| Pending approval | Waiting for one or two reviewers. |
| Approved | Ready to send to the supplier. |
| Issued | Sent. The supplier is working on it. |
| In transit | On its way. |
| Partial | Some of it has arrived. |
| Received | All of it has arrived, or the rest was closed off. |
| Rejected or Cancelled | Stopped. |

## Who does what

One person can hold every role. In a team, the work divides like this:

| Step | Role |
| --- | --- |
| Ask | Requester or Buyer |
| Approve | Approver, and never the person who wrote or submitted it |
| Order and chase | Buyer |
| Receive and count | Receiver |
| Inspect | Quality |
| Plan | Planner |
| Budgets and stock values | Finance |

An Admin can do every step, but still can't approve their own work unless you [allow it](approvals.md#working-on-your-own). The full list is in [People and access](people-and-access.md#the-ten-roles).

## Everything leaves a trace

Each change records who made it and when. Orders are cancelled rather than deleted, requests are withdrawn and receipts are undone, so the history stays complete. **Activity** shows the latest events, and each order shows its own reviews and deliveries.
