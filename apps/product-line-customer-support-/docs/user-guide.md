# User guide

## Set up

1. **Settings → Your business → Edit.** Enter your name, working hours, closed days and how fast you want to send a first reply. The starting values are only a suggestion: 2 working hours for urgent cases, 4 for high, 9 for normal and 18 for low.
2. **Products.** Add a product line, then its products. If you have a list, use **Import**.
3. **Settings → Team.** Add an account for each person. Ask them to change their first password.
4. **Settings → Your account → Make a recovery code.** For owners. If you forget your password, choose **Forgot your password?** on the sign-in page and enter the code. It works once, so make a new one afterwards. Write the code down with your username and lock it away, not on this computer. Anyone who has both can sign in as you. Without a code or a second owner, nobody can let you back in.

| Role | Can do |
| --- | --- |
| Owner | Everything, including settings, accounts, history and erasing a customer |
| Manager | Products, known issues, approving answers, safety reviews, imports, downloads and all cases |
| Agent | Cases, customers, serial numbers and draft answers |
| Viewer | Reads only |

## Answer a case

1. Choose **New case**. Pick the customer, or type a new name. If you enter a registered serial number, the product and warranty fill in by themselves.
2. Look at **What could help**. It shows known issues and approved answers that share words with the case. Choose **This is it** to link a known issue, or **Put in reply** to use the text.
3. Write the reply. **Open in email** starts a message in your own email program, and **Copy text** works for anything else. **Nothing is sent by this app.**
4. Choose who the case waits for and when to follow up, then **Save**.
5. When the customer writes back, add it under **Customer said**. The case comes back to you with a new reply time.
6. Choose **Solve** and say how it ended and what it cost.

Private notes are for your team. Downloads of the case list don't include conversations or notes.

It works on a phone too:

<img src="images/phone.png" width="260" alt="The same case on a phone">

## The order behind a case

When the [other apps are connected](connect.md), enter an order, shipment, return or tracking number on the case. **Order and delivery** then shows what was sold, when it left and whether anything came back. Without a number, you can pick from the customer's recent orders.

- **Register a …** under a shipment registers the serial number with the right product, date and order.
- When returned goods reach the dock, the case shows up on **Today** until someone writes on it.
- **Put in Workflow** adds a task with the case number and its next date, for people who work from that list.
- **New in your other apps** on Products and Customers lists what isn't here yet. Tick what you want. Nothing is added by itself.

## Safety reports

Tick **Someone was hurt, or could have been** on the case. It becomes urgent, shows at the top of **Today**, and can't be solved until a manager records a review.

In the US, companies that make, import, distribute or sell consumer products may have to report a possible hazard to the Consumer Product Safety Commission within 24 hours of learning about it. Read [the CPSC's explanation](https://www.cpsc.gov/Business--Manufacturing/Recall-Guidance/Duty-to-Report-to-CPSC-Rights-and-Responsibilities-of-Businesses) and ask a lawyer when you aren't sure. This app reports nothing for you.

## Known issues

![A product page with its known issues, cases and serial numbers](images/product.png)

Add one on the product's page when the same problem comes in twice. Link each case to it.

When you have a fix, describe it and choose **Fixed**. Everyone with a linked case, also a solved one, moves to **Tell these customers it's fixed** on Today. They leave the list when you reply or choose **I told them**. If the problem comes back, change the state again. After the next fix everyone returns to the list.

## Serial numbers and warranties

Register a serial number with its sale date. The last covered day is worked out from the product's warranty and saved. A later change to the product's warranty doesn't change it. You can enter another date yourself.

**Download owner list** on a product gives you every registered serial number with the customer's contact details. That is the list you need in a recall.

## Import files

Files are CSV, with column names in the first row. Imports only add. If one line is wrong, nothing is imported and the message names the line.

| What | Needed | Optional |
| --- | --- | --- |
| Products | `line`, `sku`, `name` | `stage`, `launched`, `lastsale`, `ends`, `warranty`, `guide`, `notes` |
| Customers | `name` | `contact`, `email`, `phone`, `notes` |
| Serial numbers | `sku`, `serial` | `customer`, `sold`, `covered`, `reference` |

Dates look like `2026-12-31`, warranties are in months, and a customer has to exist before a serial number can name them. Stages are Planned, On sale, Last orders, Support only and Ended.

## What the reports count

- **First reply on time:** cases opened in the period that were answered, or whose time ran out. Cases closed as a duplicate or because the customer stopped answering don't count unless they got a reply.
- **Usual time to solve:** the middle value in calendar days, for cases solved in the period.
- **Cases per 100 registered:** shown from 20 registered serial numbers. It is only as good as your registrations.
