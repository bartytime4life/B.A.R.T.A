> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Operations` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img src="docs/assets/hero.png" alt="Operations. See where your orders, deliveries and bills disagree. The review queue is open beside a vendor bill that asks for more than was received. Sample data." width="100%"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/operations-test.yml"><img alt="Operations tests" src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/operations-test.yml/badge.svg?branch=main"></a>
  <img alt="Node.js 24 or newer" src="https://img.shields.io/badge/Node.js-24%2B-006e66">
  <img alt="No runtime packages" src="https://img.shields.io/badge/runtime_packages-none-006e66">
  <img alt="Windows and Linux" src="https://img.shields.io/badge/runs_on-Windows_%7C_Linux-006e66">
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/Operations-brief.pdf">Two-page brief</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/user-guide.md">User guide</a></b> ·
  <b><a href="docs/suite.md">The Business Suite</a></b> ·
  <b><a href="docs/troubleshooting.md">Get help</a></b> ·
  <b><a href="docs/uninstall.md">Uninstall</a></b>
</p>

# Operations

Purchasing knows what you ordered. The dock knows what arrived. Accounting knows what you were billed. Operations puts their records side by side and lists what disagrees, so someone can sort it out before the bill is paid or the truck leaves.

It runs on one Windows or Linux computer that you control and opens in a browser. It only reads. Every correction is made in the app that owns the record.

<p><b><a href="docs/bill-review.html">Review a wheel invoice</a></b> · <a href="docs/Operations-brief.pdf">Printable brief (PDF)</a><br>
Change the received quantity and see how much of the $4,116 bill needs review. Choose <b>Download raw file</b> on GitHub, then open the saved HTML in your browser. The sample works offline.</p>

<p align="center"><img src="docs/assets/walkthrough.gif" alt="A bill for 42 wheels is opened from the review queue, followed through its order, delivery and receipt, then the outbound sales and the check results are shown. Sample data." width="860"></p>

## What you get

| Feature | What it does |
| --- | --- |
| **One list instead of four reports** | Each disagreement shows its priority, the role that usually sorts it out and what to check next. |
| **Bills checked against orders and deliveries** | See when a vendor bills for more than arrived, or at a higher price than you agreed. |
| **One order, followed everywhere** | Start from a sale, a purchase order, a shipment or a bill and open everything linked to it. |
| **What is really left to ship** | Each departure is counted once, even when two apps both report it. |
| **The history behind each number** | Open any shared record to see its earlier versions, including voided bills and payments. |
| **Honest gaps** | Every check says what it could not see. A dash means unknown, never zero. |

## From 84 record changes to 6 things to look at

<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/review-numbers-dark.png">
  <img alt="One review of the sample business. 54 files are checked byte for byte. They hold 84 record changes from four apps, which make 65 current records linked by number. 6 of them need a look, each with an owner and a next step." src="docs/assets/review-numbers-light.png" width="860">
</picture></p>

Each one comes with the evidence. This is the bill from the animation above. It is $60 less than the order, so a glance at the totals would pass it.

<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/three-way-match-dark.png">
  <img alt="Purchase order PO-4002 for trail wheels. 48 ordered, 36 docked, 36 posted to stock and 42 billed. The bill asks for 42 at $98, which is $4,116. What arrived at the ordered price of $87 is $3,132. The $984 difference is $588 for 6 wheels not received and $396 for the higher price." src="docs/assets/three-way-match-light.png" width="860">
</picture></p>

<sub>Drawn from the fictional bicycle maker built into Operations. The app shows the quantities, the prices and the records behind them. The dollar totals in this picture are worked out from those figures. The <a href="docs/gallery.md">data gallery</a> has more, with every number in a table.</sub>

## Try it in two minutes

You need no account and nothing to connect. The sample saves nothing.

1. [Download Operations](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip).
2. **On Windows,** right-click the ZIP, choose **Properties**, tick **Unblock** and select **OK**. Then extract it and double-click **Demo.cmd**. If the PC has no suitable Node.js, this downloads a private copy first.
   **On Linux,** extract it and run `node server.mjs --demo` with Node.js 24 or newer.
3. Open [the sample](http://127.0.0.1:4350/) if it does not open by itself.
4. Select **Bill needs a three-way review**, then the order line inside it, to follow those wheels through all four apps.
5. Open **Outbound** and search for **SO-1002** to see what that customer is still waiting for.

The [product tour](docs/tour.md) shows every screen and has a longer walkthrough. Showing it to your team? There is a [five-minute script and a plan for a trial on your own orders](docs/demo.md).

## Install it for real

| You want | Do this |
| --- | --- |
| **The whole suite on Windows** | Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), then right-click it and choose **Run with PowerShell**. It installs all the suite apps, daily backups and automatic updates. |
| **Only Operations on Windows** | [Unblock and extract the ZIP](docs/install.md#install-operations-alone-on-windows) to a permanent folder and double-click **Launch.cmd**. |
| **Operations on Linux** | Extract or clone it and run `node server.mjs --root /srv/site-data`. |

The [installation guide](docs/install.md) covers requirements, what gets put on the PC and updates. [Backups](docs/backups.md) and [moving or uninstalling](docs/uninstall.md) have guides of their own.

## Connect an existing site

A site is the one local folder where your apps share their records. It holds `site.json` and `outbox`. Operations reads that folder where it is. Nothing moves, and no app database is opened.

1. Save the full path of the folder, on one line, in a file named `operations-root.txt` beside `server.mjs`.
2. Start Operations again. The label at the top changes from **Sample data** to **Local site**.
3. Open **Checks & feeds** and confirm that the apps you use read **Verified**.

You can also set `OPERATIONS_DATA_ROOT` or pass `--root`. The [connection guide](docs/connect.md) explains the difference, sets up a new site and covers each app's own settings.

## Better with the whole suite

<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/suite-map-dark.png">
  <img alt="Sales sends orders to Demand Desk. Demand Desk, Purchasing, Shipping and Receiving, and Ledger share records through one folder on the PC. Operations reads all four. Workflow turns each finding into a task. A saved daily summary goes back to Sales. Central Storage Backup installs, updates and backs up every app." src="docs/assets/suite-map-light.png" width="860">
</picture></p>

Operations compares what other apps share, so by itself it only shows the sample. You do not need all of them on day one. Purchasing and Ledger together already run 11 checks, and all four publishing apps run 22. [See what each app adds](docs/suite.md).

### Part of B.A.R.T.A

Operations is one of the apps in [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A), the business software suite, and still works alone. The **All apps** button beside the name lists the whole suite, shows what is closed and opens the rest. An item in the queue has a button for the app where it is put right.

## Your data stays yours

- **It cannot change your records.** Operations has no edit, approve or delete button, and it never opens another app's database.
- **It stays on the computer.** The page answers only on that PC. There is no sign-in, so use it on a computer you trust.
- **It sends nothing out.** The app has no telemetry and makes no internet connection of its own. Windows setup and automatic updates do download files, and they check each one before using it.
- **It is backed up with the rest.** On Windows, setup adds a daily backup of the installed apps and tests each archive before it counts. [Practice a restore](docs/backups.md#practice-a-restore) before you need one.

[Security and privacy](docs/security.md) lists everything it reads, writes and leaves out.

## All the guides

| Guide | Read it when |
| --- | --- |
| [Product tour](docs/tour.md) | You are deciding whether Operations fits |
| [Data gallery](docs/gallery.md) | You want to see the data, in charts and tables |
| [Demo and pilot plan](docs/demo.md) | You are showing it to others or trying it on your own orders |
| [Questions before you choose](docs/faq.md) | You have a quick question |
| [The Business Suite](docs/suite.md) | You want to see what the other apps add |
| [Security and privacy](docs/security.md) | You are reviewing it for your business |
| [Install and launch](docs/install.md) | You are setting it up or updating it |
| [Connect the suite](docs/connect.md) | You are linking the apps |
| [Settings](docs/settings.md) | You need an option, a file or a command |
| [Backups and drafts](docs/backups.md) | You want to know what is protected, and to test it |
| [Move or uninstall](docs/uninstall.md) | You are changing PCs or removing it |
| [Review a shift](docs/user-guide.md) | You work with the queue. This is the user guide |
| [Metrics and reports](docs/reports.md) | You want to know what a number counts, or what an export holds |
| [23 checks, including one awaiting approval data](docs/checks.md) | You want to know what one of them means |
| [How it works](docs/how-it-works.md) | You want to know how files are checked and linked |
| [Troubleshooting](docs/troubleshooting.md) | Something is not working |
| [Glossary](docs/glossary.md) | A word is new to you |
| [Project history](docs/history.md) and [tests against the real apps](docs/verification.md) | You want to see how it was built and proven |
| [Development](docs/development.md) | You are changing the code |

The same guides are in the [documentation folder](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations/docs), and the **?** button in the app opens help that works offline.

## Good to know before you choose it

- It reads the four apps in this suite. It does not import from other accounting or ERP systems.
- Amounts are in US dollars only.
- It runs on one computer, without sign-in or access from other devices.
- It reads the full history on every refresh. That suits a small business site, and [the size test](docs/verification.md#size-test) shows how it holds up as records grow.
- 1 of the 23 checks, whether someone approved payment for their own purchase, is waiting for data that no app shares yet. The app marks it **Unavailable**.
- The Windows suite installer is not code-signed, so Windows may ask you to confirm it.

Built by [Barta AI Solutions](https://bartaaisolutions.com). Get in touch there about setup or a version for your business.


[Ask Qwen locally with Ollama](QWEN.md)
