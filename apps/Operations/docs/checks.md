# The 23 checks

Every check compares what one app says with what another app says. This page lists what each one looks for, who usually handles it and what it cannot see.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/check-coverage-dark.png">
  <img alt="All 23 checks in six groups. 6 are full checks, 16 are partial with a stated limit and 1 is not available yet. The sample raises one item each for R02, R03, R15, R05, R07 and OPS01." src="assets/check-coverage-light.png" width="860">
</picture></p>

**22 checks run today** when all four apps are connected: 6 in full, and 16 with a limit they spell out. R14 waits for data that no app shares yet. The app marks it **Unavailable** and does not count it as passed.

R12, R13 and R17 use a [summary that Ledger shares](#what-ledger-says-about-its-books). They read **Unavailable** until Ledger is up to date and connected.

[Planning and buying](#planning-and-buying) · [Dock and stock](#dock-and-stock) · [Bills and payments](#bills-and-payments) · [Shipping](#shipping) · [Returns](#returns) · [Files and controls](#files-and-controls) · [Limits in numbers](#limits-in-numbers) · [By role](#by-role)

## Planning and buying

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **R01** Bought with no stated need | A purchase order line has no material requirement and no **Not for production** mark. | Medium | Buyer |
| **R02** Need past its release date | A material requirement is still open after its release date and no active request covers it. | High | Buyer |
| **R03** Need changed after ordering | The planner changed the quantity after a purchase order was placed for it. | Medium | Planner |
| **R04** Closed with the wrong quantity | An order is closed, and its received quantity is not what was ordered or not what its receipts add up to. | Medium | Receiver |

**What they cannot see**

- **R01** and **R02** are full checks.
- **R03** needs both versions of the requirement. A plain difference between the need and the order is not proof that the need changed, so it is not raised.
- **R04** may meet older receipts that were shared without lines. Closing an order short on purpose is fine. The item only asks you to confirm it.

## Dock and stock

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **R15** Arrival with no receipt | A delivery is more than 2 days old and no posted receipt links to it. | Medium | Receiver |
| **R16** Receipt differs from arrival | More was posted than arrived, or less than arrived undamaged. | Medium | Receiver |
| **R13** Stock value against the books | Purchasing's stock, at its item costs, and Ledger's inventory account differ by more than both 1% and $5. A smaller difference raises nothing, but the check's note says how big it is. | Medium | Payables clerk |
| | Your own [dated control file](#additional-evidence) shows a stock value and an inventory account that differ at all. | High | Payables clerk |

**What they cannot see**

- **R15** cannot see a match that was made inside Shipping. Look for an existing receipt before you post another one.
- **R16** is a full check. It compares each order line and item separately.
- **R13** uses the cost kept on each item in Purchasing, not average or FIFO cost. It leaves out finished goods in Demand Desk and quantities with part units. If a stocked item has no cost, nothing is compared and the check reads **Unavailable**. A receipt that is not billed yet makes the two differ for a while.

## Bills and payments

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **R05** Receipt with no bill | Goods were posted more than 10 days ago and no active bill covers that order line. | Medium | Payables clerk |
| **R06** Bill with no order | A bill names no purchase order, or one that Purchasing has not shared. | High | Payables clerk |
| **R07** Bill, order and receipt differ | A bill asks for more units than were ordered or received, its unit price is off by more than both 1% and $5, or its vendor, line or order status does not fit. | High | Payables clerk |
| **R08** Payment differs from its bill | A payment sits on a bill that is not approved, or payments add up to more than the bill. | High | Payment approver |
| | The payments and the bill's paid amount do not agree yet. | Medium | Payment approver |
| **R12** Unpaid bills against the books | Accounts payable in Ledger is not the sum of all its unpaid bills. A journal entry posted straight to that account is the usual reason. | High | Payables clerk |

**What they cannot see**

- **R12** is a full check. Ledger compares every unpaid bill itself and shares only the difference, so Operations never learns what you owe in total.
- Ledger shares only the bills for shared orders. Look for an unlinked bill before you enter a new one for **R05**.
- **R06** and **R07** accept extra charges such as freight on a linked bill, and they accept part bills. **R07** adds up every bill for the same order line.
- **R08** cannot see approvals, refunds or payments that were not shared. A voided payment counts as nothing. Its medium item usually clears when Ledger finishes sharing, so refresh before you act. If Ledger shares no payment records at all, the check is unavailable.

## Shipping

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **R18** Shipped more than was sold | More units left than the sale calls for, after the returns Demand Desk has counted. A cancelled sale calls for none. | High | Shipper |
| **OPS05** Packed goods no longer match | A pack no longer fits a confirmed sale: the item, stock source or customer number differs, or it is more than the sale still needs. | High | Shipper |
| **OPS01** Cancelled after it left | A sale shipment was cancelled after it was marked shipped or delivered. | High | Payables clerk |
| **R17** Shipped but not invoiced | A sale left more than 5 days ago and Ledger still has units on it to invoice. | High | Payables clerk |

**What they cannot see**

- **R17** is a full check when Ledger has answered for every shipment. It leaves out a shipment that Ledger wants someone to check first. A shipment that someone closed in Ledger counts as settled. The invoices themselves stay private to Ledger.
- **R18** counts only what has left. Packed and cancelled shipments do not count. It leaves out sales whose return links conflict, because **OPS02** raises those.
- **OPS05** does not check addresses. Shipping does that at pickup. The item stays visible even when the cancelled sale no longer shows under **Outbound**.
- **OPS01** cannot see whether the customer was invoiced or credited. Open the shipment, note the earlier quantities and look it up in Ledger. A pack that was cancelled before it left is not raised.

## Returns

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **OPS02** Return conflicts with its source | A return does not fit its shipment, sale or delivery: too many units, a date before the original, the wrong stock owner, or a cancelled return that Demand Desk still counts. | High | Receiver |
| **OPS03** Customer return cancelled | A customer return was recorded and then cancelled. | High | Payables clerk |
| **OPS04** Vendor return cancelled | Goods left for the vendor and the return was then cancelled. | Medium | Buyer |

**What they cannot see**

- **OPS02** works from shared lines and Demand Desk's counts. An acknowledged return needs the sale number on its own line before Operations will estimate what is left to ship.
- **OPS03** cannot see whether a credit was given or taken back. Check the original invoice and the customer's balance in Ledger before you bill again.
- **OPS04** cannot tell from a stock total that this return was put back. Search the shipment number under **Orders** to find the lines, then check the return history in Purchasing and any vendor credit in Ledger.

## Files and controls

| Check | Raises an item when | Priority | Handled by |
| --- | --- | --- | --- |
| **R11** File missing or altered | An app's shared file is missing, changed, out of order or unreadable. | High | Site admin |
| **R09** Unknown vendor or item | A record names a vendor or item that its own app does not know or has made inactive. | Medium | Site admin |
| **R10** Records that contradict | Two apps use one number for different records, or a currency or unit differs. | High | Site admin |
| **R14** Requester approved payment | *Unavailable.* Ledger does not share who approved a payment. | | Site admin |

**What they cannot see**

- **R11** is a full check when all four apps are connected.
- **R09** checks against the vendor and item lists that Purchasing shares. Finished goods from Demand Desk do not need to be on the purchased list.
- **R10** compares only what the apps share. A record in the wrong currency is caught earlier and rejects that app's whole feed.
- **R14** runs in part if an app marks work as done by a sole operator, and raises that by itself. Review payment approval in Ledger. One person can have a different ID in each app, so confirm who it was.

## Limits in numbers

| Limit | Value |
| --- | --- |
| Arrival waiting for a receipt | 2 days |
| Receipt waiting for a bill | 10 days |
| Units billed above those ordered or received | 0 |
| Unit price against the order | More than 1% **and** more than $5.00 |
| Shipment waiting for an invoice | 5 days |

They come from the [shared contract](alignment/reconciliation.json) and are the same for every site. There is no setting for them.

## By role

Filter the queue by role to see only your own part.

| Role | Checks |
| --- | --- |
| Buyer | R01, R02, OPS04 |
| Planner | R03 |
| Receiver | R04, R15, R16, OPS02 |
| Shipper | R18, OPS05 |
| Payables clerk | R05, R06, R07, R12, R13, R17, OPS01, OPS03 |
| Payment approver | R08 |
| Site admin | R09, R10, R11 (and R14 when it can run) |

The role is a suggestion. Operations does not know who your staff are and assigns nothing.

## What Ledger says about its books

Ledger keeps one small file, `books.json`, beside the records it shares. It holds three answers and none of the records behind them:

| Answer | Used by | Shared after an owner chooses this in Ledger's Settings |
| --- | --- | --- |
| Whether all unpaid bills add up to accounts payable, and by how much not | R12 | **Read orders** |
| The balance of the inventory account, when exactly one is in use | R13 | **Read orders** |
| For each shipment to a customer, whether it still needs an invoice | R17 | **Share customers and read shipments** |

Ledger renews it while it runs. After 7 days without news, Operations stops using it and asks you to open Ledger. A damaged file switches off these three checks and nothing else.

## Additional evidence

The coverage counts above describe the standard outboxes and Ledger's summary. A [dated financial export](connect.md#optional-financial-evidence) can also support R12, R13, R14 and R17, and is used before Ledger's summary. Missing evidence never means a shipment was unbilled or a payment was approved. In a feed-only review R14 remains partial because identity matches need confirmation.

### Local company review

The [Northline exercise](development.md#northline-test-company) also compares a matching export to the original company databases. This is an offline check on a closed snapshot. The live dashboard never opens the source databases.

| Checks | Additional evidence |
| --- | --- |
| R03–R04 | Exact order issue times, Desk revisions, order lines and the receipt register |
| R05–R08 | Ledger bill register and line links, matched quantities, approvals, payment postings, credits and reversals |
| R09–R10 | Purchasing catalogs, Ledger accounts, currencies, units and document identifiers |
| R14 | User IDs, self-review policy, requester links and the exercise's separate payment approval |
| R15, R18 | Dock receipts, shipment lines, Desk acknowledgments and return history |
| OPS01–OPS05 | Shipment and arrival registers, cancellations, returns and packed destinations |

A checked rule can have findings. A note saying there were no matching events means the register was checked and the rule had no applicable rows. Missing evidence, ambiguous links and unsupported reversal cases retain limited coverage. The report does not certify how a future transaction will behave.

## When an item goes away

An item leaves the list by itself once the records agree. There is no dismiss button.

Three reminders stay longer on purpose: **OPS01**, **OPS03** and **OPS04**. The other apps do not share proof that the invoice, credit or stock was put right, so Operations cannot tell. Record the outcome in Ledger or Purchasing, and treat the reminder as history.

An item also disappears when the feed behind it goes missing. Look at **Checks & feeds** before you treat a shorter list as good news.

**Next:** [work through the queue](user-guide.md) or [see how a number is worked out](reports.md#how-the-numbers-are-worked-out).
