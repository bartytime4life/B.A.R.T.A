# Project history

Operations is new. The first version was built in December 2026, after the four apps it reads had agreed on one file format. This page shows what was added, in what order, and what is still missing.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tests-over-time-dark.png">
  <img alt="Automated tests passing after each change. First version 49, cancelled shipments 55, returns 65, Sales order trace 72, vendor returns and pickup 80, payments 83, voids and corrections 90, per-site drafts 92, field guide 93, guides and in-app help 104." src="assets/tests-over-time-light.png" width="860">
</picture></p>

## What was added

| Date | Change | Tests |
| --- | --- | --- |
| December 22, 2026 | **First version.** Reads four apps' files, checks them, follows an order and lists what disagrees | 49 |
| | **Cancelled shipments.** Asks for a billing review when a shipment is cancelled after it left | 55 |
| | **Returns.** Follows goods from customers and back to vendors. [#1](https://github.com/bartytime4life/Operations/pull/1) | 65 |
| | **Sales orders.** Search a customer's order number and see everything behind it. [#2](https://github.com/bartytime4life/Operations/pull/2) | 72 |
| | **Vendor returns and pickup.** Flags a packed order that no longer matches its sale. [#3](https://github.com/bartytime4life/Operations/pull/3) | 80 |
| | **Payments.** Compares each payment with its bill, and stops counting a check as done when the evidence is missing. [#4](https://github.com/bartytime4life/Operations/pull/4) | 83 |
| | **Voids and corrections.** Keeps voided bills and payments findable. [#5](https://github.com/bartytime4life/Operations/pull/5) | 90 |
| December 22 and 23, 2026 | **Windows setup.** Daily backups, automatic Node.js and Python, safe restarts after an update, and views that come back afterwards | |
| December 23, 2026 | **One setting per installation.** `operations-root.txt` names the site, and saved views stay with their site. [#6](https://github.com/bartytime4life/Operations/pull/6) | 92 |
| | **Field guide.** Setup, recovery and pilot guides, a two-page brief, the first wiki, and the state of the feeds inside the help panel. [#7](https://github.com/bartytime4life/Operations/pull/7) | 93 |
| | **Guides and in-app help.** One set of guides with charts, a help page that works offline, the demo launcher, and a wiki that follows the repository | 104 |

The four apps had agreed on a [shared file format](alignment/README.md) before the first version. Release 0.2.3 of that format added the links that returns need.

## How it was checked

Each step was run against the real apps, with fictional records in a temporary site, and not only with prepared files. [Tests against the real apps](verification.md) names the exact versions and what each run showed.

## What the tests taught

**Records can arrive out of order.** In one run, the new version of a bill was readable a moment before its payment, and Operations raised a reminder that went away by itself. Ledger now shares the two together ([#50](https://github.com/bartytime4life/Accounting/pull/50)).

**A pack can outlive its sale.** An order was packed, then the sale was changed. Operations now flags such a pack, and Shipping & Receiving makes it wait ([#7](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/7)).

**A cancellation is a new fact.** Taking the original away would hide why an invoice might still exist. That is why cancelled shipments, voided bills and voided payments stay searchable.

**"Cannot tell" is an answer.** A check without its evidence must never look like a pass, so it says **Unavailable** and names what is missing.

## What is still missing

Four checks wait for data that no app shares yet:

| Check | It needs |
| --- | --- |
| **R12** Unpaid bills against the books | Ledger's payables balance and its other unpaid bills |
| **R13** Stock value against the books | Inventory balances from Ledger with matching dates |
| **R14** Requester approved payment | Who approved each payment |
| **R17** Shipped but not invoiced | Customer invoices, which stay private to Ledger |

Other known limits: US dollars only, one computer, and no import from systems outside the suite. None of these has a promised date.

**Next:** [tests against the real apps](verification.md) or [development](development.md).
