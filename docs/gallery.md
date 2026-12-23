# Data gallery

These charts tell the stories inside the sample business. A script draws them from the same records the app opens, so the numbers match what you see when you [try it](install.md#try-the-sample). Operations itself shows these figures as lists and panels, not as charts.

Every business, person and document here is made up.

## From 84 changes to 6 things to look at

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/review-numbers-dark.png">
  <img alt="54 files checked byte for byte, 84 record changes from four apps, 65 current records linked by number, 6 to look at." src="assets/review-numbers-light.png" width="860">
</picture></p>

Reading four apps' records side by side is the slow part of a review. Operations does the reading and leaves the judgment to you.

<details>
<summary><b>The numbers</b></summary>

| Source | Files | Current records |
| --- | ---: | ---: |
| Demand Desk | 14 | 13 |
| Purchasing | 20 | 33 |
| Shipping & Receiving | 10 | 13 |
| Ledger | 10 | 6 |
| **Total** | **54** | **65** |

Counting every earlier version, the four apps shared 84 record changes. The review raised 6 items: 3 high and 3 medium.
</details>

## A bill checked against order and delivery

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/three-way-match-dark.png">
  <img alt="Purchase order PO-4002 for trail wheels. 48 ordered, 36 docked, 36 posted to stock and 42 billed. The bill asks for $4,116. What arrived at the ordered price is $3,132. The $984 difference is $588 for 6 wheels not received and $396 for the higher price." src="assets/three-way-match-light.png" width="860">
</picture></p>

At $4,116.00, the bill is $60.00 less than the order, so a glance at the totals would pass it. Line by line it has two problems, and they need two conversations. Six wheels were billed that nobody received. Every wheel was billed at $11.00 more than the order says.

<details>
<summary><b>The numbers</b></summary>

| Stage | Recorded in | Wheels | Unit price |
| --- | --- | ---: | ---: |
| Ordered, PO-4002 | Purchasing | 48 | $87.00 |
| Docked, AV-5002 | Shipping & Receiving | 36 | |
| Posted to stock, GR-6002 | Purchasing | 36 | |
| Billed, VI-7002 | Ledger | 42 | $98.00 |

| Amount | Sum | Total |
| --- | --- | ---: |
| What the bill asks for | 42 × $98.00 | $4,116.00 |
| What arrived, at the ordered price | 36 × $87.00 | $3,132.00 |
| **To question before paying** | | **$984.00** |
| of which wheels not received | 6 × $98.00 | $588.00 |
| of which the higher price | 36 × $11.00 | $396.00 |

The app shows the quantities and both prices. The totals in the second table are worked out here.
</details>

## One order through four apps

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/order-story-dark.png">
  <img alt="Timeline from December 8 to 22 across Demand Desk, Purchasing, Shipping and Ledger. The need for 48 wheels becomes a request and an order for 48 at $87. The need then rises to 60, 36 wheels arrive and are posted, and the vendor bills 42 at $98. Operations raises R03 for the changed need and R07 for the bill." src="assets/order-story-light.png" width="860">
</picture></p>

No single app sees this whole story. Each holds its own part, and the record numbers join them.

<details>
<summary><b>The numbers</b></summary>

| Date | App | Record | What happened | Raised |
| --- | --- | --- | --- | --- |
| Dec 8 | Demand Desk | DS-2002, MR-1002 | 24 bikes sold on SO-1002, so 48 wheels needed | |
| Dec 11 | Purchasing | PR-3002 | Request for 48 | |
| Dec 14 | Purchasing | PO-4002 | Order for 48 at $87.00 | |
| Dec 15 | Demand Desk | MR-1002, revision 2 | The sale grows to 30 bikes, so 60 wheels needed | [R03](checks.md#planning-and-buying) |
| Dec 18 | Shipping & Receiving | AV-5002 | 36 wheels arrive | |
| Dec 18 | Purchasing | GR-6002 | 36 wheels posted to stock | |
| Dec 22 | Ledger | VI-7002 | Billed for 42 at $98.00 | [R07](checks.md#bills-and-payments) |

</details>

## What is left to ship

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/outbound-balance-dark.png">
  <img alt="30 bikes sold on DS-2002. 6 shipped and counted by Demand Desk, 4 shipped that Desk has yet to count, 2 packed and 18 still to pack. Subtracting everything both apps report would give 12." src="assets/outbound-balance-light.png" width="860">
</picture></p>

Shipping says 10 bikes have left. Demand Desk says 6 are delivered. They are talking about the same bikes, and Desk has yet to catch up on 4. Taking both numbers off would leave the customer 6 bikes short. [More numbers that are easy to count twice](reports.md#count-everything-once)

<details>
<summary><b>The numbers</b></summary>

| Part of the sale | Bikes |
| --- | ---: |
| Shipped and counted by Demand Desk, SH-8001 | 6 |
| Shipped, not yet counted by Demand Desk, SH-8002 | 4 |
| Packed, not gone yet, SH-8003 | 2 |
| Still to pack | 18 |
| **Sold, DS-2002** | **30** |

</details>

## A payment that was voided and replaced

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/payment-history-dark.png">
  <img alt="What bill VI-7001 still owed. $672 from December 11, zero after payment on December 12, $672 again when that payment was voided on December 13, and zero from December 16 after a new payment." src="assets/payment-history-light.png" width="860">
</picture></p>

Two payments of $672.00 on one bill look like a mistake until you see the void between them. Operations keeps both and counts one.

<details>
<summary><b>The numbers</b></summary>

| Date | Event | Record | Still owed |
| --- | --- | --- | ---: |
| Dec 11 | Bill approved | VI-7001 | $672.00 |
| Dec 12 | Paid | PAY-9001 | $0.00 |
| Dec 13 | Payment voided | PAY-9001 | $672.00 |
| Dec 16 | Paid again | PAY-0001 | $0.00 |

</details>

## What the 23 checks can see

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/check-coverage-dark.png">
  <img alt="All 23 checks in six groups. 4 are full checks, 15 are partial with a stated limit and 4 are not available yet. The sample raises one item each for R02, R03, R15, R05, R07 and OPS01." src="assets/check-coverage-light.png" width="860">
</picture></p>

4 checks have everything they need. 15 run with a limit they spell out. 4 are waiting for data that no app shares yet, and they say so instead of passing quietly. [The 23 checks](checks.md) lists each one.

**Next:** [take the product tour](tour.md) or [see how the numbers are worked out](how-it-works.md).
