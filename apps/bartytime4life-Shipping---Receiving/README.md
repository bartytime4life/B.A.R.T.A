> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/bartytime4life-Shipping---Receiving` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <img src="docs/images/hero.png" width="100%" alt="Every box in. Every box out. Shipping & Receiving open on a computer, with orders on their way in, and on a phone, with a sale to ship.">
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/shipping-ci.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/shipping-ci.yml/badge.svg?branch=main" alt="Automated checks on main"></a>
  <a href="docs/dock-count.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive sample"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
</p>

<p align="center">
  <a href="docs/tour.md"><b>Tour</b></a> &nbsp;·&nbsp;
  <a href="#try-it-in-two-minutes"><b>Try it</b></a> &nbsp;·&nbsp;
  <a href="docs/install.md"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="docs/README.md"><b>Guides</b></a> &nbsp;·&nbsp;
  <a href="docs/suite.md"><b>The suite</b></a> &nbsp;·&nbsp;
  <a href="docs/how-it-works.md"><b>How it works</b></a> &nbsp;·&nbsp;
  <a href="docs/faq.md"><b>Questions</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving/docs"><b>Guides</b></a> &nbsp;·&nbsp;
  <a href="https://bartaaisolutions.com/#contact"><b>Contact</b></a>
</p>

# Shipping & Receiving

**A dock app for small makers and distributors.** It shows what your vendors still owe you, records what reaches the door, and gets every order out with a tracking number. Purchasing, sales and accounting see it without anyone typing it twice.

It runs on a Windows PC you own and keeps its records there. There is no cloud account to open, and it keeps working when the internet doesn't.

<p><b><a href="docs/dock-count.html">Count a delivery</a></b> · <a href="docs/brief.pdf">Printable brief (PDF)</a><br>
Inspect 60 tires and see how a damage report changes the usable count. Choose <b>Download raw file</b> on GitHub, then open the saved HTML in your browser. The sample works offline.</p>

## See it work

<p align="center">
  <img src="docs/images/receive.gif" width="410" alt="Animation on a phone. Goods in: open the order, enter that 12 wheels arrived, save, and a few seconds later the arrival is posted as GR-6005.">
  <img src="docs/images/ship.gif" width="410" alt="Animation on a phone. Goods out: open the sale, pack 4 of the 7 bikes, add the UPS tracking number at pickup, and the bikes are taken out of stock.">
</p>

**A box arrives.** Find the order, enter what you counted and what was damaged, and save. Lots and serial numbers are asked for only when an item needs them.

**A box leaves.** The customer, address and units left are already filled in. Send one order in as many boxes as you like, and hold packed boxes until the carrier comes.

[See every screen in a picture tour](docs/tour.md), or [pass on the one-page brief](docs/brief.pdf) (PDF).

## Try it in two minutes

The sample dock is a made-up bike maker with two weeks of deliveries, shipments and returns. Nothing you do there is kept, and it never touches real records.

1. [Download the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip). Right-click it, choose **Properties**, tick **Unblock** if it's there, then extract it.
2. Double-click **Demo.cmd**. It fetches Node.js for your account if the PC has none.
3. Your browser opens the dock. You're signed in as Alex, who can do everything.

Purchasing Manager and the Production Demand Desk are played by the sample, so what you record gets its receipt or leaves stock a few seconds later. Close the black window to end it. On a Mac or Linux, run `npm run demo` with [Node.js 24 or later](https://nodejs.org).

## Every unit is in one place

![Two bars. Coming in: 60 brake sets ordered, 24 received, 24 waiting to be posted, 12 still expected. Going out: 30 Trail 29 bikes sold, 12 fulfilled, 6 packed, 12 still to ship.](docs/images/quantities.png)

Those two bars answer most of the questions people walk to the dock with. Is it here yet? Did it all come? Can it go out today? Packed boxes are held for their order, and the app won't let anyone pack more than was sold.

## One dock, seven apps, no retyping

![Map of the suite. Purchasing Manager sends orders to expect and gets back what arrived. Production Demand Desk sends sales to ship and gets back what left or returned. Accounting sends ship-to addresses and gets back what to invoice. Sales, Operations and Workflow read what happened. Maintenance, Compliance & Safety, Continuing Education & Training, and Payroll come with the suite and keep their own records.](docs/images/suite-map.png)

Shipping & Receiving is one of seven apps that share one folder on your PC. Use it with Purchasing Manager alone, or with all of them.

| App | What the dock gets | What it gets from the dock |
| --- | --- | --- |
| [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager) | Orders to expect | Arrivals to post into stock, and returns to vendors |
| [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/production-demand-desk) | Sales to ship | What left, and what came back |
| [Accounting](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Accounting) | Customers and their addresses | Shipments to invoice, and returns to credit |
| [Sales](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales) | Its orders, by way of the desk | Shipment and tracking number on each order |
| [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) | Nothing. It only reads | Dock records to compare with everyone else's |
| [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) | Nothing. It only reads | Tasks for people, such as “Pack and ship sale” |

Four more come with the suite and keep their own records: [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance) for equipment and repairs, [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/compliance-safety) for incidents and inspections, [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) for who has passed what and when it runs out, and [Payroll](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Payroll) for hours, pay and payroll taxes.

Here is one order going through all of them. The numbers are from a real run with made-up data.

![One order in nine steps. Sales takes SO-1001 for 4 bikes. The desk plans it and asks for 6 wheels. Purchasing orders them on PO-1002. The dock counts them in as AV-0001. Purchasing posts receipt GR-1003. The desk builds 4 bikes. The dock ships them as SH-0001. The desk counts 4 of 4. Accounting invoices $4,600.00 on INV-1001.](docs/images/order-journey.png)

[See how each app connects](docs/suite.md)

## It notices when something doesn't add up

- **A delivery nobody posted.** It was counted more than two days ago and still isn't in stock.
- **A receipt that doesn't match the count.** 22 arrived and 24 were posted.
- **More shipped than sold.** Down to the sale and the shipment.

<p align="center">
  <img src="docs/images/screen-checks.png" width="760" alt="The Checks page. AV-0004 and GR-6003 disagree: 22 arrived, 24 posted. AV-0003 arrived 5 days ago and isn't posted. A third check was closed with a reason.">
</p>

Each one opens the record it's about. It goes away once the numbers agree, or you close it with a reason, and it comes back if they change. [What each check looks for](docs/checks.md)

## The same app at the dock door

![Three phone screens: orders that are due, a delivery being counted in with serial numbers, and a packed shipment being marked as shipped.](docs/images/phones.png)

Phones and tablets use the same screens in their browser, with nothing to install on them. The PC needs a secure address on your own network first. [How to set that up](docs/suite.md#phones-and-other-computers)

## Your records stay yours

- **On your PC.** The app listens only to its own computer until you decide otherwise. It sends nothing to us or to anyone else.
- **In plain files.** What it shares with the other apps is readable text, one line for each change. Old lines are never edited.
- **Checked before they're believed.** Every shared file has a fingerprint. If one is damaged, changed or missing, the app says which one and keeps the last good copy on screen.
- **Backed up by itself.** A checked copy each day for the last 14 days, and one ZIP of the whole suite each morning.
- **AI only if you want it.** [Ask Qwen](docs/ask-qwen.md) can explain a mismatch or word a note to a vendor. It runs on your own PC, sees only what you put in its box, and changes nothing.

Because the files are plain, your own numbers are easy to use. This chart comes from the sample dock, and [a script that comes with the app](docs/your-data.md) gives you the same from yours.

![Bar chart of units in and out at the sample dock each day from December 11 to 23. The busiest day in was December 17 with 36 units, and the busiest day out was the same day with 12.](docs/images/two-weeks.png)

## Get started

1. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), then right-click it and choose **Run with PowerShell**. Windows asks if you want to open it, because the script isn't signed yet. Choose **Open**, and it installs the apps and their backup for your Windows account.
2. Choose **Start → Business Suite → Connect the apps**. It asks for a folder, your business name and your time zone, and sets up every app that shares records.
3. Open **Start → Business Suite → Shipping & Receiving**, then <http://127.0.0.1:4340> in your browser, and create the first account.

The [install guide](docs/install.md) goes through each step, and covers using this app without the others.

**Want a hand?** [Barta AI Solutions](https://bartaaisolutions.com/#contact) makes the suite. Ask there about setting it up, or a version that fits your business.

## Guides

| Start here | Every day | Look after it |
| --- | --- | --- |
| [A tour in pictures](docs/tour.md) | [Receive goods](docs/receiving.md) | [Updates](docs/updates.md) |
| [Install](docs/install.md) | [Ship goods](docs/shipping.md) | [Backup and restore](docs/backup-and-restore.md) |
| [Connect the suite](docs/suite.md) | [Returns](docs/returns.md) | [Security and privacy](docs/security.md) |
| [Settings and people](docs/settings.md) | [Checks](docs/checks.md) | [Troubleshooting](docs/troubleshooting.md) |
| [How it works](docs/how-it-works.md) | [UPS and FedEx labels](docs/carriers.md) | [Uninstall](docs/uninstall.md) |
| [Questions and answers](docs/faq.md) | [Ask Qwen](docs/ask-qwen.md) | [Your data](docs/your-data.md) |
| [Glossary](docs/glossary.md) | [Dock card to print](docs/dock-card.pdf) (PDF) | [What changed](CHANGELOG.md) |

The same guides are in the [documentation folder](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving/docs), and the short version is under **Help** in the app.

## Backups

The app saves a checked copy of its database each day in `snapshots\shipping` in the shared folder, refreshes it every hour, and keeps the newest 14 days. `npm run backup` makes an extra copy that is never removed. The copies hold business records and scrambled passwords, so keep them private.

If the app says that a file in `outbox\shipping` **was not written from this database**, the database and that folder come from different times. Nothing has been overwritten. Stop the app and put back both from the same backup, as described in [Backup and restore](docs/backup-and-restore.md#put-a-backup-back).

## Where it stands

This is young software, so here is what has been checked and what hasn't.

| What | How far it's been checked |
| --- | --- |
| The app's own rules | About 80 automated tests on Windows and Linux, plus browser checks at phone, tablet and desktop sizes, on every pull request and push to main |
| The seven connected apps together | One made-up order followed from quote to invoice through the real apps, on Linux, on December 23, 2026 |
| Installing, updating and removing on Windows | Each change to the installer is tried on one of GitHub's Windows machines. On December 24, 2026, [a script](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/development.md#the-windows-walkthrough) went through the whole life of the suite on a clean one, signed in as an ordinary user. It installed the suite, opened the apps, got an automatic update from an older release, took everything off, and brought it back from a backup. Nobody has done this by hand on an office PC yet |
| **Connect the apps** | Its settings and refusals are tested on one of GitHub's Windows machines. We haven't yet clicked through it by hand |
| UPS WorldShip and FedEx Ship Manager | Tested with sample files, not with the real programs yet |
| Ask Qwen | Its limits are tested with a stand-in for the model. We haven't measured how good a real model's answers are |
| Installer signature | Not signed yet, so Windows asks before running it |
| Money and addresses | US dollars, and US addresses for carrier labels |

Found a problem or have a question? [Open an issue](https://github.com/bartytime4life/B.A.R.T.A/issues). Issues are public, so leave out customer names and addresses.

## For developers

Node.js 24 with its built-in SQLite, plain JavaScript in the browser, and no packages at run time.

```sh
node server.mjs        # the app, on http://127.0.0.1:4340
npm run demo           # the sample dock, on http://127.0.0.1:4341
npm test               # about 80 tests, nothing to install
npm ci && npm run test:browser    # drives the app in Chrome
```

GitHub Actions runs the dock workflows and checks all six screens at 12 sizes in Chrome, Edge, Firefox and WebKit. To repeat one browser's full run locally, use `npm run test:browser -- firefox`. Choose `chrome`, `msedge`, `firefox` or `webkit`. Use an installed Chrome or Edge, or run `npx playwright install firefox webkit` for the Playwright builds. Phone and tablet checks use simulated touch input.

Two macOS jobs test Safari with temporary sample records. Desktop Safari uses Apple's SafariDriver. Xcode 16.4 opens the app in Safari on an iPhone simulator running iOS 18.5. The iPad simulator job is paused for now, because GitHub often has no Mac free for it, so run it on a Mac before changing tablet layouts. The simulator page drives the forms through the DOM and checks each result and layout. This covers mobile Safari rendering and app behavior. Physical gestures and the onscreen keyboard need separate testing.

On a Mac, run `npm ci`. For desktop, enable Safari automation once with `safaridriver --enable`, then run `npm run test:safari`. For mobile, run `node test/ios.mjs iPhone` or `node test/ios.mjs iPad`. These commands use the newest installed iOS Simulator runtime with an available device of the requested type. To use a real iPhone or iPad instead, run `node test/phone.mjs` on any computer and open the address it prints in Safari on the same Wi-Fi.

| Read | For |
| --- | --- |
| [How it works](docs/how-it-works.md) | The parts, the files they exchange and the rules |
| [Shared rules, version 0.2.3](docs/alignment/README.md) | The contract the apps share. The copy must stay the same in every app |
| [Integration plan](docs/integration-plan.md) | Why it's built this way |
| [Map of the suite's repositories](BUSINESS-SUITE.md) | Who owns which record, and the checks to run for each app |
| [Ask Qwen](QWEN.md) | What goes to the model, and the limits on it |
| [Pictures](.github/pictures/README.md) and [documentation folder](.github/wiki/README.md) | Remaking the pictures and the wiki after a change |

The files in `test/fixtures` were written by the other apps' own code and hold made-up records.
