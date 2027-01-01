# What has changed

The newest changes are first. Books upgrade themselves when a newer Ledger opens them. [Update Ledger](docs/install.md#keep-it-up-to-date) to get these.

## January 2027

### Cost of goods sold

- **Invoices → Shipments → Cost of goods sold** prepares one entry that moves the cost of what shipped from stock to cost of goods sold, at the cost of its parts, as Production Demand Desk shares it. Labor stays out, because payroll already books the wages. You check it and post it. Returns and cancelled shipments move their cost back. [How it works](docs/help/orders-and-shipments.md#cost-of-goods-sold).

### Make payday

- **Make payday** shows the real payday and cost once the approved payroll is posted from Payroll's file, even before the payday. Nothing has to be typed. [How it works](docs/help/make-payday.md).

### Reconcile

- One entry can be matched to several bank transactions, so a payroll that left the bank as separate paychecks can be reconciled. Choose **Match with others**. [How it works](docs/help/bank.md).

### Make payday

- **Make payday** shows whether there is enough for the next payroll. When there isn't, it lists the moves that could cover it: orders packed and still here, late invoices, and bills or orders that could wait. Tick them to see what each one does. It reads your books and the connected apps, and changes nothing. [How it works](docs/help/make-payday.md).

### Moving in

- An import that only matches accounts, in books whose opening balances were typed by hand, now keeps your choices. Before, they were dropped without a word. Two accounts with the same name and type but different numbers each keep their own choice too. [How it works](docs/help/moving-in.md).

### Invoices

- An invoice can carry the **Customer’s order number**. It prints on the PDF as **Your order**. An invoice made from a shipment starts with the number from the sale.

## December 2026

### Accounts

- On your own computer, the first person makes an account and everyone after that needs an invitation from an owner. People who already have an account sign in as before. A server you run adds its first person with `add-user`, as the server guides say.

### Moving in

- **Import → Undo it** takes back the newest import: its accounts, contacts, changed details and opening balances. [How it works](docs/help/moving-in.md#correct-them-later).
- Importing again updates contact details that changed in the other system, and keeps what you corrected here. Addresses and payment terms come across too.
- More layouts are read correctly: vendor reports with a phone or email line under the name, customer lists with a company name beside the display name, and trial balances with empty first columns.
- The suite's **Switch to B.A.R.T.A** guide can fill in the import for you. Your companies page now says when its records are waiting.
- A new company no longer ends up with two of the same account. An imported **Business Checking**, **Inventory Asset**, **Rent or Lease**, **Sales of Product Income** or single credit card is matched to the starter account until you say otherwise, and later imports remember your choices.

### Operations

- With the other apps connected, Ledger now tells Operations whether unpaid bills add up to accounts payable, what the inventory account holds and which shipments still need an invoice. Operations can then run three checks that had nothing to go on. [What is in the summary](docs/suite.md#what-is-shared-and-what-isnt).

### Payroll

- **Journal → New entry → Fill in from Payroll** reads the file that the suite's new Payroll app makes for each payday. You check the entry and post it, and the same payroll can't be posted twice. Since January it also reads the file Payroll makes for each tax payment. [How it works](docs/help/journal.md#post-a-payday-from-payroll).

### Unfinished forms and an assistant

- An invoice, bill, estimate or journal entry you haven't saved comes back after the browser closes or Ledger restarts, now without the other business apps too ([#71](https://github.com/bartytime4life/B.A.R.T.A/commit/38ec41d704a78d81f218494c2e5e4e5f1da73c7c)). [How it works](docs/help/home.md#if-youre-interrupted).
- **Ask Qwen** is an optional assistant that explains bookkeeping. It runs on your own computer, and can't see or change your books ([#73](https://github.com/bartytime4life/B.A.R.T.A/commit/4de851fe456ac506a81e0bfe628aeba0c0091101)). [Add it](docs/install.md#add-the-assistant).
- On a phone, you can scroll the last amount on a page clear of the **Ask Qwen** button.
- A server keeps unfinished forms with the books. A Linux server no longer shows a warning in every form.
- Try one [sample payment](docs/payment.html) without installing anything ([#69](https://github.com/bartytime4life/B.A.R.T.A/commit/c9b4ee99ce424888d09f736dd9a319a0e24482e9)), or download a [demo kit](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip) with an example from every app in the suite ([#74](https://github.com/bartytime4life/B.A.R.T.A/commit/c820fbceb6051eef275ac4b98ea6a61ec838efc2)).
- The guides cover the three apps that joined the suite: Maintenance, Compliance & Safety, and Continuing Education & Training. They also use the suite's new **Connect the apps**, which [asks three questions](docs/suite.md#connect-them-on-one-windows-computer) instead of needing commands.

### Backups and updates

- Every backup checks the attached files, and a restore puts back one that was lost or damaged ([#59](https://github.com/bartytime4life/B.A.R.T.A/commit/677bf9c40cf50e8b96b99dc8fee568e40e41d5fe), [#65](https://github.com/bartytime4life/B.A.R.T.A/commit/879e4d05a477d2b1f5a99136134f4b658b13beb6)).
- A missing or damaged attached file no longer stops backups. Ledger backs up the books and every other file, and **Settings → Backups** names that one and its invoice or bill until it is attached again. The same page says when automatic backups have stopped.
- One damaged file no longer stops the recovery of a whole server. Ledger brings back everything else, says plainly that the recovery isn't complete, and [lists what is missing](docs/troubleshooting.md#after-an-incomplete-recovery).
- Ledger comes back by itself after an update when its folder has a space in its name ([#60](https://github.com/bartytime4life/B.A.R.T.A/commit/5696689620246cf8070a30fccfcae17cd8b5c56b)).
- Setting up a Windows server from a downloaded ZIP no longer stops at the shared desktop backup ([#58](https://github.com/bartytime4life/B.A.R.T.A/commit/dbb16b4bd1c2164b4cf616f9244081502c6845d9)).
- In the income statement PDF, shares of revenue stay right when an account is named like the total ([#66](https://github.com/bartytime4life/B.A.R.T.A/commit/9bc9f5e584125671ce6e9267a989bfa65fb30068)).

### Charts and lists

- **Home** shows income, expenses and profit for each month, and your cash from day to day ([#62](https://github.com/bartytime4life/B.A.R.T.A/commit/0d86c56c444d521069b98a7836b334d2b2246b04)).
- The income statement, balance sheet and cash flow open with a chart, and compare with a year earlier.
- Bars show how late each customer is, what each job earned and how much of a budget is left.
- PDFs of the reports carry your business's name.
- On phones and tablets, wide lists become cards, so no amount is cut off ([#64](https://github.com/bartytime4life/B.A.R.T.A/commit/7719beeba8fe09e473c58b65c2415b6313f488ad)).
- On an iPad or iPhone, date fields no longer run into each other.
- On a phone, the pages are behind one **Menu** button, so your figures come first.
- An open invoice or bill reads like one on paper, and every date reads like Dec 17, 2026.
- Browser tabs and bookmarks show Ledger's green mark.

### Guides, help and a demo

- **Help** is built into both editions. It opens at the topic for the page you're on, and works offline.
- `Demo.cmd` opens Ledger on two years of made-up books, with orders and shipments from the other apps.
- The [tour](docs/tour.md) starts with one sale you can watch from start to finish, and there is a [two-page overview](docs/ledger-overview.pdf) to print or send.
- New guides cover installing, uninstalling, the Business Suite, how Ledger works, security, backups, troubleshooting and what has been tested.
- **Bills** opens again for a company with an unpaid bill for a Purchasing Manager order ([#61](https://github.com/bartytime4life/B.A.R.T.A/commit/06454b6d6b0d80746e74494f385f81c70e910b5c)).

### Invoices and bills

- See who owes what, by how late it is, and send each customer a statement ([#13](https://github.com/bartytime4life/B.A.R.T.A/commit/3d2fc0fdef503e4383a7fd9798b48983a80c66d5)). See the same as of any past date ([#54](https://github.com/bartytime4life/B.A.R.T.A/commit/9fab57e8693833c93d7783d38d8d3ad6402c6b58)).
- Download invoices as PDFs with your own business details ([#9](https://github.com/bartytime4life/B.A.R.T.A/commit/7fc4bc1fb94ecc4aaf726a7d5320fb1f9575b069)), or have Ledger email them ([#39](https://github.com/bartytime4life/B.A.R.T.A/commit/64a786d261fbd4ef35ad83c0e623dcf8a8962060)), along with estimates and statements ([#42](https://github.com/bartytime4life/B.A.R.T.A/commit/8faad3b051dce244f40b70a8ef84bd4b31161071)).
- Quote a price with an estimate, then turn it into an invoice ([#23](https://github.com/bartytime4life/B.A.R.T.A/commit/2898cf238a5821e13b1867105750d91317691b2c)).
- Repeat invoices ([#19](https://github.com/bartytime4life/B.A.R.T.A/commit/f2e9e15d8f9eb24ff50f59185997b9b571a90ec1)) and bills ([#34](https://github.com/bartytime4life/B.A.R.T.A/commit/3b00a0713f1f416a324b9e642b537e1ddf1b0c6b)). A person still posts each one.
- Pay several invoices or bills with one payment ([#17](https://github.com/bartytime4life/B.A.R.T.A/commit/a9348358985da72c48e917a7c43adead330e30e1)).
- Give credits and refunds ([#21](https://github.com/bartytime4life/B.A.R.T.A/commit/407d77b13338a44d9b2979f5df441ab265ea21b4)), and undo a wrong payment or entry ([#32](https://github.com/bartytime4life/B.A.R.T.A/commit/ea73949fab5facabb3c42465ef2ae0e83c0f0f97)).
- Attach receipts to bills and invoices ([#24](https://github.com/bartytime4life/B.A.R.T.A/commit/22b51a269b9f3be93854824e6b7214da6e3ec098)).
- Bill part quantities, and reuse past descriptions and prices ([#33](https://github.com/bartytime4life/B.A.R.T.A/commit/5737d1ae575e20951c6856975727863f55b2f9d6)).

### Bank and card statements

- Import the file your bank gives you, as it is: CSV, QFX, QBO or OFX ([#26](https://github.com/bartytime4life/B.A.R.T.A/commit/cc90d43a16f160544bc8d869be2bcebbad3713af)).
- Sort many transactions at once, with suggestions from last time ([#25](https://github.com/bartytime4life/B.A.R.T.A/commit/ce1e99bba2e06e1acb2039160194b98dfcc6fa0d)).
- Match one bank line to several entries ([#18](https://github.com/bartytime4life/B.A.R.T.A/commit/4a955fd2adf10afb0fb110b59c1c736aad112a04)).
- Reconcile credit cards, and pay bills by card ([#28](https://github.com/bartytime4life/B.A.R.T.A/commit/7be4c58733a84c6c3114b54806ee97f204a09cff)).

### Reports and planning

- Start on a **Home** page with cash, balances and what needs doing ([#29](https://github.com/bartytime4life/B.A.R.T.A/commit/285512b61778b022ee7f9801553121e18ff6959a)).
- See the income statement month by month ([#31](https://github.com/bartytime4life/B.A.R.T.A/commit/513eecb668443e7ec78d09bce08287160d674ded)) or by job ([#35](https://github.com/bartytime4life/B.A.R.T.A/commit/e440bdfdf3587e8b9387dc2bf2b4a49d512f2270)).
- Set budgets, and share the ones you choose with the other apps ([#51](https://github.com/bartytime4life/B.A.R.T.A/commit/9943f5baddf43e28f69e6901c8a538c57da3b8b3)).
- Add up what each contractor was paid, for Form 1099-NEC ([#30](https://github.com/bartytime4life/B.A.R.T.A/commit/ded1f94d6afae08f1e9e16dc48fd8d3d079dbaec)).
- Close a finished month or year ([#14](https://github.com/bartytime4life/B.A.R.T.A/commit/2f4df2559054fd335853bdf1ccdee249aebec94c)).
- Export everything as spreadsheets ([#22](https://github.com/bartytime4life/B.A.R.T.A/commit/4eba012a30e69d7f9cd304e3dd2cdf6ef42aa5e8)).

### The online edition

- Sign-in, several companies, a role for each person, a permanent change history, and daily backups that are checked ([#1](https://github.com/bartytime4life/B.A.R.T.A/commit/a788cafb11c1922c63ddaaaabe5bea388018658f)). Two-step sign-in ([#5](https://github.com/bartytime4life/B.A.R.T.A/commit/834409e33ff96ed2005374b28b52c0df64497064)).
- Setting up a company picks starter accounts for the type of business, and brings in opening balances ([#2](https://github.com/bartytime4life/B.A.R.T.A/commit/e29c71945210b603012a3d85bf9cb542681dca8c)).
- Customers, vendors, sales tax, and voiding ([#3](https://github.com/bartytime4life/B.A.R.T.A/commit/52a2a75bdb06113d056b5ee1f4df6eb839c02c0e)).
- Move in from other accounting software, by file or by connecting once ([#6](https://github.com/bartytime4life/B.A.R.T.A/commit/4b72a1af2c6e76987baff311366273cbd1d1a72e)).
- Guides and setup for a Linux server ([#4](https://github.com/bartytime4life/B.A.R.T.A/commit/856d395da442a1357af272e5a9f34849bce62774)) and a Windows server without Docker ([#10](https://github.com/bartytime4life/B.A.R.T.A/commit/12c050097cac8a41e12b2360377d67a6faba2b39)).

### The Business Suite

- Enter bills from Purchasing Manager's orders ([#27](https://github.com/bartytime4life/B.A.R.T.A/commit/81a1f7805dd9b7ec897a86e595114f8a6761cb94)), and hold a payment until the goods arrive ([#36](https://github.com/bartytime4life/B.A.R.T.A/commit/6e8c73403053db54cf3f11df6880e53a7a130167)). Purchasing Manager sees which orders are billed and paid ([#40](https://github.com/bartytime4life/B.A.R.T.A/commit/e00d22e4a6eff9488cf7f015df92ac9c5e150ba9)).
- Invoice what Shipping & Receiving sent ([#41](https://github.com/bartytime4life/B.A.R.T.A/commit/e7360f647025792470dcacdb0001df20be2cbf09)), and credit what came back ([#45](https://github.com/bartytime4life/B.A.R.T.A/commit/1bb512717f682c4ab0de886568b39f7fd99a26d4)).
- Connect the apps on a Windows server with one command ([#49](https://github.com/bartytime4life/B.A.R.T.A/commit/15122398c001f28ae0b5a2af0d6c1a5b98e6a999)). On a PC, `Launch.cmd` opens the connected edition ([#57](https://github.com/bartytime4life/B.A.R.T.A/commit/053724f03f509689be92be9fee5937d4b4a06ff2)).
- Install from a downloaded ZIP, with Python and Node.js added when they're missing ([#52](https://github.com/bartytime4life/B.A.R.T.A/commit/eb52d2f8aa0a4e6e1152bca9736f19bbf0463043)).
- A daily backup of every app, automatic updates, and drafts of unfinished forms, on Windows.
