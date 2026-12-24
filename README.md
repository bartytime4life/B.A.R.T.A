<p align="center">
  <a href="docs/tour.md"><img width="100%" src="docs/banner.png" alt="Continuing Education &amp; Training. Whose renewal is still open? Desktop and phone views with fictional records."></a>
</p>

<p align="center">
  <strong><a href="https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip">⬇ Download the customer demo kit (ZIP)</a></strong><br>
  11 interactive demos, screenshots and printable briefs · Extract the ZIP and open <strong>Start here.html</strong> · No installation required
</p>

<p align="center">
  <a href="https://github.com/bartytime4life/Continuing-Education-Training/actions/workflows/checks.yml"><img src="https://github.com/bartytime4life/Continuing-Education-Training/actions/workflows/checks.yml/badge.svg?branch=main" alt="Continuing Education &amp; Training checks on main"></a>
  <a href="docs/demo.html"><img src="https://img.shields.io/badge/interactive_demo-offline-07685c" alt="Offline interactive demo"></a>
  <a href="docs/brief.pdf"><img src="https://img.shields.io/badge/customer_brief-PDF-225675" alt="Printable customer brief"></a>
  <a href="#try-the-sample"><img src="https://img.shields.io/badge/Node.js-24%2B-24654b" alt="Node.js 24 or newer for the full app"></a>
</p>

<p align="center">
  <b><a href="docs/tour.md">Take the tour</a></b> ·
  <b><a href="docs/demo.html">Interactive example</a></b> ·
  <b><a href="docs/brief.pdf">One-page PDF</a></b> ·
  <b><a href="#try-the-sample">Run the sample app</a></b> ·
  <b><a href="docs/compact.png">Phone view</a></b>
</p>

# Continuing Education & Training

**Did the assessment move the deadline?** Compare a retry with a pass and see what changes on a learner’s transcript.

[Try the offline example](docs/demo.html). Choose **Download raw file** on GitHub and open the saved HTML in your browser. It uses fictional records and needs no account or installation.

A multi-user training register for a small business. See whose training is overdue, record a practical assessment, and print an individual transcript. Track employees and contractors in the same workspace.

![Training overview with fictional learners and upcoming renewals](docs/preview.png)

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
| Stop deadlines for someone who left and keep their transcript | **People → Transcript → Archive** |

## Start from the library

![Library of training programs filtered by business type, with the basis, hours and renewal for each](docs/library.png)

**Library** holds 105 starter programs for 27 types of business, from restaurants and construction to pharmacies and pet care. Filter by business type, open a program and read or print its lesson: three sections of teaching notes, a practical check, and three questions with answers. **Add to Courses** copies the title, hours and renewal into your own courses, where you can change them. Open the course later to find its lesson again.

Each program says whether it rests on a federal rule, a state or local rule, or good practice, and most link a source. The rules were checked in December 2026 for the United States. The lessons are a starting point: add your own procedures, contacts and state requirements, and have someone qualified review them. A lesson does not replace a certificate that must come from an approved provider, such as EPA 608, lead renovator or CPR.

[Phone layout](docs/phone.png) · [Business Suite connections](docs/suite.md)

## Try the sample

