> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/compliance-safety` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Compliance &amp; Safety. Who owns the next inspection? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/safety-check.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/safety-check.yml/badge.svg?branch=main" alt="Compliance &amp; Safety checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-it"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="#try-it">Try the sample</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/README.md">All guides</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b>
</p>

# Compliance & Safety

**The press guard inspection was due yesterday, somebody hurt a hand in the tube bender, and OSHA may have to hear about it by tomorrow. Who has each one?**

Compliance & Safety keeps that list for one site: incidents, near misses, hazards, inspections, obligations and the fixes that follow from them. Every record has one owner, one due date and a note about the evidence that closed it. It runs on one computer, with no cloud account and nothing else to install beside Node.js.

![Nine open sample records on a time line. Two are overdue and seven are due within the next 19 days. Each has one owner.](docs/images/due-dates.png)

*Fictional records from the built-in sample.*

## What it answers

| The question | Where the answer is |
| --- | --- |
| What is late, and who has it? | **Register** sorts open work by due date and counts what is overdue. |
| When is the next inspection? | Closing one [books the next](docs/user-guide.md#reviews-that-repeat), a number of days later or on the same day of the month. |
| What did the inspector check? | An inspection can have a [checklist](docs/user-guide.md#checklists). A problem needs a note and can start an action. |
| Does this injury go on the log? | A few questions apply the [federal rule](docs/injuries.md), and **Injury log** adds up the year. |
| Do we have to tell OSHA, and by when? | The record shows the deadline, and can't close until the report is settled. |
| Was the cause fixed? | A **corrective action** has its own owner. The incident stays open until it is done. |
| Whose safety training has run out? | **Training** shows people against courses: current, expiring, expired or missing. |
| Where is that data sheet? | **Chemicals** lists each product and flags the ones without a sheet. |

![Sample register with overdue records first, and notices about an OSHA deadline, training and chemicals](docs/register.png)

## Try it

**In a browser, no installation.** [Open the offline example](docs/demo.html), choose **Download raw file** and open the saved file. Compare what a progress note does with what closing does.

**The real app, with a sample site.** Get [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip), extract it, and with [Node.js 24](https://nodejs.org/) or newer run **Demo.cmd**, or `node server.mjs --demo` on any system. Then open [http://127.0.0.1:4411/](http://127.0.0.1:4411/).

1. Choose **Overdue** and open the press guard inspection. Add a progress note. It is still overdue.
2. Answer the last checklist item and save the checklist. Close the record with a note about the evidence, then follow the related record. The next one is due in 30 days.
3. Open **Injury log**. Answer **Was anyone hurt?** for the incident nobody has checked.
4. Open the hand injury. See the OSHA deadline and the action that has to close first.
5. Open **Training** and find who is missing hazard communication.

Stop with Ctrl+C. The sample forgets everything and never contacts Workflow.

## Install

| You want | Do this |
| --- | --- |
| **The whole suite on Windows** | Download the [setup script](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**. Then open **Start > Business Suite > Compliance & Safety**. It includes daily backups and automatic updates. |
| **Only this app on Windows** | Extract the ZIP to a permanent folder and run **Install.cmd**, then **Launch.cmd**. |
| **Linux or macOS** | Run `node server.mjs` and open [http://127.0.0.1:4410/](http://127.0.0.1:4410/). |

The [installation guide](docs/install.md) has each step, including setting up your site and moving to another computer. The setup script isn't signed, so Windows may ask before running it.

## How it fits together

![A browser on the same computer connects to one server, which keeps one database. Workflow and Central Storage Backup are optional.](docs/images/how-it-works.png)

It works alone. In the [Business Suite](docs/suite.md) it can also give a review to the site admin in Workflow. Only the record number, due date and urgency go along. It can show who is trained from Continuing Education & Training.

## All the guides

| Learn it | Run it | Look it up |
| --- | --- | --- |
| [Tour](docs/tour.md) | [Install](docs/install.md) | [Settings](docs/settings.md) |
| [User guide](docs/user-guide.md) | [Backups and recovery](docs/backup.md) | [Troubleshooting](docs/troubleshooting.md) |
| [Injuries and OSHA](docs/injuries.md) | [Security and privacy](docs/security.md) | [Development](docs/development.md) |
| [How it works](docs/how-it-works.md) | [Uninstall](docs/uninstall.md) | [The Business Suite](docs/suite.md) |

## Know before you rely on it

- **Sign-in protects the app, not the file.** Only people an owner chooses see injuries in the app, but someone who can open the Windows account can copy the database. Choose [the computer and account](docs/security.md) with that in mind.
- **It never contacts OSHA** and isn't the official form. It applies the general federal rule to your answers. State rules can differ.
- **Closing a record doesn't prove compliance.** It shows what someone wrote when they closed it.
- **One site, one computer.** Phones and other computers can't connect.
- **Tested** on Windows and Linux by [the checks on every change](https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/safety-check.yml). [What they cover](docs/development.md#what-the-checks-cover).
