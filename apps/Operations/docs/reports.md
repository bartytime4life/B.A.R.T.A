# Metrics and reports

What each number counts, how it is worked out, and what you can save or send.

[The four tiles](#the-four-tiles) · [How the numbers are worked out](#how-the-numbers-are-worked-out) · [Count everything once](#count-everything-once) · [What you can save](#what-you-can-save) · [The CSV file](#the-csv-file) · [The daily summary](#the-daily-summary) · [Use a report in a script](#use-a-report-in-a-script)

## The four tiles

<p><img src="assets/screen-overview.png" alt="Shift overview. Four tiles show 5 open requirements, 3 active orders with 2 past due, 1 dock arrival and an open bill balance of $4,278. The review queue and inbound progress are below them." width="860"></p>

Select a tile to see the records behind it.

| Tile | Counts | In the sample | Watch out for |
| --- | --- | ---: | --- |
| **Open requirements** | Material needs still open in Demand Desk, after its stock and incoming orders | 5 | Stock is already taken off. Do not take it off again |
| **Active orders** | Purchase orders that are issued, on the way or partly received. An order with several lines counts once | 3 | "Past due" also counts orders, not lines |
| **Dock arrivals** | Vendor deliveries with no shared link to a posted receipt | 1 | Someone may have matched it inside Shipping, which Operations cannot see |
| **Open bill balance** | Shared vendor bills, less payments and credits | $4,278.00 | It is not everything you owe. Ledger shares only the bills for shared orders |

A dash means that the evidence is missing or does not add up. It never means zero.

## How the numbers are worked out

**Open requirements** come from Demand Desk with stock and incoming orders already taken off. Operations never adds forecasts to sales, because the same goods could be in both.

**Docked, posted and received** are three different counts. Docked is what Shipping recorded, damaged units included. Posted is the sum of linked receipts that have not been reversed. The order's own received total can be higher, because it can include older receipts that were never shared line by line. The progress bars on **Overview** use the order's own total.

**Billed** adds up the units on active bills for that order line. Drafts and voided bills do not count.

**Open bill balance** takes each shared bill once, less what was paid and what was credited. Disputed bills count. If any bill has a missing or impossible amount, the tile shows a dash rather than a wrong total.

**Remaining to ship** starts from the units sold and takes off the ones Demand Desk has counted as fulfilled, the departures Desk has yet to count, and the packed units. A dash means the evidence is missing or two records conflict, such as a pack that no longer matches its sale.

**A price is flagged** when a bill's unit price differs from the order by more than 1% **and** more than $5.00. Both have to be true. [All the limits](checks.md#limits-in-numbers)

## Count everything once

The same goods and the same money often show up in two apps. These are the easy mistakes.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/outbound-balance-dark.png">
  <img alt="30 bikes sold on DS-2002. 6 shipped and counted by Demand Desk, 4 shipped that Desk has yet to count, 2 packed and 18 still to pack. Subtracting everything both apps report would give 12." src="assets/outbound-balance-light.png" width="860">
</picture></p>

- **Shipments.** Shipping says 10 bikes left, and Demand Desk says 6 are delivered. They are the same bikes. Take 10 off the sale, not 16.
- **Refunds.** Ledger lowers a bill's paid amount when a payment is refunded, and keeps the original payment on record. After a $100 refund on a $1,000 payment, the bill shows $900 paid and $100 credited, and nothing is due. Do not take the payments off a second time.
- **One payment for several bills.** It appears once for each bill, with the amount that applied to it. That amount belongs to the whole bill, even when the bill has several order lines.
- **Voided payments.** They stay in the history and count as nothing. [See one](gallery.md#a-payment-that-was-voided-and-replaced)
- **No payment record.** Older sites can show a paid amount without one. The bill's own amount is the one that counts.

## What you can save

| Output | Holds | Goes to | Good for |
| --- | --- | --- | --- |
| **Export review → CSV** | The queue, one row for each item | Your Downloads folder | A spreadsheet or a handover |
| **Export review → JSON** | Every item, check and feed status | Your Downloads folder | A record of what was found that day |
| **Daily summary**<br>`--watch` | The same as the JSON export | `reconcile` in the shared folder | Sales and Workflow |
| **Full report**<br>`--report` | All of that, plus orders, sales, shipments, returns and the history of every record | The terminal, or a file you name | Your IT person |

Only the full report holds orders and record history. For the sample it is 69 KB, and the JSON export is 11 KB.

> [!CAUTION]
> All four hold business details. Keep them on this PC or in a private place, and never attach one to a public issue.

## The CSV file

From **Overview**, the file follows your search and filters. From any other screen it holds the whole queue. It opens in Excel and other spreadsheets, and text that a spreadsheet could run as a formula is made harmless.

| Column | Holds |
| --- | --- |
| **Mode** | `Site` for your own records, `Sample` for the demo |
| **Site** | The site ID |
| **As of** | The date of the review, in the site's time zone |
| **Control status** | Whether one person both requests and approves purchases, as far as the records show |
| **Check** | The code, such as `R07`. [The 23 checks](checks.md) |
| **Priority** | `high` or `medium` |
| **Role** | Who usually settles it, such as `payables_clerk` |
| **Issue** | The title of the item |
| **Detail** | The figures that disagree |
| **Action** | What to check next |
| **Records** | Every record number involved, such as `PO-4002 / VI-7002` |
| **Finding key** | An ID made from the site, the check, the records and the wording. An item that counts days gets a new one each day |
| **Evidence SHA-256** | The fingerprint of everything the review read. Two files with the same one came from the same records on the same date |

## The daily summary

With `--watch`, Operations saves a summary to the site's `reconcile` folder once a day while it is running. Sales shows how many items are open, and Workflow turns the items into tasks. [Turn it on](connect.md#save-a-daily-summary) when you use either one.

- **When.** After 2 AM in the site's time zone. If the PC was off then, it saves one when Operations next starts. Days that were missed altogether stay missed.
- **Name.** `operations-<date>-<fingerprint>.json`. It never replaces a file. A restart, or saving one by hand, adds a second file on the same day only if something changed.
- **Contents.** The items, the checks and the feed states. It leaves out orders, sales, shipments, returns and record history.
- **Safety.** It refuses to save sample data, or to save into a folder whose site ID has changed.
- **If saving fails,** it says why in its window and tries again every minute. The disk must support hard links, as NTFS and the usual Linux disks do.

## Use a report in a script

`--report` prints the full report as JSON and stops. Add `--demo` to try it on the sample.

```sh
node server.mjs --root /srv/site-data --report > review.json
```

The [exit code](settings.md#exit-codes) says whether the report was made and whether an app's files were rejected. An app that shares nothing at all still gives `0`, so read `feeds` too.

| Key | Holds |
| --- | --- |
| `today`, `site`, `demo` | The date and site of the review, and whether it is the sample |
| `soleOperator` | The **Control status** from the CSV |
| `feeds` | For each app, its `state`, the number of files and records, and the time of the latest one |
| `metrics` | The record numbers behind the first three tiles, and the balance in cents |
| `findings` | The review queue |
| `checks` | All 23 checks, with what each one could see |
| `digest` | The evidence fingerprint |
| `sourceDigest`, `booksDigest` | The same for the shared records alone, and for Ledger's summary of its books. There only when something beside the records was read |
| `orders`, `dispatch`, `sales`, `returns`, `records`, `stockBreakdown` | The details. In the full report only |
| `schema` | The format, `operations.report/1`. Sales and Workflow rely on it |

This prints one line for each app, in the Operations folder on Windows:

```powershell
$review = node server.mjs --root 'C:\SiteData' --report | ConvertFrom-Json
$review.feeds.PSObject.Properties | ForEach-Object {
    [pscustomobject]@{
        App     = $_.Name
        State   = $_.Value.state
        Records = $_.Value.records
        Latest  = $_.Value.latestAt
    }
}
```

A feed that reads `verified` can still be days old, so look at `Latest` too.

**Next:** [work through the queue](user-guide.md) or [see the data in charts](gallery.md).

## Review a bill or inventory value

Under Order tracker, choose **Needs bill review**. Open a line to compare undamaged arrivals, posted receipts and gross billed units. The price difference uses billed quantity times the difference between the bill and order unit prices. It excludes tax and document credits. Review flagged credits and returns separately. An undamaged unit may still need acceptance. An empty list of reasons does not authorize a payment.

Under Checks & feeds, expand **Stock at standard cost**. The breakdown covers positive active Purchasing balances in USD and uses current item costs. Missing costs withhold the total. This view cannot establish historical inventory layers or posted cost of goods sold. Summary exports omit the breakdown and line reviews.
