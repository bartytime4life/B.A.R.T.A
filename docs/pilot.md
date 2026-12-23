# Pilot and handover checklist

Use a fictional customer on an isolated test site. Give one person responsibility for the host, one for sales and one for checking records in the other apps. A small team can combine roles. Keep completed checklists private.

## Choose a starting point

| Goal | Start here | How to finish |
| --- | --- | --- |
| Evaluate without business data | [Run the demo](order-review.md) on port 4361 | Stop the demo with Ctrl+C. [Remove demo files](uninstall.md#remove-the-demo) if needed. |
| Keep an order book on Windows | [Extract Sales and launch](install.md#install-sales-alone-on-windows) | Verify the manager login and the first Central backup separately. |
| Use an existing Linux server | [Start with Node 24 or newer](install.md#install-sales-on-linux) | Confirm the service account owns the data and arrange a stopped backup. |
| Track work through the shop | [Install the suite](install.md#install-the-whole-suite-on-windows) | Configure publications and test the Desk handoff below. |

## 1. Hand over the host

- [ ] Record the host, operating system account, program folder, actual `SALES_HOME`, backup location and person responsible. Keep passwords and tokens out of this sheet.
- [ ] Start one normal instance. On the host, use [127.0.0.1:4360](http://127.0.0.1:4360/). Create the first manager before configuring private HTTPS. Add a second manager and test that login.
- [ ] Create a sample quote for **3 kits at $123.45 each**. Verify **$370.35** on screen and in print. Confirm the order. Restart Sales and sign in again. Find the same number and history.
- [ ] Sign in as a viewer. Confirm you can read and export but cannot change the order. For a team deployment, repeat from a second device over [private HTTPS](companions.md#private-access).
- [ ] [Restore a backup to a separate location](backup.md#check-that-a-backup-works). Verify the same order and customer. Keep the test copy disconnected from sending.

**Stop if a restart shows first-time setup.** Check the host account and data path before creating another manager. A different home can open an empty book.

## 2. Prove the links separately

Skip this section for standalone Sales. Use the test site from the beginning. A database remembers the first site ID it opens. Keep the production workspace separate.

| Test | Evidence to look for | If the evidence is missing |
| --- | --- | --- |
| Open a companion | A launch link reaches the expected app and login | Check the [app addresses](configuration.md). A working link says nothing about published records. |
| Read the shared site | With `SALES_DESK_ID` unset, refresh **Connections** and find a known Ledger customer and Purchasing item | Check [site ID, publications and folders](companions.md#enable-the-feeds). |
| Send an order | Match a finished product and date in Desk. Configure the test desk and token, restart both apps and send once. Find the Sales reference in Desk. | For a lost reply use the same order and desk. [Review retry rules](how-it-works.md#sending-an-order) before changing anything. |
| Follow production | Publish in Desk and refresh Sales. Match the demand ID. For a shortage, trace the material request to Purchasing. | Check the product, stock and planning horizon. A stocked product may need no new request. |
| Reconcile a dispatch | Ship two of three kits. Refresh after publication. Verify one remains in Sales and Operations and two appear for invoice review in Accounting. | Check the shipment ID and Desk acknowledgement. Never fulfill the same two units manually to force a match. |
| Check optional tasks | Paste the full Sales reference into Workflow **Order progress** | Check Workflow’s site and [optional CSV reminders](companions.md#optional-checks-before-desk-publishes). |

For an automated rehearsal with these quantities, run the [suite smoke test](development.md) against trusted checkouts. It creates its own temporary site. A passing rehearsal does not verify the settings of your live installation.

## 3. Decide whether to go live

Record the result of each applicable check, the date, who verified it and any unresolved order references. Keep the pilot isolated. Set the real data home and site **before** the first production launch. Recheck access, publications and backup coverage there. Only send genuine approved orders to a production desk.

**If you need to stop**, suspend new handoffs, preserve outstanding references and reconcile anything already accepted by Desk. [Restore a matched backup](backup.md#restore-for-real) for recovery or [retire Sales](uninstall.md) if the pilot ends. Removing a program does not reverse a shipment.

[Quick help](quick-help.md) · [Host settings](configuration.md) · [Access and privacy](security.md)
