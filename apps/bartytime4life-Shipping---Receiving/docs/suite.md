# The suite

Shipping & Receiving belongs to a suite of thirteen apps for a small business that makes or sells things. Each one does one job. Eight of them share a folder and pass each other what they know. The other five keep their own records. You can start with two and add the rest when you need them.

![Map of the suite. Purchasing Manager sends orders to expect and gets back what arrived. Production Demand Desk sends sales to ship and gets back what left or returned. Accounting sends ship-to addresses and gets back what to invoice. Sales, Operations and Workflow read what happened. Maintenance, Compliance & Safety, Continuing Education & Training, and Payroll come with the suite and keep their own records.](images/suite-map.png)

- [One order, start to finish](#one-order-start-to-finish)
- [Connect them](#connect-them)
- [Four more in the suite](#four-more-in-the-suite)
- [The backup behind them all](#the-backup-behind-them-all)
- [Who keeps what](#who-keeps-what)
- [Phones and other computers](#phones-and-other-computers)
- [When one is missing](#when-one-is-missing)

## One order, start to finish

![One order in nine steps. Sales takes SO-1001 for 4 bikes. The desk plans it and asks for 6 wheels. Purchasing orders them on PO-1002. The dock counts them in as AV-0001. Purchasing posts receipt GR-1003. The desk builds 4 bikes. The dock ships them as SH-0001. The desk counts 4 of 4. Accounting invoices $4,600.00 on INV-1001.](images/order-journey.png)

Riverbend Bikes orders four bikes. The person at the dock only does two things: counts in the wheels that were missing, and sends out the finished bikes. Everything else on their screen came from somebody else's work, and everything they enter is already waiting where it's needed next.

We ran this order through all seven apps with made-up data on December 23, 2026. The pictures further down this page are from that run.

## Connect them

First give every app the same shared folder. **Start → Business Suite → Connect the apps** [does that for you](install.md#2-connect-the-apps), or you can [do it by hand](install.md#set-up-the-shared-folder-by-hand). Then go through the ones you use, in this order.

| Order | App | What to switch on | Opens at |
| --- | --- | --- | --- |
| 1 | **Shipping & Receiving** | Nothing. It shares what you record | <http://127.0.0.1:4340> |
| 2 | [Purchasing Manager](#purchasing-manager) | Nothing. It shares its orders once the folder is set | <http://127.0.0.1:4320> |
| 3 | [Production Demand Desk](#production-demand-desk) | **Settings → Export files → Turn on** | <http://127.0.0.1:4387> |
| 4 | [Accounting](#accounting) | **Settings → Shipping & Receiving → Share customers and read shipments** | <http://127.0.0.1:8766> |
| 5 | [Sales](#sales) | The desk's ID, in **Connect the apps** | <http://127.0.0.1:4360> |
| 6 | [Operations](#operations) | Nothing. It only reads | <http://127.0.0.1:4350> |
| 7 | [Workflow](#workflow) | Who does which duties | <http://127.0.0.1:4370> |

What you save here reaches Purchasing Manager and the desk within about a minute. The other apps read the folder when you open or refresh their page.

### Purchasing Manager

*Orders from vendors, stock, and receipts.*

![Receiving in Purchasing Manager. Under Arrivals to post, AV-0001 for order PO-1002 from Flint Hills Wheel Works with 6 trail wheels is waiting, with Post receipt as the next step.](images/suite-purchasing.png)

**You get** every order that has been issued, with what is still to come. **It gets** what you counted in, and what you sent back.

1. Issue an order there. It appears here under **Expected**.
2. Record the arrival here. It appears there under **Receiving → Arrivals to post**.
3. Someone opens it, checks the count and posts the receipt. That's when stock goes up. Damaged units are left out unless they add them.

If the delivery already has a receipt, choose **Link receipt** there instead of posting a second one. Goods you return to a vendor appear under **Receiving → Vendor returns**, where **Take out of stock** finishes the job.

[Purchasing Manager's own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/README.md) · [Receiving there](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/help/receiving-and-quality.md)

### Production Demand Desk

*What to build, when, and what has been sold.*

![Overview in the Production Demand Desk: two products, booked sales of $15,990.00, open orders for each bike, and a production schedule with nothing late.](images/suite-desk.png)

**You get** each confirmed sale with its customer, address and units left. **It gets** what left and what came back, and changes its finished stock once for each.

1. Set the Monday of week 1 under **Settings → Planning calendar**. If more than one person uses the desk, choose **Turn on sign-in** at the top too.
2. Open **Settings → Export files** and choose **Turn on**. **One desk can share for a business, and that choice is permanent**, so pick the real one.
3. If you use Purchasing Manager, give each part you buy the same item ID as there, under **Settings → Item policies**. Then open **Purchasing** and choose **Use Purchasing Manager**, so that both work from the same stock.

Was the desk open while you connected the apps? Then right-click its icon near the clock and choose **Restart desk**, so that it sees the folder.

Now and then a shipment waits under **Sales & POS** because the desk can't tell where the goods came from. Choose **Count shipment** and the location, or **Already recorded here** if someone had taken those units out by hand.

[The desk's own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/README.md) · [Its connections](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/connect-apps.md)

### Accounting

*Invoices, bills and the books. On screen it calls itself Ledger.*

![An invoice in Accounting, filled in from shipment SH-0001: Riverbend Bikes, 4 Trail 29 bikes at $1,150.00, total $4,600.00. A person has typed the invoice number INV-1001.](images/suite-accounting.png)

**You get** the customer list with addresses. **It gets** every shipment to invoice and every return to credit.

1. Use the online edition, which is the one that opens at port 8766. Once the apps are connected, the Start menu opens that one. Books you kept in the single-user edition stay where they are. To open those, run `Launch.cmd single` in the Accounting folder.
2. An owner opens **Settings → Shipping & Receiving** and chooses **Share customers and read shipments**. It's off until then, because it puts every customer's name and address in the shared folder.
3. After a shipment leaves, open **Invoices → Shipments** and choose **Create invoice**. The customer, units and prices are filled in. A person adds the invoice number, checks it and posts it.
4. To enter vendor bills from the same orders you receive, open **Settings → Purchasing Manager** and choose **Read orders**.

When goods come back, the same list says what to credit, at the price that was invoiced. A shipment without an invoice after five days is pointed out there too.

If your Accounting holds several companies, whoever runs it [chooses the one that ships](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/suite.md#3-turn-on-what-they-share).

[Accounting's own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/README.md) · [Invoices from shipments there](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/suite.md#invoices-from-shipments)

### Sales

*Quotes and orders.*

![Sales orders: SO-1001 for Riverbend Bikes is fulfilled, SO-1002 for Cedar Creek Cycles and SO-1003 for Wheatland Rentals are with the desk. The booked value is $15,990.00.](images/suite-sales.png)

**You get** its orders by way of the desk, under the number the customer knows, such as SO-1001. **It gets** the shipment, the carrier and the tracking number on each order, so the person on the phone can answer without walking to the dock.

It has to know which desk to send orders to. Once you've made your desk, choose **Connect the apps** again and enter the desk's ID, which is shown after the desk's name. Then close Sales and open it again. Without the suite, [set the ID and the private token by hand](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#enable-the-feeds).

[Sales' own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/README.md) · [A tour of Sales](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/tour.md)

### Operations

*A second pair of eyes.*

![Outbound sales in Operations: 4 of 4 Trail 29 bikes shipped for DS-0001, 3 of 6 Commuter 8 bikes packed for DS-0002, and 5 bikes still to ship for DS-0003.](images/suite-operations.png)

It compares the records of all the apps and points out where they disagree. It changes nothing, and it has no sign-in, so open it on the PC itself. The three [checks](checks.md) on the dock's own page use the same rules.

[Its own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/README.md) · [Review a shift with it](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/user-guide.md)

### Workflow

*Who does what next.*

![The task list in Workflow: match a dock arrival, verify customer billing, pack and ship a sale, send a packed shipment. Each has a due date, a duty and the record it's about.](images/suite-workflow.png)

It turns open work into tasks. For the dock, those are **Match a dock arrival**, **Pack and ship sale**, **Send packed shipment** and **Review customer return**. When something arrives damaged, the buyer gets **Decide what to do with damaged goods**.

A task closes when the records show that the work is done, so nobody has to tick it off. The exceptions are about things no app shares, such as an invoice or what you agreed with a vendor. A person confirms those.

Under **Team**, choose who has which duty.

[Its own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/README.md) · [A tour of Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/tour.md)

## Four more in the suite

The suite installer also includes these four apps. If you like, each can send tasks to Workflow, and Maintenance can warn you when the person on a job isn't qualified in Training. Their own guides show how to set that up.

| App | What it's for | Opens at |
| --- | --- | --- |
| [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/README.md) | Equipment, work orders, spare parts and downtime | <http://127.0.0.1:4388> |
| [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/README.md) | Incidents, hazards, inspections, and duties that come around again | <http://127.0.0.1:4410> |
| [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/README.md) | Who has passed what, and when it has to be renewed | <http://127.0.0.1:4400> |
| [Payroll](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Payroll#readme) | Hours, pay and payroll taxes, approved by a second person | <http://127.0.0.1:4420> |

At a dock, a door that won't close is a job for Maintenance. A blocked fire exit goes into Compliance & Safety. And Training knows whose lift truck evaluation is due.

Payroll doesn't move money or file tax forms, and its own guide asks you to run it beside your current payroll first. If it isn't in your Start menu, [add it](updates.md#add-an-app-thats-new-in-the-suite).

## Employee Portal and Product Support

The installer also includes [Employee Portal](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Employee-portal/README.md) for staff news and policies, and [Product Support](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/product-line-customer-support-/README.md) for customer cases. Product Support can read shipment information. Record returns in Shipping & Receiving.

## The backup behind them all

*Central Storage Backup, the safety net.* Check Central's inventory and the last verified backup before relying on it. See [Backup and restore](backup-and-restore.md).

[Its own guides](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/README.md) · [A tour of the backup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/tour.md)

## Who keeps what

![Table of nine kinds of record and seven apps. Shipping & Receiving keeps arrivals and shipments. Purchasing Manager keeps items, vendors, purchase orders and receipts. The desk keeps sales to ship and parts needed. Accounting keeps customers, vendor bills and payments. The other apps read them.](images/who-keeps-what.png)

Each record has one home. To correct something, go to the app that keeps it.

| To change | Go to |
| --- | --- |
| An arrival, a shipment, a carrier or a tracking number | Shipping & Receiving |
| An order to a vendor, an item, a unit or a receipt | Purchasing Manager |
| How many were sold, when it's due, or where it goes | Production Demand Desk |
| A customer's name or usual address | Accounting |
| A price on an invoice | Accounting |

[How the files between them work](how-it-works.md#how-the-apps-talk)

## Phones and other computers

The app listens only to the PC it runs on. To open it from a phone at the dock door or a laptop in the office, that PC needs a private secure address on your own network. It's a job for whoever looks after your network, and takes some care:

1. Create the first account on the PC itself, at <http://127.0.0.1:4340>. After this change it can't be done.
2. Follow [Private access](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#private-access) in the Sales guide. It sets up a small free program, Caddy, that gives each app a name such as `https://dock.example.internal`.
3. Start the app with that name. Save this as `Start dock.cmd` on the desktop, with your own name in it, and use it instead of the Start menu:

   ```bat
   @echo off
   set "PUBLIC_ORIGIN=https://dock.example.internal"
   call "%LOCALAPPDATA%\Programs\Business Suite\Shipping & Receiving\Launch.cmd"
   ```

4. Install Caddy's certificate on each phone, as that guide describes. Then open the address, and add it to the home screen.

> [!WARNING]
> Keep it inside your own network or VPN. Never open a port on your internet router for it.

Don't set `PUBLIC_ORIGIN` for your whole Windows account. Purchasing Manager uses a setting with the same name, and needs a different address. The Production Demand Desk and Operations are meant to be opened on the PC itself.

## When one is missing

The apps don't lean on each other. If one is closed, late or not installed, the others keep working with what they last knew.

| Without | The dock still | What waits |
| --- | --- | --- |
| Purchasing Manager | Ships sales and takes returns | No orders to receive. Arrivals already recorded stay **Waiting to be posted** |
| Production Demand Desk | Receives, and returns goods to vendors | No sales to ship. If its files are incomplete, packing and pickup for sales pause |
| Accounting | Does everything | No customer list to choose from, and no invoices |
| Sales, Operations or Workflow | Does everything | Nothing. They only read |
| Maintenance, Compliance & Safety, Training or Payroll | Does everything | Nothing. They don't use the shared folder |

If a file in the shared folder is damaged, the app that reads it keeps the last good records on screen and names the file. [What to do then](troubleshooting.md#messages-at-the-top-of-the-page)
