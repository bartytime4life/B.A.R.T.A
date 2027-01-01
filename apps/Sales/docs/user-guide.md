# User guide

Everything you do in Sales from day to day. New to it? [Start the demo](../README.md#try-it-in-two-minutes) and try each step there first.

**On this page:** [Write a quote](#write-a-quote) · [Confirm](#confirm-the-order) · [Send](#send-it-to-production) · [Change or cancel](#change-or-cancel-an-order) · [Follow](#follow-an-order) · [Statuses](#what-each-status-means) · [Find](#find-an-order) · [Print and export](#print-and-export) · [Your team](#add-your-team)

## Read the order page

<img src="images/orders.png" alt="Order page with three totals above the order list" width="860">

| Figure | What it counts |
| --- | --- |
| **Booked value** | The original value of every confirmed or sent order. Later returns, credits, tax and freight do not change it. |
| **Open quotes** | Quotes nobody has confirmed yet |
| **Due within 7 days** | Confirmed or sent orders due in the coming week, plus overdue ones, that are not known to be fulfilled |

Click a figure to show only those orders. A notice appears above the list when an order needs review.

The list does not refresh by itself. Select the refresh button to read the latest records from the other apps.

Sort by **Order**, **Customer**, **Due date** or **Value** with a column heading. Select it again to reverse the order. On a phone, use **Sort by**. CSV downloads follow the displayed order. For a sent order with one verified demand signal, the status also shows how many units are left after fulfillment, dispatches awaiting Desk and packed units.

## Read Insights

In the demo, choose **Tour Insights** for a four-part dashboard walkthrough. Select a day to compare its share of orders with its share of booked dollars. Expand several customers to total their bookings. Open any order for a read-only preview. Choose **See return** or **See shipment** to jump to the supporting record. On the last screen, **Replay Insights** resets the review. **Open dashboard** carries the selected day, chart measure and expanded customer rows into Insights.

<img src="images/insights.png" alt="The delivery calendar, ranked customer bookings and order fulfillment bars in Insights" width="860">

The summary cards cover the entire workspace. The ring measures the share of booked dollars sent to Desk. An order can be sent before anything ships. Choose any card to see the matching orders.

1. Switch **Delivery calendar** between **Value** and **Orders**. **Late** includes overdue bookings. The other columns run from today through the next six days in the site time zone. Choose a day to see precise values and open the orders behind it. The chart uses original order amounts, even for partial shipments.
2. Expand a name in **Booked by customer** to open the underlying orders. Bars compare each account with the largest one. Percentages use all booked dollars. Ledger customers are grouped by ID and manual entries by exact name.
3. Select a sent order in **Delivery progress**. Read each product separately. Green shows fulfilled units after counted returns, blue shows dispatches awaiting Desk, gold shows packed units and gray shows the remaining quantity. When evidence is incomplete, check the source records before quoting a balance.

## Get help inside Sales

Open **Help center** or the question mark on a smaller screen. Search for a message, reference prefix or setting such as `SALES_HOME`. Choose a guide to narrow results. Expand a topic to read the local instructions. The full illustrated guides open on GitHub and require internet access. In the sample workspace, **Demo guide** puts the customer walkthrough first.

## Write a quote

1. Choose **New quote**. From **Customers**, you can choose **New quote** beside a name.
2. Pick a **Ledger customer** if you have shared customers. The name and address fill in. Otherwise type a name.
3. Enter the **due date**. Customer PO and shipping address are optional.
4. Add products. Enter a whole quantity and a price per unit in dollars.
5. Add **internal notes** if you need them. They are not printed or exported.
6. Choose **Save quote**.

If the quote will go to Demand Desk, type each product name exactly as it appears there. Use one line per product, and combine quantities.

| Limit | Value |
| --- | --- |
| Products on one quote | 1 to 50 |
| Highest unit price | $10,000,000.00 |
| Highest total | $9,999,999,999.99 |
| Internal notes | 1,200 characters |

## Confirm the order

Open the quote and choose **Confirm order**. This books it in Sales. It does **not** tell production yet.

If you picked a Ledger customer, Sales checks that the customer is still active under the same name.

## Send it to production

**Send to Desk** appears on confirmed orders once an administrator has [connected Demand Desk](companions.md#enable-the-feeds). It sends each line as a sale to be planned.

Check the order before you send it. From then on, changes are made in Demand Desk.

If the connection fails, the order says **Retry needed**. Open it and choose **Retry remaining**. [A retry does not book a line twice](how-it-works.md#sending-an-order). Do not create a new order to get around the message.

## Change or cancel an order

| The order is | You can |
| --- | --- |
| **Quote** | Edit it, confirm it or cancel it |
| **Confirmed**, not sent | Choose **Revise** to turn it back into a quote, or cancel it |
| **Retry needed** | Retry. It may already be booked in production, so it cannot be edited here |
| **Sent** | Make the change in Demand Desk. Check Shipping and Accounting for work already started |

A cancelled order stays in the list with its history.

If a colleague saved the same order first, Sales asks you to refresh. Nothing of theirs is overwritten.

## Follow an order

<img src="images/order-trace.png" alt="SO-1008 with four units dispatched, six remaining and its material and purchasing records" width="480">

Open an order that has been sent and scroll down.

- **Demand & shipping** shows each production record (`DS-`), what has been dispatched (`SH-`), the carrier and the tracking number.
- **Remaining** is the number still to be packed. Packed units and shipments that Demand Desk has not counted yet are already taken off.
- **Customer returns** (`AV-`) shows what came back and whether it was damaged. After Demand Desk records the decision, the units count as owed again.
- **Materials & purchasing** shows parts the order is waiting for (`MR-`), purchase requests (`PR-`) and purchase orders (`PO-`). One material need can cover several orders.
- **Activity** lists who did what in Sales, and when.

Before you promise a date or a replacement, check with production. Sales reports what the other apps have published. It does not reserve stock or approve refunds.

To find the same order in Workflow, choose **Copy reference** and paste it into **Order progress** there.

## What each status means

| Status | Meaning |
| --- | --- |
| **Quote** | Not agreed yet |
| **Confirmed** | Agreed and booked in Sales. Production does not have it |
| **Sending** | Lines are being handed over now |
| **Retry needed** | At least one line has no clear answer. Open the order and retry |
| **Sent to Desk** | Production has every line |
| **Part shipped** | Some units have left |
| **Dispatched** | All units have left. Demand Desk has yet to report the whole order fulfilled |
| **Returned** | Everything that was dispatched has come back |
| **Fulfilled** | Demand Desk reports every line fulfilled and the records agree |
| **Check records** | The apps disagree or something is missing. [What to do](troubleshooting.md#an-order-says-check-records) |
| **Cancelled** | Cancelled before it was sent |

## Find an order

Search accepts an order number, customer, PO number, product, tracking number, or any `DS-`, `SH-`, `AV-`, `MR-`, `PR-` or `PO-` number. Combine it with the **Quotes**, **Confirmed** and **Sent** filters.

## Print and export

**Print or save as PDF.** Open the order and select the printer. Internal notes, activity and delivery details are left off.

**Export to a spreadsheet.** Filter the list, then select the download button. The CSV contains the orders you can see, with these 13 columns:

> Order, Customer, Ledger ID, Customer PO, Due, Stage, USD before tax and freight, Desk reference, Demand signals, Dispatches, Material needs, Purchasing records, Review

Notes and addresses are left out. The file is a report. It cannot be imported to restore orders.

## Customers and inventory

**Customers** lists the active customers that Accounting shares, and any that a manager brought in with the [Switch to B.A.R.T.A guide](../../../wiki/Switch-to-BARTA.md). A customer in both places is shown once, with Accounting's number, address and terms first. **Only in Sales** marks the ones Accounting doesn't share.

- **Use one:** choose **New quote** beside the name. The address is filled in.
- **Add one by hand:** on **Customers**, choose **New customer**. Sales staff and managers can. It stays in Sales and fills in quotes. Undoing an import leaves it alone.
- **Correct one that was brought in:** choose **Edit details**. This changes Sales only. A later import leaves your correction alone.
- **Take the newest import back:** a manager chooses **Undo the last import**. Customers with an order, or corrected since, stay, and Sales names them.

**Inventory** lists the parts that Purchasing shares, with the quantity available across all bins. It is read-only here.

## Add your team

<img src="images/team.png" alt="Team page with one manager, two sales users and one viewer" width="860">

Managers see **Team**. Choose **Add member**, set a temporary password and tell the person privately. They select their username to change it.

| | Viewer | Sales | Manager |
| --- | :---: | :---: | :---: |
| Read orders, customers, addresses and stock | ✓ | ✓ | ✓ |
| Print and export | ✓ | ✓ | ✓ |
| Write, confirm, send and cancel orders | | ✓ | ✓ |
| Correct a customer that was brought in | | ✓ | ✓ |
| Bring in customers and undo it | | | ✓ |
| Add people and turn accounts on or off | | | ✓ |

- **Someone leaves:** choose **Disable**. They are signed out at once.
- **Someone forgets a password:** disable the old account and add a new username. A manager can use a [recovery code](#recovery-code) instead.
- Keep **two managers**, so one can always help the other.
- Everyone is signed out after eight hours, and whenever Sales restarts.

### Recovery code

A manager makes one under **Team → Your recovery code**. If you forget your password, choose **Forgot your password?** on the sign-in page and enter the code. It works once, so make a new one afterwards. Write the code down with your username and lock it away, not on this computer. Anyone who has both can sign in as you.
