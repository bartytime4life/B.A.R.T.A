# User guide

![A sample work order moves from raised to assigned, worked and closed. It ends at $108.50, 45 minutes down and two bearings left.](images/work-order-life.png)

- [Start a shift](#start-a-shift) · [Raise a work order](#raise-a-work-order) · [Do and close the work](#do-and-close-the-work)
- [Machines and service dates](#machines-and-service-dates) · [Vibration readings](#vibration-readings) · [QR labels](#qr-labels)
- [Bring in a list](#bring-in-a-list) · [Spare parts](#spare-parts) · [Costs and history](#costs-and-history) · [Fix a mistake](#fix-a-mistake) · [Unsaved work](#unsaved-work)

## Start a shift

**Overview** shows four numbers: open orders, overdue orders, parts at or below their minimum, and all recorded costs. Under them is the work queue. **Urgent** comes first, then **High**, then the rest, each by due date. On the floor map, amber machines have open work.

## Raise a work order

Choose **+ Work order**, or open a machine and use **New work order**. Pick the machine, describe the task, and set a priority, a technician and a due date.

If the machine [needs a qualification](suite.md#check-training), the order warns with **Check training** when that technician doesn't hold it. You can still save and do the work.

Some orders arrive by themselves:

- **PM** when a service date is seven days away or less.
- **Trend** when [vibration readings](#vibration-readings) point at your limit.

![The work orders page with a form for new work and a list sorted by priority](images/work-orders.png)

To find one, search by order, task, machine, technician, priority, suite ID or note. Change **Status** to see finished work.

## Do and close the work

![The press inspection with repair notes, 45 minutes down and labor filled in, and one bearing issued](images/repair.png)

1. Under **Parts and labor**, choose a part and a quantity, then **Issue part**. Stock goes down at once, and the job keeps the price of that day.
2. Save minutes down and labor whenever you like. Both are **totals so far**, not additions. Type labor in dollars, such as `90.00`.
3. Use **Waiting** while you wait for parts. The order stays in the queue.
4. To finish, set **Complete** and write a repair note. A finished order can't be changed.

**Suite record ID** can hold a number from another app, such as a sales signal or purchase order. [What it does](suite.md#link-an-order-to-a-business-record).

## Machines and service dates

Register a machine under **Equipment**. Its service plan repeats counting from **the day the work was completed**, not from the day it was due. A 30-day inspection finished ten days late is next due 30 days after that.

**Move equipment** changes the area and the map position. X runs left to right and Y top to bottom. If labels overlap, use the list beside the map.

## Vibration readings

This is only for machines that have a vibration limit. Leave the limit empty for the others. You can add or change it later under **Vibration → Set a limit** on the machine's page.

![A machine's page with its service plan, three rising vibration readings, an estimated review date and a QR label](images/equipment.png)

Record one whole number in mm/s per day, in date order. When the last three keep rising, the app estimates the date they reach your limit. A review order opens when that date is within seven days, or at once when a reading is at the limit.

Completing the review clears it until there is a new reading. [How the estimate works](how-it-works.md#the-vibration-estimate).

## QR labels

Open a machine and choose **Print label**. Scanning it opens that machine in the phone's browser after sign-in. Set up [the private address](install.md#use-it-from-phones-and-other-computers) first. A label printed without it works only on the server computer.

## Bring in a list

If your machines and spare parts are in another program or a spreadsheet, use **Switch to B.A.R.T.A** on the B.A.R.T.A page instead of typing them. The [guide](../../../wiki/Switch-to-BARTA.md) checks the files, then Maintenance shows what it will add.

- Anyone who can sign in can import. A machine that is due within a week or overdue gets a work order at once.
- New machines are spread over the floor plan. Use **Move equipment** to put each one where it stands.
- A later import adds what is new and updates what you haven't changed here. It never moves stock.
- **Undo the last import**, on **Equipment** and **Parts**, removes what the import added and the work orders it opened. Anything used or corrected since stays, and Maintenance names it.

## Spare parts

![Two parts. The sealed bearing has two available and a minimum of four. The return filter has eight.](images/parts.png)

- **Add stock item** once for each part number. The name, minimum and cost can't be changed later, so check them first.
- **Record receipt** when a delivery arrives. The receipt reference can be used once for each part, which stops a delivery from being counted twice.
- **Prepare purchasing review** appears when stock is at or below the minimum. It writes a draft for the buyer. [Sending it](suite.md#send-a-task). It does not order anything.

## Costs and history

![History with cost and downtime for each machine and the two finished repairs](images/history.png)

**History** adds up cost and downtime for each machine, open work included. It also lists finished work and the last 60 changes, with who made them.

**Export all orders** saves a CSV with every order, its notes, minutes, labor, parts and total in dollars. Treat the file like the database: it holds the same information.

## Fix a mistake

| What happened | What to do |
| --- | --- |
| Wrong technician, priority, minutes or labor on an open order | Type the right value and save |
| Order raised by mistake | Complete it with a note that says so |
| Issued the wrong part or too many | The issue stays on the order. Put the stock back with a receipt whose reference explains it, and write it in the repair note |
| Received too many | Nothing takes stock out except issuing it to an order. Raise a small order for the correction |
| Finished order has a wrong note | It can't be reopened. Raise a new order that refers to it |

## Unsaved work

Forms you have started are kept as drafts. After a restart or a lost connection, sign in with **the same user name** and open **Drafts**. Check the values and save as normal. A draft never saves itself as a record. The sample plant keeps no drafts.

**Next:** [work with other teams](suite.md) or [look up a message](troubleshooting.md).
