# What changed

The newest changes come first. With the business suite installed, updates [arrive by themselves](docs/help/install.md#updates). The number after an entry leads to the full story with every line that changed.

## Not released yet

- **Inventory** lists the builds the Production Demand Desk recorded, under [Used by the Demand Desk](docs/help/inventory.md). One button takes all the parts of a build out of stock, so nobody issues them item by item. Products bought to sell again are listed the same way when they ship.
- The suite's **Switch to B.A.R.T.A** guide can [bring in suppliers, items and stock](docs/help/getting-started.md#3-bring-in-your-lists) from QuickBooks or a spreadsheet. The app copies its records first, and **Undo the last guided import** takes it back.
- An Admin can make a [recovery code](docs/help/people-and-access.md#forgotten-passwords) under **Settings** and use it to choose a new password after a lost one. Until now nobody could let the only Admin back in.

## December 24, 2026

- Workflow can tell the approver when an order still needs a second approval, tell the buyer when an approved order is ready to issue, and list stock counts that wait for approval. The [shared files](docs/reference/shared-files.md) now say so.
- An invoice recorded here before bills moved to Ledger can be finished there. Once its bill is entered in Ledger, it shows **In Ledger** and can't be paid here as well.
- When the Production Demand Desk plans for the site, the smaller planner in this app takes no new plan. One that is already loaded keeps working until you remove it.
- **Settings → Other apps** lists every app of B.A.R.T.A and shows which are open on this PC.
- **Budgets** also lists the account budgets that someone shares in Ledger, with their period and amount. They are shown for reference and don't limit orders.
- An older planner joined with `connect-desk.mjs` now needs [`DESK_ORIGIN`](docs/help/configuration.md#links-to-the-other-apps). Until now any page on port 3000 of this PC was trusted.
- Signing in takes the same time whether or not the name exists.
- On an iPad or iPhone, a date field no longer sticks out of its form.

## December 23, 2026

**For everyone**

- A [sample company](docs/help/install.md#try-the-sample-company-first) shows the whole app with a year of made-up records, seen through the eyes of nine people. It runs beside the real app and never touches it. [#28](https://github.com/bartytime4life/B.A.R.T.A/commit/78d91f70ea8b78bab4d6a9906333fb15ff8acf42)
- **Overview**, **Reports** and other pages draw their figures as charts that can be read at a glance, with the mouse or with the keyboard. [#28](https://github.com/bartytime4life/B.A.R.T.A/commit/78d91f70ea8b78bab4d6a9906333fb15ff8acf42)
- **Help** is part of the app: 30 guides that can be searched, one of them a button away on every page. They take in everything the earlier guides and the long reference file said, and the [wiki](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager/docs) is made from them. [#29](https://github.com/bartytime4life/B.A.R.T.A/commit/836d56b2ae9df52cd1132993a4240e3ccbdd4536)
- More charts: open cases and deliveries on time for managers, how much of each contract is used, an item's stock week by week, where the stock value sits, when the bills are due and how much of an order has arrived. [#29](https://github.com/bartytime4life/B.A.R.T.A/commit/836d56b2ae9df52cd1132993a4240e3ccbdd4536)
- Text is easier to read. On the app's own pages it has the contrast that the accessibility guideline WCAG asks for at level AA. [#29](https://github.com/bartytime4life/B.A.R.T.A/commit/836d56b2ae9df52cd1132993a4240e3ccbdd4536)
- Opening the app while it already runs shows its page instead of an error. [#29](https://github.com/bartytime4life/B.A.R.T.A/commit/836d56b2ae9df52cd1132993a4240e3ccbdd4536)
- The first product tour, with an [interactive walkthrough](docs/Tour.html). [#27](https://github.com/bartytime4life/B.A.R.T.A/commit/340f5d5094cb9f7d955336c4dc256d3ab3c948c1)
- Someone who works alone can finish every review: orders, counts, contracts, budgets, plans and supplier documents. [#25](https://github.com/bartytime4life/B.A.R.T.A/commit/2cc795ae3d93700a28573f0c00a738e0258adca0)
- With the suite installed, what you type into a form is kept if the browser closes, the computer restarts or the app updates itself.

**New areas** [#23](https://github.com/bartytime4life/B.A.R.T.A/commit/ebe0c597b9dc5e301e08842801e129cf45ca91a2)

- Buying: competitive quotes, contracts with a ceiling, department budgets and orders in other currencies.
- Suppliers: a portal of their own, scorecards, qualification with documents and expiry dates, audits and improvement plans.
- Goods: inspection on arrival, returns to vendors, corrective actions, and stock values by weighted average and FIFO.
- Planning: forecasts from real sales, production capacity, a control tower, an executive dashboard, a map of the supplier network, continuity plans and a digital twin.

**Working with the other apps**

- Books, bills and payments stay in Ledger. The general ledger, treasury and accounting connections are for practice in the demo workspace only. [#26](https://github.com/bartytime4life/B.A.R.T.A/commit/cbe2ed5108011fa4ffd4225381179288c15c86e6)
- Links to Sales, Operations and Workflow, and the state of each app's files under **Settings**. [#22](https://github.com/bartytime4life/B.A.R.T.A/commit/0dacdee3c2406d53f18a13c8cb894c4d02eda4c7)
- Goods that the dock sends back to a vendor are taken out of stock once. [#19](https://github.com/bartytime4life/B.A.R.T.A/commit/b60c5ad2db1985a83a77e4c257b94e09019e8188), [#21](https://github.com/bartytime4life/B.A.R.T.A/commit/d13ee7e3e06c513c1637f8675f17ee1e24a75d84)
- A delivery that was already booked in can be joined to its arrival at the dock, so that stock never counts twice. [#20](https://github.com/bartytime4life/B.A.R.T.A/commit/3737f653f0ec065798caa0a462ef5d92a434cfa2)
- A warning before you undo a delivery that Ledger has paid for. [#17](https://github.com/bartytime4life/B.A.R.T.A/commit/ceb7c3b9abfbe00943377cd3458c5aa57d0f015f)
- Vendor bills are read from Ledger, with their due dates and status. New bills are no longer entered here. [#15](https://github.com/bartytime4life/B.A.R.T.A/commit/f6e44594bdbb90fdacce78b639a8362ac3411e64)
- Arrivals recorded in Shipping & Receiving are listed under **Receiving**. [#14](https://github.com/bartytime4life/B.A.R.T.A/commit/74b4dd7d56e9170d49c37fcd5d262cdd5da2e324)
- What production needs is listed under **Requisitions**, ready to turn into requests. [#13](https://github.com/bartytime4life/B.A.R.T.A/commit/ebf17884783563b54c5f672b036bba0c2622a298)

**Setting up**

- Suppliers and items can be loaded from a spreadsheet, with a preview before anything is saved. [#18](https://github.com/bartytime4life/B.A.R.T.A/commit/739bc27346e8c25805137140ef3007944f7e750c)
- The setup fetches Node.js and Python by itself if they are missing, and installs Central Storage Backup.

## December 22, 2026

- **One shared folder** joins this app with the others. It publishes suppliers, items, stock, requests, orders and receipts there. [#10](https://github.com/bartytime4life/B.A.R.T.A/commit/38185f318c14575dd4e63c0d90b70792ec51c91b), [#11](https://github.com/bartytime4life/B.A.R.T.A/commit/9d31154de84c5dbf7b3aea97e3e315a4f3c55386), [#12](https://github.com/bartytime4life/B.A.R.T.A/commit/cb34357d21a427d1164235c475440db25f2fd751), [#16](https://github.com/bartytime4life/B.A.R.T.A/commit/28d8cf6fda6eeb971d912e8877fcc3c8438e0add)
- **Daily copies** of all records, checked and kept for 14 days. **Settings** shows the latest one. [#7](https://github.com/bartytime4life/B.A.R.T.A/commit/611ffe3409b921f19d0428ee40d178cb3ee80155), [#9](https://github.com/bartytime4life/B.A.R.T.A/commit/c5b1c73f889bc2cb7b650b54e82c0e4102355bd6)
- **Working alone:** an Admin may approve their own work, and **Place order** does every step in one press. [#5](https://github.com/bartytime4life/B.A.R.T.A/commit/f4e4f9e0bad8cf7b31c884d15a978c1ca8df5723), [#8](https://github.com/bartytime4life/B.A.R.T.A/commit/8d96380125924fd3a4a8170a7d40e27d1b61c537)
- **Putting things right:** close an order short, reopen or withdraw a request and undo a receipt. [#1](https://github.com/bartytime4life/B.A.R.T.A/commit/c7e2fe9605f1c1551fe2cdf5f74de305be7ca05a), [#4](https://github.com/bartytime4life/B.A.R.T.A/commit/5ba2b4e64de40ba1ae08697083b494b807ce4bb5)
- A form keeps what you typed when someone else saves a change. [#3](https://github.com/bartytime4life/B.A.R.T.A/commit/3935dbf4f57373458a75c84e3e0ccab5897cb7fe)
- Several invoices for one order, with shipping and tax. [#2](https://github.com/bartytime4life/B.A.R.T.A/commit/edf21ed1779aa47d270011e83b9a19f37aa055d7)
- Fixes in stock, lot tracking and the Demand Desk. [#6](https://github.com/bartytime4life/B.A.R.T.A/commit/c120ade5654f7476d07f0b690af7a135c771f9f9)

## December 21, 2026

- The [first version](https://github.com/bartytime4life/B.A.R.T.A/commit/85fdd05): requests, orders, approvals and a shared workspace for a team, joined with the Demand Desk.
- Spending limits, warehouses and bins, lots and serial numbers, barcodes, stock counts and automatic reordering.

All commits are in the [history](https://github.com/bartytime4life/B.A.R.T.A/commits/main/apps/purchasing-manager).