Use Node.js 24 or later. No runtime packages or build step are needed. The demo uses memory and never sends Workflow tasks or requests backups. On Windows, double-click **Demo.cmd**. On any platform run `node server.mjs --demo` and open [the sample workspace](http://127.0.0.1:4401). Stop with Ctrl+C to discard all changes.

1. Find Maya Chen’s overdue lift truck evaluation. Choose **Record**, select **Needs retry**, and enter a fictional instructor and evidence ID. Save. History shows zero hours and the deadline remains on Overview.
2. Record a pass for the same assignment. Review the new renewal date and hours under **People → Transcript**. Print or save as PDF through your browser.
3. Open **Assignments**, filter by **Due soon**, and choose **CSV**. Exports include only the filtered rows. Open **Record → Prepare Workflow task** to review a task before copying it.
4. Under **People**, add a person with the role Technician. Open their transcript. Equipment isolation is already assigned, because the sample requires it for that role.

## Start a private workspace

Use **Launch.cmd** or run `node server.mjs` and open [Training](http://127.0.0.1:4400). Add a person under People, a course under Courses, then select **Assign training**. One assignment covers all renewals for that learner and course. Use the learner ID to distinguish people with the same name.

Create the first manager locally before other people use the app. Existing Training databases keep their records and prompt for a manager on first use. Select **Account → Add account** to add users. Each user gets a separate Training login. Password changes sign out existing sessions. Sessions last up to eight hours and end on server restart.

| Role | Access |
| --- | --- |
| Viewer | Read all records, print transcripts and export CSV |
| Member | Viewer access plus adding and editing courses and people, assigning training, and recording assessments and classes |
| Manager | Member access plus importing people, voiding assessments, changing or ending assignments, archiving, role requirements, creating and disabling accounts, checking backup status and retrying Workflow delivery |

The server listens on loopback. To share it with a team, place it behind a private HTTPS reverse proxy on the same computer after creating the manager. Set TRAINING_ORIGIN to the exact HTTPS origin, preserve the Host and Origin headers, and proxy to 127.0.0.1 on the configured port. Keep the server and any proxy on a trusted private network. Sign out on shared computers. The demo is open to local users.

## Business Suite

Use the [current Windows installer](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest) to enroll Training. For existing installations, update Central first, then run the installer again. Standalone Windows installations can run **Install.cmd**. Normal startup requests a full Central backup under the signed-in Windows account. Direct Windows npm install also requests setup. Use CENTRAL_BACKUP_ON_START=0 for isolated tests. The demo skips setup and backup.

See the [connection and recovery guide](docs/suite.md) for automatic assignment handoffs, account permissions, verification and restore. Workflow requires explicit site and service account settings. Without those settings the manual copy option remains available.

- **Storage** — SQLite in `~/Business Suite Data/Training/training.sqlite`. Set `TRAINING_HOME` to a private absolute directory to use a different location. Set `TRAINING_PORT` to change the port.
- **Manual fallback** — Stop the server, copy the entire data directory to protected storage and restart. Test recovery against a separate copy using TRAINING_HOME. Check a known transcript and renewal date before relying on the copy. CSV exports cannot restore the database.
- **Record limits** — Enter assessments chronologically for each assignment. Nothing is ever deleted. Keep source documents separately and enter only their reference IDs.
- **Corrections** — Voiding needs a reason. The entry stays in history, its hours are removed, and the deadline goes back to the one set by the previous pass, or to the first deadline. For a pass recorded before version 0.3 with no earlier pass, it goes back to the date of the voided assessment. Check the date afterwards. The transcript lists each correction with its date and author. Editing a course changes later assessments only.
- **Requirements** — A role matches by its exact wording, ignoring capitals. **Everyone** covers all learners. Adding a requirement assigns the course at once to each person who does not have it. If two rules name the same course, the shorter time applies. Removing a rule, or changing someone's role, leaves existing assignments in place. An ended assignment counts as an exemption and is not assigned again.
- **Import** — Up to 500 people per CSV with Name and Role headings. Company and Goal are optional. A repeat of the same name, role and company is skipped. If one row is wrong, nothing is imported.
- **Dates** — The server uses its local calendar. Refresh after midnight or after changes in another tab. Overdue means before today. Due soon includes today through day 30. Assigned means an initial deadline is farther away. Current means a pass with no renewal or a renewal beyond day 30.
- **Library** — The programs live in public/programs.js and are read-only in the app. A course keeps its link to a lesson for as long as the titles match. Updating the app can revise a lesson but never your courses.
- **Credits** — Passing adds the recorded hours to the assessment calendar year. A renewal is calculated in calendar days from that pass. Zero days means one-time training. A retry leaves the prior deadline and any previous pass in place. The matrix follows these dates and nothing else. The app does not determine legal eligibility, revoke qualifications or grant accreditation.

## Check the Workflow connection

Training automatically tests the connected Workflow server after Business Suite updates. It retries failed tests every five minutes until a pass clears the dashboard warning. Managers can open **Account → Last integration test** to see the outcome and next retry time or select **Run integration test** to check sooner. Each run checks assignment, retry, completion, credit and renewal with temporary records and cleans them up without restarting either app. See the [test guide](docs/suite.md#run-the-integration-test) for timing and troubleshooting.

## Development

Run `node --test` with Node 24 or later. The cross-app test uses a sibling Workflow checkout when present. CI supplies that checkout. Run `python test/central.py` with Python 3.14 to round-trip the bundled Central archive. The tests use disposable SQLite stores and a temporary loopback port. The server serves only the files listed in server.mjs. The data model and write transactions live in store.mjs. The browser and tests share the date, status, credit and export functions in public/domain.js.

## Updates and draft recovery

Save your work and relaunch once when upgrading from a version without restart support. After that, enrolled Business Suite installations restart automatically after updates when requests finish and open tabs are ready. Bring suspended tabs to the foreground if an update waits. Restart standalone servers manually.

Sign in again after a restart with the same Training account and role on the same database. Drafts cover people, courses, assignments and training records. Account and password forms are excluded.

Open **Central Storage Backup > Draft recovery** to mirror local drafts to a private Google Drive for desktop folder. Anyone with folder access can read these files. Offline edits retry when the folder returns. Use **Drafts** to resume or discard an edit. When saved data has changed, copy the draft text into a fresh form after reviewing the current record. Class sign-offs, imports and corrections are not kept as drafts. Recovery never submits a form. Demo edits are excluded.
