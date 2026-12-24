# Continuing Education & Training

A local training register for a small business. See whose training is overdue, record a practical assessment, and print an individual transcript. Track employees and contractors in the same workspace.

![Training overview with fictional learners and upcoming renewals](docs/preview.png)

[Phone layout](docs/phone.png) · [Business Suite connections](docs/suite.md)

## Try the sample

Use Node.js 24 or later. No package installation or build step is needed. On Windows, double-click **Demo.cmd**. On any platform run `node server.mjs --demo` and open [the sample workspace](http://127.0.0.1:4401). Stop with Ctrl+C to discard all changes.

1. Find Maya Chen’s overdue lift truck evaluation. Choose **Record**, select **Needs retry**, and enter a fictional instructor and evidence ID. Save. History shows zero hours and the deadline remains on Overview.
2. Record a pass for the same assignment. Review the new renewal date and hours under **People → Transcript**. Print or save as PDF through your browser.
3. Open **Assignments**, filter by **Due soon**, and choose **CSV**. Exports include only the filtered rows. Open **Record → Prepare Workflow task** to review a task before copying it.

## Start a private workspace

Use **Launch.cmd** or run `node server.mjs` and open [Training](http://127.0.0.1:4400). Add a person under People, a course under Courses, then select **Assign training**. One assignment covers all renewals for that learner and course. Use the learner ID to distinguish people with the same name.

This first release is intended for one coordinator on a trusted computer. It listens on IPv4 loopback. There is no application login or role separation. Other users or programs on that computer may access records while the server runs. Keep the machine, database, exports and printouts private. Do not expose the service to a network.

- **Storage** — SQLite in `~/Business Suite Data/Training/training.sqlite`. Set `TRAINING_HOME` to a private absolute directory to use a different location. Set `TRAINING_PORT` to change the port.
- **Backup** — Stop the server, copy the entire data directory to protected storage and restart. Test recovery against a separate copy using TRAINING_HOME. Check a known transcript and renewal date before relying on the copy. CSV exports cannot restore the database.
- **Record limits** — Enter assessments chronologically for each assignment. Verify entries before saving. There is no editing, deletion or correction workflow in this release. Keep source documents separately and enter only their reference IDs.
- **Dates** — The server uses its local calendar. Refresh after midnight or after changes in another tab. Overdue means before today. Due soon includes today through day 30. Assigned means an initial deadline is farther away. Current means a pass with no renewal or a renewal beyond day 30.
- **Credits** — Passing adds the recorded hours to the assessment calendar year. A renewal is calculated in calendar days from that pass. Zero days means one-time training. A retry leaves the prior deadline and any previous pass in place. The app does not determine legal eligibility, revoke qualifications or grant accreditation.

## Development

Run `node --test` with Node 24 or later. The tests use disposable SQLite stores and a temporary loopback port. The server serves only the files listed in server.mjs. The data model and write transactions live in store.mjs. The browser and tests share the date, status, credit and export functions in public/domain.js.
