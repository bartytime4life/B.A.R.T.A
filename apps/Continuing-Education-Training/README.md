> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Continuing-Education-Training` before running any app-specific commands. Keep existing business records separate.

<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Continuing Education &amp; Training. Whose renewal is still open? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  Interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/training-checks.yml"><img src="https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/training-checks.yml/badge.svg?branch=main" alt="Continuing Education &amp; Training checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-the-sample"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="#try-the-sample">Try the sample</a></b> ·
  <b><a href="docs/install.md">Install</a></b> ·
  <b><a href="docs/README.md">All guides</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b>
</p>

# Continuing Education & Training

**Who may drive the lift truck today, whose certificate runs out this month, and did last week's retry change anything?**

This is a training register for a small business. It keeps courses, deadlines, results and education hours for employees and contractors, and prints a transcript for each person. The whole team can use it, with an account for each user. It runs on your own computer, with no cloud account and nothing else to install beside Node.js.

![Ten sample deadlines on a time line. Two are overdue and five are due within 30 days.](docs/images/deadlines.png)

*Fictional people from the built-in sample.*

## Who is qualified today?

![Training matrix with learners down the side, courses across the top and the date each qualification runs out](docs/matrix.png)

**Matrix** answers that for the whole team. A check mark means the learner has passed and the renewal date has not gone by. Filter by role, search for a person, or save the view as CSV.

| Job | Where |
| --- | --- |
| Give every technician the same courses, new hires included | **Courses → Add requirement** |
| Start from a ready-made program and lesson | **Library → Add to Courses** |
| Sign off a whole class at once | **Courses → Record class** |
| Bring in your staff list from a spreadsheet | **People → Import CSV** |
| Fix a wrong entry without losing the history | **History → Void** |
| Move a deadline or excuse someone | **Assignments → Change** |
| Let someone see their own training and nothing else | **People → Transcript → Add sign-in** |
| Let them read a lesson and answer its questions | They choose **Open lesson**. You review under **Overview → Answers to review** |
| Stop deadlines for someone who left and keep their transcript | **People → Transcript → Archive** |

## Start from the library

![Library of training programs filtered by business type, with the basis, hours and renewal for each](docs/library.png)

**Library** holds 105 starter programs for 27 types of business, from restaurants and construction to pharmacies and pet care. Filter by business type, open a program and read or print its lesson: three sections of teaching notes, a practical check, and three questions with answers. **Add to Courses** copies the title, hours and renewal into your own courses, where you can change them. Open the course later to find its lesson again.

Each program says whether it rests on a federal rule, a state or local rule, or good practice, and most link a source. The rules were checked in December 2026 for the United States. The lessons are a starting point: add your own procedures, contacts and state requirements, and have someone qualified review them. A lesson does not replace a certificate that must come from an approved provider, such as EPA 608, lead renovator or CPR.

[Phone layout](docs/phone.png) · [Business Suite connections](docs/suite.md)

## A retry never hides a deadline

![A retry gives no hours and leaves the deadline overdue. A pass adds three hours and moves the deadline 365 days ahead.](docs/images/retry-or-pass.png)

Only a pass moves the date and adds hours. The retry stays in the history. [How dates and hours work](docs/how-it-works.md#dates-and-hours).

## Try the sample

**In a browser, no installation.** [Open the offline example](docs/demo.html), choose **Download raw file** and open the saved file. Compare a retry with a pass.

**The real app, with a sample team.** Get [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip), extract it, and with [Node.js 24](https://nodejs.org/) or newer run **Demo.cmd**, or `node server.mjs --demo` on any system. Then open [http://127.0.0.1:4401/](http://127.0.0.1:4401/).

1. Find Maya Chen's overdue lift truck evaluation. Choose **Record**, then **Needs retry**, and make up an instructor and evidence ID. She is still overdue.
2. Record a pass for the same assignment. See the new date and hours under **People > Transcript**.
3. Open **Matrix**. Her lift truck box now has a check mark.
4. Under **People**, add a person with the role Technician. Equipment isolation is assigned already, because the sample requires it for that role.

Stop with Ctrl+C. The sample forgets everything, and never contacts Workflow.

## Install

| You want | Do this |
| --- | --- |
| **The whole suite on Windows** | Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**, then open **Start > Business Suite > Continuing Education & Training**. It includes daily backups and automatic updates. |
| **Only Training on Windows** | Extract the ZIP to a permanent folder and run **Install.cmd**, then **Launch.cmd**. |
| **Linux or macOS** | Run `node server.mjs` and open [http://127.0.0.1:4400/](http://127.0.0.1:4400/). |

The first visit creates the first manager. The [installation guide](docs/install.md) has each step, including importing your staff, phones and moving to another computer. The installer isn't signed, so Windows may warn you first.

## How it fits together

![Browsers connect to one server, which keeps one database. Workflow and Central Storage Backup are optional.](docs/images/how-it-works.png)

Training works alone. Connected to Workflow in the [Business Suite](docs/suite.md), each open course becomes a task that closes by itself after a pass. Names, hours and evidence stay in Training. [Maintenance and Compliance & Safety](docs/suite.md#who-is-qualified-in-the-other-apps) can check who is qualified here, so nobody enters a pass twice.

## Operational notes

- **Storage** — SQLite in `~/Business Suite Data/Training/training.sqlite`. Set `TRAINING_HOME` to a private absolute directory to use a different location. Set `TRAINING_PORT` to change the port.
- **Manual fallback** — Stop the server, copy the entire data directory to protected storage and restart. Test recovery against a separate copy using TRAINING_HOME. Check a known transcript and renewal date before relying on the copy. CSV exports cannot restore the database.
- **Record limits** — Enter assessments chronologically for each assignment. Nothing is ever deleted. Keep source documents separately and enter only their reference IDs.
- **Corrections** — Voiding needs a reason. The entry stays in history, its hours are removed, and the deadline goes back to the one set by the previous pass, or to the first deadline. For a pass recorded before version 0.3 with no earlier pass, it goes back to the date of the voided assessment. Check the date afterwards. The transcript lists each correction with its date and author. Editing a course changes later assessments only.
- **Requirements** — A role matches by its exact wording, ignoring capitals. **Everyone** covers all learners. Adding a requirement assigns the course at once to each person who does not have it. If two rules name the same course, the shorter time applies. Removing a rule, or changing someone's role, leaves existing assignments in place. An ended assignment counts as an exemption and is not assigned again.
- **Import** — Up to 500 people per CSV with Name and Role headings. Company and Goal are optional. A repeat of the same name, role and company is skipped. If one row is wrong, nothing is imported.
- **Dates** — The server uses its local calendar. Refresh after midnight or after changes in another tab. Overdue means before today. Due soon includes today through day 30. Assigned means an initial deadline is farther away. Current means a pass with no renewal or a renewal beyond day 30.
- **Library** — The programs live in public/programs.js and are read-only in the app. A course keeps its link to a lesson for as long as the titles match. Updating the app can revise a lesson but never your courses.
- **Credits** — Passing adds the recorded hours to the assessment calendar year. A renewal is calculated in calendar days from that pass. Zero days means one-time training. A retry leaves the prior deadline and any previous pass in place. The matrix follows these dates and nothing else. The app does not determine legal eligibility, revoke qualifications or grant accreditation.

## All the guides

| Learn it | Run it | Look it up |
| --- | --- | --- |
| [Tour](docs/tour.md) | [Install](docs/install.md) | [Settings](docs/settings.md) |
| [User guide](docs/user-guide.md) | [Backups and recovery](docs/backup.md) | [Troubleshooting](docs/troubleshooting.md) |
| [How it works](docs/how-it-works.md) | [Security and privacy](docs/security.md) | [Development](docs/development.md) |
| [Business Suite connections](docs/suite.md) | [Uninstall](docs/uninstall.md) | [Help index](docs/README.md) |

## Know before you rely on it

- **Viewers, members and managers see everyone.** Only [learner accounts](docs/security.md#learners) are limited to one record.
- **It sends no e-mail.** A manager hands over the first password, and [resets a forgotten one](docs/security.md#passwords).
- **It follows your dates and nothing else.** It doesn't know the law, accredit a course or decide that someone may do a job.
- **It keeps references, not documents.** Store certificates somewhere else and enter where they are.
- **Tested** on Windows and Linux by [the checks on every change](https://github.com/bartytime4life/B.A.R.T.A/actions/workflows/training-checks.yml). [What they cover](docs/development.md#what-the-checks-cover).
