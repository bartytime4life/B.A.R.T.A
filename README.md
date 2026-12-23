# Workflow

Assign work across Sales, Production Demand Desk, Purchasing, Shipping & Receiving, Accounting and Operations. Follow each order from the sales reference to the dock. Give each follow-up an owner, a date and a record of what happened.

**Node.js 24+** · **No runtime packages** · **Windows and Linux** · **Local or private HTTPS**

## Try it

[Download Workflow](https://github.com/bartytime4life/Workflow/archive/refs/heads/main.zip) and extract it. Double-click **Demo.cmd** on Windows, or run the following command and open [the sample queue](http://127.0.0.1:4371/).

```sh
node server.mjs --demo
```

1. Open **Order flow** and choose **PUMP-KIT**. The order calls for 24 units. Twelve shipped, four are packed and eight remain to pack.
2. Select **VI-7001** to find why the bill needs review. Accounting sees 42 seals billed against 36 received.
3. Choose an owner, select **Blocked**, add a note and save. Return to **Work queue** and choose **Blocked**. Open the task again to see who recorded the decision.

The sample uses fictional records, ignores real settings and resets when stopped. Workflow never posts a payment, changes stock, records a shipment or submits an order.

## Use an existing site

Install a trusted copy of [Operations](https://github.com/bartytime4life/Operations) next to Workflow. Run **Launch.cmd** or supply the existing shared folder containing site.json and outbox with the command below. Keep business data outside both repositories.

```sh
node server.mjs --root /srv/site-data --operations ../Operations
```

Open [Workflow](http://127.0.0.1:4370/) on the host and create the first admin. Use **My account** to add operators or viewers. Refresh after publishers update. Workflow uses Operations' reader and report engine. Sales references come from Desk, and an optional Sales CSV covers pending orders. Workflow stores assignments and history separately in the current user's .barta-workflow folder.

## Verification

Run `npm run check` for the standalone tests. With trusted sibling checkouts, use `npm run test:operations` to exercise Operations and `npm run test:suite` to run the full synthetic order through all seven apps.
