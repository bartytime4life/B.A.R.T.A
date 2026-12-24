# What do we still owe our customers?

[Open the one-page brief](sales-brief.pdf) · [Download the interactive review](order-review.html) · [Try the app](tour.md)

A buyer calls about ten trail bikes. The dock says four shipped. Production also shows four fulfilled. **Six remain.** Both records describe the same four bikes. Here is how a sales rep can check that answer before promising a date.

<img src="images/order-review.png" width="780" alt="Prairie Cycle Works sample book. Five bookings worth $33,600, three quotes worth $11,050 and 17 bikes still due across the three sent orders.">

The brief and interactive review illustrate the fictional Prairie Cycle Works demo. Save the HTML file with GitHub’s download control or use **Save link as** on the wiki. Open the saved file locally in a browser. Choose an order number to see the next question for that customer. The file works offline and never connects to a business database. Open **Insights** in Sales to explore your own orders, delivery calendar and customer totals.

## Run the customer call

Start **Demo.cmd** or run `node server.mjs --demo`. Open [the local demo](http://127.0.0.1:4361/) and try these three conversations before changing the sample orders.

For a guided first call, choose **Start guided tour** in the sample workspace. Replay the booking, check the wheel sets and compare the shipment with the production count. Exit at any time and choose **Resume tour** to continue in the same tab.

Choose **Explore Insights** after the call to start the dashboard tour. Try **Show unsent orders**, compare **Value** with **Orders** and open a delivery bar to see the supporting records.

### Flint Hills Outfitters wants a delivery date

**Look up SO-1008.** Match the ten Trail 29 bikes to production record **DS-0001** and shipment **SH-0001**. Four have shipped. Open **Materials & purchasing** and follow the two wheel sets from **MR-1001** through **PR-1001** to **PO-4001**.

> “Four bikes have shipped. Six are still due. We’ve ordered the wheel sets. I’ll confirm the delivery date with production once we check receipt.”

An issued purchase order shows the buyer acted. Check receipts and the production schedule before committing to a date.

### Blue Stem Supply reports damage

**Search AV-0001.** Open **SO-1004**. The dock dispatched two City commuters under **SH-0005**. One came back damaged. Demand Desk counted that return, leaving one fulfilled out of twelve.

> “We have the return on record. Eleven bikes remain on the order. I’ll check how the team wants to handle the damaged one.”

Subtract the one fulfilled bike once. A return record alone does not authorize a replacement or a refund. If **Check records** appears, resolve the discrepancy in the source app before quoting a balance.

### Tallgrass Tours asks whether anything is outstanding

**Open SO-1001.** The eight Trail 29 bikes on **SH-0006** cover all eight ordered.

> “All eight have shipped. I’ll ask Accounting to check the invoice and payment separately.”

## Read the book without double counting

| Question | Calculation | What the number means |
| --- | ---: | --- |
| How much has been booked? | $24,300 sent + $9,300 confirmed = **$33,600** | Original order value before tax and freight. It includes completed shipments. |
| What is awaiting approval? | $3,870 + $4,600 + $2,580 = **$11,050** | Three open quotes. Keep these out of bookings. |
| What still needs shipping? | 30 ordered − (14 shipped − 1 counted return) = **17** | Only the three sent orders in this sample. No packed or unacknowledged quantities are outstanding here. |

The last calculation works for these three records. Other orders can have packed units, dispatches awaiting acknowledgement or incomplete evidence. [See how Sales handles those cases](how-it-works.md).

## Would this fit your workshop?

Start with Sales alone if you need quotes, printed orders and a searchable order book. Connect the suite when your team needs evidence from production and the dock. Plan for one always-available host per site, whole units and USD pricing. If you need multi-currency pricing, a hosted service or automatic invoicing, discuss those requirements before choosing a deployment.

[Plan a pilot](pilot.md) · [See the suite](suite.md) · [Ask Barta AI Solutions about your workflow](https://bartaaisolutions.com)
