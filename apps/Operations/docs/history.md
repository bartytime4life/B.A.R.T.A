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
| | **Returns.** Follows goods from customers and back to vendors. [#1](https://github.com/bartytime4life/B.A.R.T.A/commit/2d8f757cb688fe97af25ff36340a1b30a4f670d0) | 65 |
| | **Sales orders.** Search a customer's order number and see everything behind it. [#2](https://github.com/bartytime4life/B.A.R.T.A/commit/963b0aa6a29fc9d51699d5ec93e35128062023a5) | 72 |
| | **Vendor returns and pickup.** Flags a packed order that no longer matches its sale. [#3](https://github.com/bartytime4life/B.A.R.T.A/commit/753570923d80359bd1b90be8400cf7154f9440e7) | 80 |
| | **Payments.** Compares each payment with its bill, and stops counting a check as done when the evidence is missing. [#4](https://github.com/bartytime4life/B.A.R.T.A/commit/c64522981e55759d34b7647e796fefdb90981a1c) | 83 |
| | **Voids and corrections.** Keeps voided bills and payments findable. [#5](https://github.com/bartytime4life/B.A.R.T.A/commit/cdf0252de6c3cb1364d075e0824019a70426b0ec) | 90 |
| December 22 and 23, 2026 | **Windows setup.** Daily backups, automatic Node.js and Python, safe restarts after an update, and views that come back afterwards | |
| December 23, 2026 | **One setting per installation.** `operations-root.txt` names the site, and saved views stay with their site. [#6](https://github.com/bartytime4life/B.A.R.T.A/commit/76c2ddfdaefcd6685015ef98c88069f87feb4ad4) | 92 |
| | **Field guide.** Setup, recovery and pilot guides, a two-page brief, the first wiki, and the state of the feeds inside the help panel. [#7](https://github.com/bartytime4life/B.A.R.T.A/commit/a7eed605e16199819cd3ff392190539f40302895) | 93 |
| | **Guides and in-app help.** One set of guides with charts, a help page that works offline, the demo launcher, and a wiki that follows the repository | 104 |

The four apps had agreed on a [shared file format](alignment/README.md) before the first version. Release 0.2.3 of that format added the links that returns need.

## How it was checked

Each step was run against the real apps, with fictional records in a temporary site, and not only with prepared files. [Tests against the real apps](verification.md) names the exact versions and what each run showed.

## What the tests taught

**Records can arrive out of order.** In one run, the new version of a bill was readable a moment before its payment, and Operations raised a reminder that went away by itself. Ledger now shares the two together ([#50](https://github.com/bartytime4life/B.A.R.T.A/commit/d898f6c11b718e4040a62ecec8cc7420282a00de)).

**A pack can outlive its sale.** An order was packed, then the sale was changed. Operations now flags such a pack, and Shipping & Receiving makes it wait ([#7](https://github.com/bartytime4life/B.A.R.T.A/commit/5d5ccc94e19ff8e72b198a0b8b9888e1b875ff8c)).

**A cancellation is a new fact.** Taking the original away would hide why an invoice might still exist. That is why cancelled shipments, voided bills and voided payments stay searchable.

**"Cannot tell" is an answer.** A check without its evidence must never look like a pass, so it says **Unavailable** and names what is missing.

## What is still missing

One check waits for data that no app shares yet. **R14**, requester approved payment, needs to know who approved each payment, and Ledger has no approval step.

R12, R13 and R17 waited too, until Ledger began to share [a summary of its books](checks.md#what-ledger-says-about-its-books) in December 2026.

Other known limits: US dollars only, one computer, and no import from systems outside the suite. None of these has a promised date.

**Next:** [tests against the real apps](verification.md) or [development](development.md).
