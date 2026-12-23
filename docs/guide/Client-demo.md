# Demonstrate Operations in five minutes

[Field guide](Home.md) / Evaluation · [Two-page client brief](../Operations-brief.pdf)

**Audience** — a buyer, receiving lead and accounts payable clerk who spend time asking one another for order details. Use the fictional Smoky Hill Cycles dataset throughout a public demonstration. Close any live review before screen sharing.

## Before the meeting

In an extracted source folder with Node.js 24 or later, run the following command. No business accounts or producer applications are required.

```sh
node server.mjs --demo --open --port 4352
```

Open [the alternate demo port](http://127.0.0.1:4352/) on that computer if the browser does not open. Verify **Sample data** in the header. For an offline meeting, `npm run preview` builds two self-contained pages under `dist`. Open `Operations-Demo.html` first. The pages contain fictional records and work without a running server.

## Minute 1 · Who needs to act?

On **Overview**, point out six findings grouped by priority, then filter by the payables role. Ask who would normally look for the dock paperwork. Open **Bill needs a three-way review**.

## Minutes 2–3 · What did the vendor bill?

| Sample evidence | Calculation | Result |
| --- | --- | ---: |
| Order PO-4002 | 48 × $87 | $4,176 |
| Receipt GR-6002 at the order price | 36 × $87 | $3,132 |
| Bill VI-7002 | 42 × $98 | $4,116 |

The bill fits under the full order amount. Compared with the receipt at the order price, the difference is **$984**. Six additional wheels at $87 explain $522. The $11 price change across 42 billed wheels explains the other $462. This difference is a reason to check timing, credits and agreed terms. It is **not** a confirmed loss or a savings claim.

Open the linked order line. Select **MR-1002** to see the planner raise demand from 48 to 60. The revised need does not change the quantity delivered. Ask the buyer to describe the evidence they would require before accepting the new price.

## Minute 4 · What can leave the dock?

![Thirty bikes split across confirmed, awaiting confirmation, packed and remaining quantities](../images/dispatch.svg)

In **Outbound**, search for `DS-2002`. Ask how many bikes still need packing. Then use the second preview, `Operations-Pickup-Review.html`, and find `SH-8003`. The sale changed after packing. Show why the team should investigate before releasing it.

## Minute 5 · Can we trust the answer?

Open **Checks & feeds**. A green feed tells you that the files passed verification. Ask whether the latest shift has actually published. Show the [coverage limits](../operating-guide.md) before discussing rollout. End the server with Ctrl+C.

## A small pilot with a measurable outcome

Pick one site and agree on a review period. Choose previously resolved orders with permission from their owners. Keep the evidence local. Have the team find the same receipt, bill and latest revision using the current process and then Operations.

| Record during the pilot | Measurement |
| --- | --- |
| Time to find the supporting records | Median minutes per order, same sample both ways |
| Agreement with source apps | Orders with matching IDs, counts and prices divided by orders checked |
| Handoff quality | Findings with a named owner and confirmed next action divided by findings reviewed |
| Missing evidence | Count of unavailable checks, late feeds and unresolved mismatches |

Record the sample size and any differences in scope. Decide whether to expand with the site owner. A short demonstration cannot establish return on investment.

**Next** · [Install a local copy](Install-and-launch.md) · [Connect a site](Connect-the-suite.md)
