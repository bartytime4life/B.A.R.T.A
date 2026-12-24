# Checks

The **Checks** page compares what the dock recorded with what the other apps recorded. The number in the menu, such as **Checks (2)**, is how many need a look.

![Checks. R16: AV-0004 and GR-6003 disagree, 22 arrived and 24 posted. R15: AV-0003 arrived 5 days ago and isn't posted. Under Closed with a reason is an R18: 4 bikes shipped for a sale of 3, closed by Lee Carter because the customer kept the extra bike.](images/screen-checks.png)

| Check | It says | What usually happened | What to do |
| --- | --- | --- | --- |
| **R15** | **Waiting for a receipt.** A delivery was counted more than two days ago and isn't posted | Nobody posted it. Or it was posted without a link to this arrival | In Purchasing Manager, look for an existing receipt and **link** it. If there isn't one, post it |
| **R16** | **Receipt quantities differ.** The receipt says something else than the count | A typing mistake at the dock or in the office | Count again. Correct whichever is wrong |
| **R18** | **Shipped above sale quantity.** More left than was sold | The sale was cut or cancelled after the goods left | Have the sale corrected in the desk, or get the goods back |

A fourth check, **R17**, looks for shipments without an invoice after five days. It's in Accounting, under **Invoices → Shipments**, because Accounting keeps its invoices private.

## Work through them

1. Read the line. It names both records and both numbers.
2. Choose **Open AV-0004** to go straight to the arrival or shipment.
3. Correct the mistake in the app that keeps that record.
4. Come back and choose **Check again**. If the numbers agree, the check is gone.

You don't tick anything off. A check disappears when the reason for it does.

## When the numbers will never agree

Sometimes a difference is right. The customer kept an extra bike, or the vendor made good on three missing parts with a discount. Choose **Close with a reason** and write down what was decided.

A closed check moves to the bottom of the page with your name and reason. **If the numbers change after that, it opens again**, because the reason may no longer fit.

Receivers close R15 and R16. Shippers close R18. Admins close all three.

## How each one is worked out

- **R15** counts calendar days in your business's own time zone. Monday's delivery is flagged from Thursday on.
- **R16** compares order, line and item. If one line was put in several bins, it adds them up. Damaged units may be on the receipt or left out, and both are fine. In the example above, 22 arrived and 24 were posted, so two units exist only on paper.
- **R18** counts shipped and delivered units, and takes off what came back once the desk has counted the return. Packed boxes, cancelled shipments and returns to vendors don't count.

The rules and the number of days are the same in every app that uses them. They're in the [shared rules](alignment/reconciliation.json).

## If a check can't be made

**R15 and R16 need complete receipt files from Purchasing Manager**, or **R18 needs complete sales files from Production Demand Desk**, means that some of their files are missing or damaged. The page says **Some checks are incomplete** rather than pretending that all is well. See [Messages at the top of the page](troubleshooting.md#messages-at-the-top-of-the-page).

[Operations](suite.md#operations) runs these checks and more than a dozen others, across all the apps.
