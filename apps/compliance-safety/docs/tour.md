[Compliance & Safety](../README.md) / Customer tour

# Who owns the next inspection?

Maya owns inspection CS-0002. It was due May 11 and repeats every 30 days after closure. Follow the sample record to see why neither a progress note nor a finished checklist closes it.

**[Try the interactive example](demo.html)** · [Print the overview](brief.pdf) · [See the phone layout](mobile.png)

Choose **Download raw file** on the example page and open the saved HTML in your browser. Use the buttons or arrow keys on the slider to compare outcomes. The offline example uses fixed dates. The full sample app sets dates relative to the day you start it.

## Follow along in the app

With Node.js 24 or newer, run **Demo.cmd** on Windows or use `node server.mjs --demo` in the project folder. Open [the local sample](http://127.0.0.1:4411/). Use fictional records. Stop the server with Ctrl+C to discard the sample changes.

![Compliance & Safety desktop view using the built-in fictional records](workspace.png)

### 1. Find the owner

Choose Overdue and open Press guard inspection. Check the press shop location, reference PR-01 and owner Maya Chen.

### 2. See the difference a note makes

Add a fictional progress note. The activity log keeps the update while the inspection remains open.

### 3. Check the next date

Answer the last checklist item and choose **Save checklist**. Close the sample record with a note identifying the evidence. Follow the related record to confirm a new due date 30 days after closure.

### 4. Check an injury

Open Injury log and choose the hand injury. It shows the deadline for telling OSHA and the action that has to close first.

![Injury log using the built-in fictional records](injuries.png)

### 5. Find the training gaps

Open Training. Ben Foster has no hazard communication record, and Priya Nair's lockout training has expired.

![Training table using the built-in fictional records](training.png)

## Try it with your team

Choose a recurring administrative review. Ask one operator to locate the owner, explain the last change and find the next date without opening a spreadsheet.

> The register records follow-up. A closed entry alone cannot establish compliance. The sample has no sign-in. Use fictional, non-sensitive data for the demo.

[Install it](install.md) · [Who can see what](security.md) · [All guides](README.md) · [Explore the other suite demos](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/tour.md#try-the-other-teams-demos)
