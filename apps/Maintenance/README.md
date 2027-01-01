> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Maintenance` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Maintenance. What did the repair cost? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/maintenance-checks.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/maintenance-checks.yml/badge.svg?branch=main" alt="Maintenance checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-a-shift"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="#try-a-shift">Try the sample</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/README.md">All guides</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b>
</p>

# Maintenance · Industrial plant desk

**The press is overdue for inspection, two bearings are left on the shelf, and someone wants to know what last month's repair cost.**

Maintenance keeps those answers in one place for one plant: the machines, the work waiting on them, the spare parts, the downtime and the money. It runs on your own computer, with no cloud account and nothing else to install beside Node.js.

![Two sample repairs. The hydraulic press cost $108.50, of which $90 was labor. The vertical mill cost $162.90, of which $120 was labor.](docs/images/repair-cost.png)

*Fictional records from the sample plant.*

## What it answers

| The question | Where the answer is |
| --- | --- |
| What needs attention this shift? | **Overview** counts open and overdue work and parts at their minimum, beside a map of the floor. |
| What did that repair cost? | Each **work order** adds up parts, labor and minutes down. **History** adds them up per machine. |
| When is this machine due? | Its **service plan** repeats every so many days, and opens a work order a week ahead. |
| Is this vibration getting worse? | Three rising readings give an estimated date for reaching your limit, and open a review. |
| Do we have the part? | **Parts** goes down when you issue one to a job, and warns at the minimum. |
| Is this technician trained for it? | [Connect Training](docs/suite.md#check-training) and an order warns when the person assigned isn't qualified. |
| Who else needs to know? | [Send a task through Workflow](docs/suite.md) to purchasing, shipping, planning, sales, accounting or operations. |

![Sample plant shift overview with the overdue press inspection and low stock count](docs/workspace.png)

## Try a shift

**In a browser, no installation.** [Open the offline example](docs/demo.html), choose **Download raw file** and open the saved file. Move the slider to see what one more bearing does to a job.

**The real app, with a sample plant.** Get [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip), extract it, and with [Node.js 24](https://nodejs.org/) or newer run **Demo.cmd**, or `node server.mjs --demo` on any system. Then open [http://127.0.0.1:4389/](http://127.0.0.1:4389/).

1. Open the overdue press inspection and issue one bearing. The cost goes up by $18.50 and stock drops from three to two.
2. Set the status to **Complete** with a repair note, minutes down and labor. See the result under **History**.
3. Open **Equipment**, choose CV-02 on the map and look at its rising vibration readings and QR label.
4. Open **Parts** and prepare a purchasing review for the bearings. Read the draft under **Business apps**.

Stop with Ctrl+C. The sample forgets everything and can't send tasks.

## Install

| You want | Do this |
| --- | --- |
| **The whole suite on Windows** | Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**, then open **Start > Business Suite > Maintenance**. It includes daily backups and automatic updates. |
| **Only Maintenance on Windows** | Extract the ZIP to a permanent folder and run **Install.cmd**, then **Launch.cmd**. |
| **Your team over the internet** | [Put it on GoDaddy](docs/godaddy.md). |
| **Linux or macOS** | Run `node server.mjs`. |

The [installation guide](docs/install.md) has each step, including the first sign-in, phones and moving to another computer. The installer isn't signed, so Windows may warn you first.

## How it fits together

![Browsers connect to the Maintenance server on your computer, which keeps one database. Workflow, local AI and Central Storage Backup are optional additions.](docs/images/how-it-works.png)

Maintenance works alone. In the [Business Suite](docs/suite.md) it can also hand work to six other apps, always as a draft that you read before sending. It never orders, posts, pays or controls a machine.

## All the guides

| Learn it | Run it | Look it up |
| --- | --- | --- |
| [Tour](docs/tour.md) | [Install](docs/install.md) | [Settings](docs/settings.md) |
| [User guide](docs/user-guide.md) | [Backups and recovery](docs/backup.md) | [Troubleshooting](docs/troubleshooting.md) |
| [How it works](docs/how-it-works.md) | [Security and privacy](docs/security.md) | [Development](docs/development.md) |
| [The Business Suite](docs/suite.md) | [Uninstall](docs/uninstall.md) | [Help index](docs/README.md) |

## Know before you rely on it

- **One plant, a small trusted team.** Everyone who signs in can see and change every record. Owners also choose who can sign in.
- **Not an authorization.** A [training warning](docs/suite.md#check-training) is a reminder and never stops a job. The app doesn't authorize work or replace your lockout and safety procedures.
- **The trend is a straight line**, not a failure prediction. A qualified person sets the limits.
- **Tested** on Windows and Linux by [the checks on every change](https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/maintenance-checks.yml). [What they cover](docs/development.md#what-the-checks-cover).

QR labels use the bundled QRCode sources from qrcode-terminal 0.12.0. See [QR-LICENSE.txt](QR-LICENSE.txt). This app continues the [original industrial plant desk](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Maintenance), where a separate facilities walkthrough remains.

### Production availability

For a local SQLite desk, set `CMMS_PULSE_USERS` to a comma-separated list of exact existing logins (no spaces) and restart. This initializes empty history for previously untracked equipment. Verify current outages with site personnel before using the plan. Authorized staff can open an asset and report an outage or return. The server records actual report time, operator and sequence with the same revision check as other changes. Return is a planning observation only. Follow site return-to-service rules. Repair minutes and ticket completion do not change availability.

Workflow can read this history locally using its optional Pulse setting. Configure every reported asset. Hosted MySQL and demo desks do not publish to Workflow. Remove the setting to disable reporting. Preserve the database and reconcile open outages after any restore.
