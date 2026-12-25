# Tests against the real apps

This is the test record behind the guides. It names the exact versions of the apps, what each run did and what it showed. It is written for a technical reader. [Project history](history.md) has the short version.

[Four apps](#four-apps) · [Repeat the checks](#repeat-the-checks) · [Returns](#returns-and-mixed-version-sites) · [With Sales](#six-app-check-with-sales) · [Pickup](#pickup-and-cancellation-checks) · [With Workflow](#merged-apps-payments-and-workflow) · [Payments](#vendor-payments-and-corrections) · [Setup and removal](#setup-and-removal) · [Ledger's books](#ledgers-summary-and-barta) · [Size](#size-test)

## Four apps

On December 22, 2026, the four source applications ran against a temporary site with fictional customers, stock and documents. Operations read the published files via its local report endpoint after each step. No production files or external payment services were used.

| Application and tested commit | Interface exercised |
| --- | --- |
| [Demand Desk](https://github.com/bartytime4life/production-demand-desk/commit/5aa40555b49bc65ed6dcc6137b5b9243e1f3af65) | Local HTTP server, bills of materials, stock, sales and shipment sync |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager/commit/28d8cf6fda6eeb971d912e8877fcc3c8438e0add) | Local API, distinct buyer and approver, order, receipt and bill status |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/8f83ad95d2afa664adc9e85e40f13f9f9a05f1ea) | Application store, dock receipts, shipping, cancellation and publisher |
| [Ledger](https://github.com/bartytime4life/Accounting/commit/e7360f647025792470dcacdb0001df20be2cbf09) | WSGI test client, customer, vendor bill, customer invoices and recorded payment |

The table identifies the builds that produced the saved fixture. A second run from an empty site with [Ledger #42](https://github.com/bartytime4life/Accounting/commit/8faad3b051dce244f40b70a8ef84bd4b31161071) and [Demand Desk #20](https://github.com/bartytime4life/production-demand-desk/commit/8cc8c79c8c40af7bd35e7062c0e3925a2e1aa64f) reproduced the results. The latter update changed only its tests and test runner.

## Results from the source applications

- **Inbound.** DS-0002 required 40 wheels for 20 bikes. MR-0001 led to PR-1001 and PO-1002 at $25 per wheel. Arrival AV-0001 appeared once despite a retry. GR-1003 posted 40 to stock. Purchasing refused a second receipt. Demand Desk showed the need as covered.
- **Payables.** Ledger approved VI-0001 for $1,000. It refused an excess bill. A recorded payment changed Purchasing from “To pay” to “Paid” and the published Operations balance from $1,000 to $0.
- **Outbound.** DS-0001 used 10 bikes from opening stock. SH-0001 dispatched four. Shipping refused seven when six were left. SH-0002 dispatched six. Repeated submission did not create another departure. Ledger invoiced $1,800 and $2,700 respectively and rejected a second invoice for the same units.
- **Reversal.** Cancelling SH-0002 left six units invoiced in Ledger. Operations withheld the remaining quantity while Desk still counted the departure. After sync, Desk stock and the remaining quantity both returned to six, including on repeat sync. Ledger’s four journal entries balanced. The cancellation requires billing review even when the entries balance.

The invoice amounts above were checked directly in Ledger. Its outbox does not publish customer invoices. OPS01 prompts review using the shipment history alone. It neither establishes an outstanding invoice nor initiates a credit.

## Repeat the checks

Run `npm test` with Node.js 24 or later. [The integration test](../test/integration.test.mjs) reconstructs 26 original batches with 27 revisions and 14 distinct records from [synthetic fixtures](../test/fixtures/prairie-test). It verifies original byte counts and hashes, checks intermediate dispatch states and confirms private fields stay out of the report. The captured outboxes can be replayed without installing the four producers. A replay tests Operations against these versions. Retest the producers when they change.

For the browser suite, install Google Chrome and run the commands below from the repository root.

```sh
npm ci --ignore-scripts
npm run preview
npm run test:browser
```

Chrome runs at 1440×900, 1024×768, 768×1024, 390×844 and 320×640. The two phone profiles emulate touch. Checks include navigation, queue counts and filters, order history, browser downloads, the help page, the offline sample, the captured cancellation, and the four-source order trace. Screenshots go to `dist/layouts`. CI keeps the **operations-layouts** artifact for seven days. These checks cover Operations in Chrome, without certifying physical devices or other browser engines.

## Returns and mixed-version sites

A fresh run of the same 22 steps used [Shipping #2](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/8f83ad95d2afa664adc9e85e40f13f9f9a05f1ea), [Desk](https://github.com/bartytime4life/production-demand-desk/commit/baf1a6fe84640bffac58b10fd1d98629ba6795b5), [Purchasing](https://github.com/bartytime4life/purchasing-manager/commit/3737f653f0ec065798caa0a462ef5d92a434cfa2) and [Ledger](https://github.com/bartytime4life/Accounting/commit/1bb512717f682c4ab0de886568b39f7fd99a26d4). All four feeds verified on the same site with Shipping publishing 0.2.2 and the other apps publishing 0.2.3.

The returns exercise used the same three apps with a separate test build of Shipping from [PR #4](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/4), which includes [PR #3](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/3). The [captured example](../test/fixtures/returns) came from [7c189ed](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/7c189ed2b289f4fb05327195549e93d77d85cc32). The refund, credit and vendor return sequence also ran on [46f9e40](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/46f9e4012e5def7ee7c515122a58ddc108ef57aa). These trials do not establish that a deployed Shipping instance publishes returns.

| Step | What the applications showed |
| --- | --- |
| Customer sent back two bikes from SH-0001 | AV-0002 listed one damaged unit. Desk restocked one usable bike after review. |
| Refund | Desk reduced the sale to eight. Ten shipped less two acknowledged returns left eight fulfilled, zero to ship. Ledger credited $900 once. Repeating the credit step did not duplicate it. |
| Replacement scenario, separate copy | Desk retained ten sold and eight fulfilled, leaving two due. Ledger also offered a credit. The operator needs to reconcile the customer's choice before acting. |
| Customer return cancellation | After a credit had been issued, Shipping cancelled the return. Desk restored the sale to ten fulfilled. Ledger still showed two credited units and suggested invoicing two. OPS03 asks for a billing review without assuming any credit exists. |
| Vendor return | SH-0003 linked to AV-0001. Purchasing reduced available wheels from 40 to 38. After cancellation and reversal, stock returned to 40. The posted receipt stayed at 40. |

The [returns test](../test/returns.test.mjs) replays 27 batches containing 28 revisions at the point before the vendor return was cancelled. It also varies the evidence to test replacement, pending and inconsistent returns. Only synthetic outboxes are included. The Desk decision and accounting entries remain in their respective apps. A browser download or scheduled summary omits the returns table.

## Six-app check with Sales

On December 22, 2026, the [Sales suite test](https://github.com/bartytime4life/Sales/blob/94dbd282d66a5d833eed9be41479d204431f003e/scripts/suite-smoke.mjs) ran with this version of Operations and the current main branch of each app. It uses a temporary site and fictional records.

| Application | Commit | Contract published |
| --- | --- | --- |
| Sales | [94dbd28](https://github.com/bartytime4life/Sales/commit/94dbd282d66a5d833eed9be41479d204431f003e) | None. Orders travel through Desk. |
| Demand Desk | [3877d20](https://github.com/bartytime4life/production-demand-desk/commit/3877d2096990e8c865d08900f216ec6b5c2725aa) | 0.2.3 |
| Purchasing Manager | [d13ee7e](https://github.com/bartytime4life/purchasing-manager/commit/d13ee7e3e06c513c1637f8675f17ee1e24a75d84) | 0.2.3 |
| Ledger | [6fb47b2](https://github.com/bartytime4life/Accounting/commit/6fb47b2d5b415efc2c1aa039f6b6dad5cb573459) | 0.2.3 |
| Shipping & Receiving | [8f83ad9](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/8f83ad95d2afa664adc9e85e40f13f9f9a05f1ea) | 0.2.2 |

Sales booked three kits as SO-1001. Desk published DS-0001 and MR-0001, Purchasing raised PR-1001 for the five missing tubes, and SH-0001 dispatched two kits. Operations verified all four feeds, linked those four records to SO-1001 and showed one kit remaining. Sales then read the summary saved by Operations.

The same test passed with Shipping at [24e87a4](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/24e87a4), an earlier version of pull request #5, which publishes 0.2.3. It covers one order line. Orders with several lines, shared requirements and cancelled lines are covered by the [Sales order tests](../test/sales.test.mjs) with synthetic records.

## Pickup and cancellation checks

The December 22 follow-up used separate synthetic sites with [Desk 3877d20](https://github.com/bartytime4life/production-demand-desk/commit/3877d2096990e8c865d08900f216ec6b5c2725aa), [Purchasing d13ee7e](https://github.com/bartytime4life/purchasing-manager/commit/d13ee7e3e06c513c1637f8675f17ee1e24a75d84) and [Ledger 6fb47b2](https://github.com/bartytime4life/Accounting/commit/6fb47b2d5b415efc2c1aa039f6b6dad5cb573459). The 22-step sale and receipt exercise passed with Shipping 8f83ad9 and with [the pickup change](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/pull/7). The separate returns sequence ran with [the Shipping preview](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/24e87a4e423533cc74803b673d9be10bed05bfed) and [the pickup change on the newer carrier branch](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/9194ebce88b5e913c4d6bfcac744acd23f455df4). These local trials exercised app code and synthetic outboxes. No carrier account, live stock or payment service was involved.

- Cancelling SH-0003 left 38 available until Purchasing reversed the stock movement. The available count then returned to 40. The receipt stayed at 40. OPS04 keeps the shipment linked to PO-1002 in both states.
- With a replacement sale of ten, eight fulfilled and a return of two, removing the sale ID on the acknowledged return line previously left two available in Operations. Shipping allowed zero. Operations now withholds the estimate under OPS02 and links the shipment for review.
- The follow-up sample reduces DS-2002 from 30 to 11 after ten departures and two packed units. OPS05 identifies the one excess unit. The layout test follows the alert from the sale and traces a cancelled vendor return from the queue through the order to the original shipment.
- Editing a packed sale's destination in Demand Desk reproduced a stale pickup in Shipping. The separate Shipping change leaves that pack waiting and publishes no departure. Operations never displays the destination.

After the Sales trace and pickup guard were combined, the six-app smoke test and returns sequence both passed with [Ledger 395814e](https://github.com/bartytime4life/Accounting/commit/395814e1eb94919112397b7930f4d13896163fb3) and two Shipping revisions. The first matched [main after #7](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/5d5ccc94e19ff8e72b198a0b8b9888e1b875ff8c). The second was [the carrier and Sales candidate](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/396cf66574c09be358270270f53b47616e9e8315). Each run used its own temporary site. Both runs reported two kits to invoice at $123.45 each, with one of the three kits remaining to ship.

## Merged apps, payments and Workflow

Later on December 22, the Sales suite test passed with the merged main branches of Sales [6b9dca1](https://github.com/bartytime4life/Sales/commit/6b9dca15a1d7b3100350e14e9a62c6acc88a027e), Demand Desk [527af9a](https://github.com/bartytime4life/production-demand-desk/commit/527af9a4dd5b98f50b1268c23d2d271e20680d8a), Purchasing [0dacdee](https://github.com/bartytime4life/purchasing-manager/commit/0dacdee3c2406d53f18a13c8cb894c4d02eda4c7), Ledger [1512239](https://github.com/bartytime4life/Accounting/commit/15122398c001f28ae0b5a2af0d6c1a5b98e6a999) and Shipping [76e2ea6](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/76e2ea6c225074a6c2118402be077a292ccf2178). All five publish or accept contract 0.2.3. The test now also ships the last unit, records a customer return, acknowledges it in Desk and cancels it.

Ledger now publishes payments. Its own code entered a bill and a $100 payment against Purchasing's sample orders, and Operations read both. R08 then ran for the first time and raised nothing. R14 needs a payment approver, which Ledger leaves empty, so Operations reports it as unavailable instead of checked.

## Vendor payments and corrections

The [payment replay](../test/fixtures/payments) uses synthetic outboxes from [Demand Desk](https://github.com/bartytime4life/production-demand-desk/commit/527af9a4dd5b98f50b1268c23d2d271e20680d8a), [Purchasing](https://github.com/bartytime4life/purchasing-manager/commit/0dacdee3c2406d53f18a13c8cb894c4d02eda4c7), [Shipping](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/76e2ea6c225074a6c2118402be077a292ccf2178) and [Ledger](https://github.com/bartytime4life/Accounting/commit/d898f6c11b718e4040a62ecec8cc7420282a00de). All four publish 0.2.3. Run `node --test test/integration.test.mjs` for both this capture and the earlier bill-only format.

The new 36 batches contain 37 revisions. PO-1002 received 40 wheels. Voiding PAY-0001 reopened $1,000. Voiding VI-0001 left 40 received and zero billed. Replacement bill VI-0002 restored 40 billed. A $125 credit and payments of $600 and $275 settled it with no balance left. Search for PAY-0001 to see both voids and the replacement. The browser checks use this capture at all five sizes.

A separate branch of the test reissued the $1,000 payment on the original bill, then refunded $100. The payment stayed at $1,000, the bill showed $900 paid and $100 credited, and the balance stayed at zero. Ledger withheld approver identities, so R14 lacked evidence for an identity comparison.

[Ledger #49](https://github.com/bartytime4life/Accounting/pull/49) exposed a new bill revision before the corresponding payment revision. Reading between the two updates during reversal or reissue produced a temporary R08 reminder. [Ledger #50](https://github.com/bartytime4life/Accounting/pull/50) published both revisions together in one manifest for each of the five paired changes tested. Both versions agreed at all ten completed checkpoints. Operations also tests the older intermediate states by withholding the corresponding payment revision in memory.

## Setup and removal

On December 23, 2026, the steps in the guides were run against the current main branch of every app: Sales [7eec3d6](https://github.com/bartytime4life/Sales/commit/7eec3d6), Demand Desk [cea1302](https://github.com/bartytime4life/production-demand-desk/commit/cea1302), Purchasing [2cc795a](https://github.com/bartytime4life/purchasing-manager/commit/2cc795a), Shipping [ca8e596](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/commit/ca8e596), Ledger [053724f](https://github.com/bartytime4life/Accounting/commit/053724f), Workflow [269c78e](https://github.com/bartytime4life/Workflow/commit/269c78e) and Central Storage Backup [c2137c6](https://github.com/bartytime4life/Business-Central-storage-Backup/commit/c2137c6). All of it used temporary folders on Linux.

- **All seven apps on one new shared folder.** Each started, answered and created its database. Operations read the folder. The backup app then archived and verified all six databases.
- **A shared folder with an app that was never opened.** The backup stopped with `Missing sales/sales.sqlite` or the same for another app. After each app was opened once, it succeeded. The [connection guide](connect.md#2-point-each-app-at-it) sets every app at the same time for this reason.
- **A shared folder without Sales or Workflow data.** With [`CENTRAL_OPERATIONS_SITE=1`](backups.md#if-you-do-not-use-sales-or-workflow), the backup succeeded with the data of the four publishing apps. Without Ledger's data it still stopped, as it should.
- **A restore, from archive to review.** The backup app checked an archive, unpacked it into a new folder and refused to unpack into the same folder twice. Operations opened the recovered `data/site` and verified all four apps. The site was the captured test site described above, and its database files were stand-ins, so this covers the shared files and not the other apps' own restores.
- **Deleting the Operations folder.** The next backup failed for the whole suite, in three different installation layouts. After the [documented step](uninstall.md#retire-operations-and-keep-the-suite), it succeeded again, and the earlier archives were still there.
- **An update while a page was open.** The old process ended, the new one answered, and the open pages came back without an error.
- **The seven-app Sales test** passed with this version of Operations. It passed again later that day with newer versions of three apps: Sales [b4ae0eb](https://github.com/bartytime4life/Sales/commit/b4ae0eb), Demand Desk [8257f89](https://github.com/bartytime4life/production-demand-desk/commit/8257f89) and Purchasing [340f5d5](https://github.com/bartytime4life/purchasing-manager/commit/340f5d5).

The backup app, its scheduled tasks and the installer are made for Windows. These runs used the real backup code with the Windows parts replaced, so they do not show that every step works on a given PC.

## Ledger's summary and B.A.R.T.A

On December 25, 2026, this version ran on Linux with the Ledger version that first shares [a summary of its books](checks.md#what-ledger-says-about-its-books), and the current main branch of the other apps.

- **Ledger to Operations.** Ledger's online app connected to a test site with one shipment. R12 and R17 became full checks, and R17 flagged the shipment. After Ledger invoiced it, the finding went away. The Workflow copy of the checks gave the same answers. R13 read **Unavailable**, because that site has no inventory account in use.
- **An older Ledger, a damaged summary and an old one.** The three checks read **Unavailable** and say why. Every other check is unaffected.
- **The seven-app Sales test** passed.
- **B.A.R.T.A.** With these versions copied into it, all 12 apps started from its page with sample data and stopped again.

Ledger itself was not run on Windows for this.

## Size test

Operations reads the whole history on every refresh. `node scripts/size.mjs` copies the sample's documents under new numbers and times the reading, checking and reporting. On December 23, 2026, on a 4-core Linux machine with Node.js 24:

| Record changes | Files | One refresh |
| ---: | ---: | ---: |
| 84 (the sample) | 54 | 0.01 s |
| 4,037 | 2,827 | 0.1 s |
| 20,117 | 14,107 | 0.5 s |
| 40,217 | 28,207 | 1 s |

These times leave out the browser. With the largest site, opening the page took about 2.5 seconds in Chromium on the same machine. Windows opens many small files more slowly, above all with a virus scanner, so expect longer times there. This was not measured on Windows.

**Next:** [project history](history.md) or [development](development.md).
