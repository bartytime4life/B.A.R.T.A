# Goal and roadmap

What B.A.R.T.A is for, what already works, and what comes next. Checked against the code, the published build and the open issues on December 31, 2026.

## The goal

**What it's for.** B.A.R.T.A runs a working business from one front door, on computers the business controls. A fact is entered once, reaches everyone who needs it, and can be traced from any report back to where it began.

**Who it serves.** Small and mid-sized businesses that make, buy, ship or repair things, from the owner to the crew.

**Finished means** a business can move in from its old software, then run its orders, stock, production, shipping, books, payroll, repairs, safety and support through a full quarter without a second system beside it. It can lose its computer and be working again from a backup. Someone outside the project has checked its security, its payroll and its books.

It isn't finished. No business has done any of this yet, and nobody outside the project has checked it.

## What the labels mean

| Label | Meaning |
| --- | --- |
| **Working today** | In the published build, [Build 401](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-401-1-79d8d2926c). It may still lack proof from real use |
| **Being built** | The code is in this repository, but not in a published build |
| **Only an idea** | No code yet |

The order below is a plan, not a promise, and there are no dates. An issue number links to the steps and the test for "done".

## Now

What stands between today and one business trying it under supervision.

| What | Label | Who it helps | Why it matters | Depends on |
| --- | --- | --- | --- | --- |
| **Update a real Windows PC to Build 401** | Working today | Everyone | [What it added](#added-in-build-401) has been installed by automatic checks only, not by a person | The owner's PC |
| **Switch with a real export** from QuickBooks Desktop, a CSV file or another system | Working today | A business moving in | Only Excel files from QuickBooks Online's sample company have been tried | A business willing to share a test export |
| **One real order through every app** ([116](https://github.com/bartytime4life/B.A.R.T.A/issues/116)) | Working today | Sales, the dock, the bookkeeper | A made-up order works. A real one brings surprises | A business to try it |
| **A person recovers the whole suite and signs it off** ([115](https://github.com/bartytime4life/B.A.R.T.A/issues/115)) | Working today | The owner | A lost computer is the worst day. So far only automatic checks and a rehearsal on Linux have done it | A separate Windows account or PC |
| **Install and remove it by hand** on Windows 10 and 11 ([122](https://github.com/bartytime4life/B.A.R.T.A/issues/122)) | Working today | Whoever sets it up | A script has done it on a clean Windows Server. Nobody has followed the guide on a normal PC | Two spare Windows PCs |
| **An outside security review** ([123](https://github.com/bartytime4life/B.A.R.T.A/issues/123)) | Only an idea | Everyone whose records are inside | It is part of the goal, and none has been done | The owner chooses a reviewer and a budget |
| **Decide who enters orders and stock** ([146](https://github.com/bartytime4life/B.A.R.T.A/issues/146)) | Only an idea | Planner and buyer | Two places to enter stock can count it twice | The owner's decision |
| **Decide whether payments need a second person** ([145](https://github.com/bartytime4life/B.A.R.T.A/issues/145)) | Only an idea | Owner and bookkeeper | One person can enter and pay a bill in Accounting today | The owner's decision |

## Next

What a business needs to rely on it every day.

| What | Label | Who it helps | Why it matters | Depends on |
| --- | --- | --- | --- | --- |
| **Payroll beside the current one** for two paydays ([124](https://github.com/bartytime4life/B.A.R.T.A/issues/124)) | Working today | Owner and employees | Nobody has been paid from it | A business with a payroll |
| **A tax professional's review** ([125](https://github.com/bartytime4life/B.A.R.T.A/issues/125)) | Only an idea | Owner and employees | Wrong tax costs real money. It is part of the goal | The owner chooses who |
| **An accountant's review of the books** ([190](https://github.com/bartytime4life/B.A.R.T.A/issues/190)) | Only an idea | Owner and bookkeeper | It is part of the goal, and none has been done | One finished month of made-up books |
| **Load a payroll file into a real service** ([126](https://github.com/bartytime4life/B.A.R.T.A/issues/126)) | Working today | Whoever runs payroll | No file has been tried outside the suite | A test account at one service |
| **A real bank statement and a real email** ([117](https://github.com/bartytime4life/B.A.R.T.A/issues/117)) | Working today | Bookkeeper | Both were tested with stand-ins only | A bank file and a mail service |
| **A real UPS and FedEx label** ([118](https://github.com/bartytime4life/B.A.R.T.A/issues/118)) | Working today | The dock | The steps come from the makers' help pages | WorldShip and Ship Manager |
| **Product Support with real questions** ([119](https://github.com/bartytime4life/B.A.R.T.A/issues/119)) | Working today | Support | Sample cases can't show what is slow | A business to try it |
| **Real phones and a screen reader** ([120](https://github.com/bartytime4life/B.A.R.T.A/issues/120)) | Working today | The crew, and people who can't use a mouse or see the screen | Automatic scans don't replace a person | Phones and a tester |
| **Stock value and cost of goods in the books** ([191](https://github.com/bartytime4life/B.A.R.T.A/issues/191)) | Partly built: Ledger prepares the cost of shipments at standard cost, for a person to post. Receipts and builds still post nothing | Bookkeeper | Receipts and builds don't post their cost, and the shipment method needs an accountant's check | [146](https://github.com/bartytime4life/B.A.R.T.A/issues/146), and an accountant's advice |
| **Smoother first orders** ([192](https://github.com/bartytime4life/B.A.R.T.A/issues/192)). Add a customer by hand in Sales, pick a product from Demand Desk, carry the customer's order number to the invoice, and work out the due date from the terms | Only an idea | Sales and bookkeeper | A first run with a made-up business still needed the same thing typed twice | Nothing |
| **Smoother setup** ([193](https://github.com/bartytime4life/B.A.R.T.A/issues/193)). Fewer questions in Demand Desk, a cash account at Payroll's setup, a service plan you can edit, and a clear reason when an app won't start | Only an idea | Whoever sets it up | These were the slow parts of the same run | Nothing |
| **One name for Accounting** ([130](https://github.com/bartytime4life/B.A.R.T.A/issues/130)) | Only an idea | New users | It calls itself Ledger on its own pages | The owner chooses the name |
| **Plain help instead of server instructions** ([132](https://github.com/bartytime4life/B.A.R.T.A/issues/132)) | Only an idea | Everyone | Some screens tell a salesperson to change a setting on the computer | Nothing |
| **Shorter menus** ([133](https://github.com/bartytime4life/B.A.R.T.A/issues/133)) and **consistent dates and text** ([134](https://github.com/bartytime4life/B.A.R.T.A/issues/134)) | Only an idea | Everyone | Less to learn when moving between apps. A few new links, such as **Addresses and ports** and **Period report**, still look unfinished | Nothing |
| **Correct the apps' own guides** ([129](https://github.com/bartytime4life/B.A.R.T.A/issues/129)) | Being built | Whoever looks after it | A wrong guide costs more than none | A merge that makes a new build |
| **Measure the assistant's answers** ([138](https://github.com/bartytime4life/B.A.R.T.A/issues/138)) | Working today | Sales and support | Nobody knows how often it is right | A computer with a model |
| **Show what is really running** ([142](https://github.com/bartytime4life/B.A.R.T.A/issues/142)) | Only an idea | Whoever looks after it | The launcher can take another program for an app that has a public address | Nothing |
| **Mac, iPhone and iPad tests** ([109](https://github.com/bartytime4life/B.A.R.T.A/issues/109)), **pinned build tools** ([143](https://github.com/bartytime4life/B.A.R.T.A/issues/143)), **the old planner removed** ([144](https://github.com/bartytime4life/B.A.R.T.A/issues/144)) | Only an idea | Whoever changes the code | Fewer surprises between one build and the next | GitHub having a free Mac. The owner, for the planner |
| **A license** ([137](https://github.com/bartytime4life/B.A.R.T.A/issues/137)) | Only an idea | Customers and developers | Nobody knows what they may do with the code | The owner, perhaps with a lawyer |
| **Rules for keeping wage and injury records** ([194](https://github.com/bartytime4life/B.A.R.T.A/issues/194)) | Only an idea | Owner and employees | How long to keep them, and who may read them, isn't written down | The owner, perhaps with a lawyer |

## Later

Useful, but a first business can do without it.

| What | Label | Who it helps | Why it matters | Depends on |
| --- | --- | --- | --- | --- |
| **One sign-in for the suite** ([136](https://github.com/bartytime4life/B.A.R.T.A/issues/136)) | Only an idea | Larger teams | Each app has its own accounts | A plan first, and the security review |
| **Roles in Maintenance** | Only an idea | Larger crews | Everyone who signs in can change everything | Nothing |
| **One assistant in every app** ([139](https://github.com/bartytime4life/B.A.R.T.A/issues/139)), **a morning brief** ([140](https://github.com/bartytime4life/B.A.R.T.A/issues/140)) and **handbook answers** ([141](https://github.com/bartytime4life/B.A.R.T.A/issues/141)) | Only an idea | Everyone | Ask Qwen sees only pasted text | [138](https://github.com/bartytime4life/B.A.R.T.A/issues/138) |
| **Payroll for more cases.** State tax tables, year-end figures, garnishment limits, double time, and who ended a deduction | Only an idea | Whoever runs payroll | Today these are worked out by hand | [125](https://github.com/bartytime4life/B.A.R.T.A/issues/125) |
| **The 2028 federal tables** ([127](https://github.com/bartytime4life/B.A.R.T.A/issues/127)) | Only an idea | Whoever runs payroll | Payroll refuses paydays after 2027 | The IRS, usually around December 2027 |
| **Serial numbers recorded at shipping** | Only an idea | Support and the dock | Support types them in by hand | Shipping and Product Support together |
| **Email into support cases** | Only an idea | Support | Messages are copied over by hand | A mail service |
| **Workflow's planning tools against a real shift** ([121](https://github.com/bartytime4life/B.A.R.T.A/issues/121)) | Working today | Managers | They are simulations until someone compares them | Real or realistic shifts |
| **More job and stock costing.** Freight in the cost of goods, work in progress, job budgets | Only an idea | Bookkeeper and owner | Shows which jobs really earn money | Cost of goods in the books |
| **Direct connections to other software,** and help from AI with matching names | Only an idea | A business moving in | Saves exporting files | Proof from the file import first |
| **One sample company in every app** ([131](https://github.com/bartytime4life/B.A.R.T.A/issues/131)) and **Product Support in the demo kit** ([135](https://github.com/bartytime4life/B.A.R.T.A/issues/135)) | Only an idea | People trying it out | A demo can't follow one order today | The owner approves a brief |
| **A signed installer and an uninstall button** | Only an idea | Whoever sets it up | Windows warns before the setup runs, and removing it takes many steps | A signing certificate, which costs money |
| **An installer for Mac and Linux** | Only an idea | Businesses without Windows | Most apps run from source there, without setup, updates or scheduled backups | A test computer of each kind |
| **Accounting's Linux server joined to the other apps** | Only an idea | Businesses with a server | It can't use the shared folder today | Nothing |
| **Checked email addresses at Accounting's sign-up** | Only an idea | Owners | A mistyped address blocks a password reset | A mail service |
| **More currencies** | Only an idea | Businesses that trade abroad | The suite counts in US dollars | A change to the shared contract |
| **Phone notices** | Only an idea | The crew | People see a new task only when they open the page | A private address for each phone |

## On hold

| What | Label | Why it waits |
| --- | --- | --- |
| **Encrypted backups** and other changes to how backups are made or copied | Only an idea | The owner paused backup changes on December 25, 2026. A lost key would also mean lost records |

## Not planned

| What | Why not |
| --- | --- |
| **Moving money or filing tax returns** | The apps record and calculate. A person, a bank or a service pays and files |
| **An assistant that approves, posts or sends** | It suggests, and a person decides |
| **Cloud AI models, tracking or advertising** | Questions and records stay on the business's computers |
| **One big app with one database** | Each app works alone and owns its records. The front door joins them |
| **Importing past transactions, pay or injury records** | The Switch guide brings lists and opening balances. The old system keeps its history |
| **Predicting breakdowns** | There is no history of failures to learn from. Service dates work without a guess |

## Already built

These were on older lists of ideas, and are done.

**Working since Build 212:** one front door for thirteen apps, one repository, releases the owner approves, a recovery code in most apps, sign-in for the injury log, Ask AI in Sales and Product Support, IT Helpdesk and Marketing & Advertising with their records in the backup, and Workflow's planning tools.

### Added in Build 401

Published on January 2, 2027.

| What | Pull requests |
| --- | --- |
| **Switch to B.A.R.T.A,** the guide that brings in lists and opening balances | [149](https://github.com/bartytime4life/B.A.R.T.A/pull/149), [152](https://github.com/bartytime4life/B.A.R.T.A/pull/152), [175](https://github.com/bartytime4life/B.A.R.T.A/pull/175), [182](https://github.com/bartytime4life/B.A.R.T.A/pull/182), [183](https://github.com/bartytime4life/B.A.R.T.A/pull/183), [184](https://github.com/bartytime4life/B.A.R.T.A/pull/184), [186](https://github.com/bartytime4life/B.A.R.T.A/pull/186) |
| **Choose your own local ports** when another program uses one | [150](https://github.com/bartytime4life/B.A.R.T.A/pull/150) |
| **Follow a figure in Accounting** back to its entries, compare periods, and get ready-made answers without a model | [155](https://github.com/bartytime4life/B.A.R.T.A/pull/155), [158](https://github.com/bartytime4life/B.A.R.T.A/pull/158), [170](https://github.com/bartytime4life/B.A.R.T.A/pull/170), [181](https://github.com/bartytime4life/B.A.R.T.A/pull/181) |
| **Job costs from an approved payroll** | [160](https://github.com/bartytime4life/B.A.R.T.A/pull/160) |
| **Records backup on Linux** | [111](https://github.com/bartytime4life/B.A.R.T.A/pull/111) |
| **Fixes** for Payroll after a clock change, going back a Workflow version, costs typed in dollars in Maintenance, parts to take out after a build, and two dead ends on a first order | [110](https://github.com/bartytime4life/B.A.R.T.A/pull/110), [173](https://github.com/bartytime4life/B.A.R.T.A/pull/173), [174](https://github.com/bartytime4life/B.A.R.T.A/pull/174), [180](https://github.com/bartytime4life/B.A.R.T.A/pull/180) |
| **Make payday** in Accounting: whether the bank covers the next payroll, using a payroll posted from Payroll's file | [196](https://github.com/bartytime4life/B.A.R.T.A/pull/196), [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |
| **Stock kept in one place:** a build takes its parts out of Purchasing's stock in one step | [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215), [216](https://github.com/bartytime4life/B.A.R.T.A/pull/216) |
| **A product bought to sell again** can be planned, bought and shipped | [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |
| **Cost of goods sold:** Accounting prepares one entry from shipments, which a person posts. An accountant has not checked it | [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215), [217](https://github.com/bartytime4life/B.A.R.T.A/pull/217) |
| **Payroll amounts from earlier in the year,** one CSV file for everyone | [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |
| **Products and parts from a CSV file** in the Demand Desk, and **New customer** in Sales | [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |
| **The backup says when a linked file is missing,** and a plan shows where recovered folders go | [202](https://github.com/bartytime4life/B.A.R.T.A/pull/202), [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |
| **The B.A.R.T.A page shows an app's own message** when it fails to start | [218](https://github.com/bartytime4life/B.A.R.T.A/pull/218) |
| **Fixes** to imports in the Switch guide, and to accounts in Maintenance and Accounting's online edition | [197](https://github.com/bartytime4life/B.A.R.T.A/pull/197), [198](https://github.com/bartytime4life/B.A.R.T.A/pull/198), [199](https://github.com/bartytime4life/B.A.R.T.A/pull/199), [200](https://github.com/bartytime4life/B.A.R.T.A/pull/200), [201](https://github.com/bartytime4life/B.A.R.T.A/pull/201), [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215) |

**Next:** [what is proven, and what isn't](status.md).
