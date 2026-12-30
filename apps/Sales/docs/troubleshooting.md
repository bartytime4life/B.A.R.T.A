# Troubleshooting

Find the message you see. If you are not sure where to start, run the setup check. It changes nothing.

```powershell
.\Check-Setup.cmd
```

```sh
node scripts/check-site.mjs
```

**On this page:** [Starting](#sales-does-not-start) · [Signing in](#i-cannot-open-the-page-or-sign-in) · [Sending orders](#an-order-will-not-send) · [Check records](#an-order-says-check-records) · [Missing data](#customers-stock-or-shipments-are-missing) · [Backups and updates](#backups-and-updates) · [Drafts](#unsaved-work)

## Sales does not start

| Message | What to do |
| --- | --- |
| `database is locked` | Sales is already running for this account. Open [http://127.0.0.1:4360/](http://127.0.0.1:4360/). It may have [no window after an update](uninstall.md#stop-sales) |
| `More than one Sales folder: …` | Two folders in your user folder have orders. Set [SALES_HOME](configuration.md#storage) to the one with your latest orders, or stop Sales and rename the other by adding `-old` to the end |
| `EADDRINUSE` | Another program uses the port. Close the other copy of Sales or the demo, or set `SALES_PORT` |
| `Start locally without SALES_ORIGIN and create the first manager first.` | Remove `SALES_ORIGIN`, start Sales, create the manager, then set it again |
| `Restore the original SALES_DATA_ROOT for this Sales database.` | This database belongs to a different site. Point `SALES_DATA_ROOT` back to that site folder. Do not edit the site ID to get past this |
| `Cannot open Sales site.` | Check that the folder exists, holds a valid `site.json`, and is not inside OneDrive, Dropbox or Google Drive |
| `Check SALES_DESK_ID and DESK_POS_TOKEN.` | Set both, or remove the desk ID to turn sending off |
| `Direct HTTPS requires a private IPv4 address…` | Set all four [HTTPS settings](configuration.md#address-and-https), or none when you use Caddy |
| `ExperimentalWarning: SQLite` | Harmless. Node.js prints it on some versions |
| Something about `node:sqlite` or syntax | Node.js is too old. Use version 24 or newer. On Windows, start with **Launch.cmd**, which finds the right one |

## I cannot open the page or sign in

| What you see | What to do |
| --- | --- |
| `Open the configured Sales address.` | Use the exact address. On the host that is `http://127.0.0.1:4360/`, not `localhost`. With HTTPS, use the full name in `SALES_ORIGIN` |
| The page does not load | Check that Sales is running on the host. From another device, you need [private HTTPS](companions.md#private-access) first |
| A certificate warning | Stop. Ask your administrator to install the internal certificate on your device |
| A plain 403 page | Your device is outside the allowed network. Connect to the company network or VPN |
| `Check the username and password.` | Ask a manager to check that your account is active |
| `Wait a minute before signing in again.` | Too many attempts. Wait 60 seconds |
| Signed out unexpectedly | Sessions end after eight hours or when Sales restarts. Sign in again |
| Nobody can sign in as a manager | Use a manager’s [recovery code](user-guide.md#recovery-code) if one was made. Otherwise restore a backup whose password you know, or [get help](#still-stuck) |

## An order will not send

| Message | What to do |
| --- | --- |
| **Send to Desk** is missing | Confirm the order first. If it is confirmed, sending is [not configured](companions.md#enable-the-feeds), or your account is read-only |
| `Use the exact finished product name in Demand Desk.` | Choose **Revise** if it is offered and correct the name. Otherwise fix the product in Demand Desk and retry |
| `Check Week 1 Monday and the delivery date against the planning horizon.` | Set Week 1 Monday in Demand Desk, or use a date inside its plan |
| `Check the POS token on Sales and Demand Desk.` | The tokens differ. Set the same value for both and restart both |
| `Check the configured desk ID and port.` | Copy the desk ID shown beside its name in Demand Desk |
| `No confirmation from Demand Desk.` | Start Demand Desk on the host, then choose **Retry remaining** |
| `Demand Desk is paused.` | Retry when it resumes |
| `This line ID has different details in Demand Desk.` | Compare the original sale in Demand Desk with this order before doing anything else |
| `Verify the active customer and name in Ledger.` | The customer was renamed or made inactive. Fix it in Accounting, publish, refresh and try again |
| `Restore the original site, desk ID and port before retrying.` | Settings changed after the first attempt. Put them back, then retry |

Never re-enter an order to clear one of these messages. That is how a customer gets two of everything.

## An order says Check records

A new order can take a minute to appear in Demand Desk's shared files. Sales waits three minutes before it asks for a check.

Open the order. The yellow box lists each reason. Then:

1. Choose **Refresh**. Many of these clear once every app has published.
2. Follow the record number in the message to the app that owns it.

| The reason mentions | Look in |
| --- | --- |
| Quantity, price, date, customer or address changed | Demand Desk. Someone corrected the sale there. Sales keeps the original for comparison |
| Waiting for a decision | Demand Desk. A return has arrived and needs acknowledging |
| No matching dispatch, or a cancelled dispatch | Shipping |
| Fulfillment and Shipping quantities disagree | Both. Check whether a shipment was also fulfilled by hand |
| Refresh after Desk publishes every accepted line | Demand Desk. Publish, then refresh Sales |

The remaining quantity stays hidden until the records agree. Do not promise a delivery from an order in this state.

## Customers, stock or shipments are missing

Open **Connections** and look at the app's card.

| Card says | What to do |
| --- | --- |
| **Not connected** | Set `SALES_DATA_ROOT` and restart Sales |
| **No files** | That app has not published. Check that it uses the same shared folder and that [publishing is on](companions.md#enable-the-feeds) |
| **Check files** | A file failed its check. Wait for publishing to finish and refresh. If it stays, repair it in the app that owns it. Do not edit the files by hand |
| **Files verified** but the list is empty | Nothing active is shared. In Accounting, turn on **Share customers and read shipments**. In Purchasing, check for active items |

Available stock of `Unknown` means there is no balance for that part. It does not mean zero.

## Backups and updates

| Message | What to do |
| --- | --- |
| `Central Storage Backup is disabled.` | Enable the task in Task Scheduler if you want backups to run |
| `Multiple backup folders found.` | Keep one backup folder beside the apps and move the others away |
| `Another backup setup is still busy.` | Wait for the other setup to finish, then run **Install.cmd** |
| `The bundled backup app did not pass its checksum.` | The download is damaged. Download Sales again |
| `Previously protected projects missing` | An app's folder was moved or deleted. Put it back. If you meant to remove Sales, [follow these steps](uninstall.md#retire-sales-and-keep-the-suite) |
| Update status says **deferred** | Read the reason beside the app in `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt` |
| Scripts are blocked by Windows policy | Your organization controls this. Ask its administrator |

More in the [Central Storage Backup guide](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup).

## Unsaved work

- **"This order changed. Refresh and check it before trying again."** Someone saved it first. Copy what you typed, refresh, and make your change to the new version.
- **A draft came back by itself.** Suite installs restore an unfinished quote when you return. Check it and save it, or close it to discard it.
- **"Draft storage unavailable or full."** Keep the tab open and save the quote now.
- **Sales on its own does not keep drafts** unless draft recovery has been connected in Central Storage Backup.

## Still stuck

Open an [issue](https://github.com/bartytime4life/B.A.R.T.A/issues) with:

- what you did and the exact message
- Windows or Linux, and whether you use Sales alone or in the suite
- the output of the setup check. It leaves out site names, addresses, order values and tokens

Issues are public. **Leave out customer names, screenshots of real orders, tokens and the database.**
