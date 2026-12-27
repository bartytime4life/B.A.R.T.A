[Maintenance](../README.md) / Customer tour

# What did the repair cost?

Morgan opens work order WO-0001 for the hydraulic press. The plant has three sealed bearings on hand at $18.50 each. Try issuing a different quantity to the job.

**[Try the interactive example](demo.html)** · [Print the overview](brief.pdf) · [See the phone layout](compact.png)

Choose **Download raw file** on the example page and open the saved HTML in your browser. Use the buttons or arrow keys on the slider to compare outcomes. The example changes the parts count only. In the full app, you can add labor and downtime to the same work order.

## Follow along in the app

With Node.js 24 or newer, run **Demo.cmd** on Windows or use `node server.mjs --demo` in the project folder. Open [the local sample](http://127.0.0.1:4389/). Use fictional records. Stop the server with Ctrl+C to discard the sample changes.

![Maintenance desktop view using the built-in fictional records](workspace.png)

### 1. Pick the overdue job

In Overview, find the scheduled inspection for HP-01. Open WO-0001 and check the technician, priority and due date.

### 2. Trace the parts charge

Issue one BR-6205 bearing to the order. The parts cost rises by $18.50 and stock drops from three to two. Add the labor, the minutes down and a note about the repair.

![The press inspection with one bearing issued, 45 minutes down and labor filled in](images/repair.png)

### 3. Hand off the shortage

Open Parts and compare the two remaining bearings with the minimum of four. Prepare a review and inspect the draft under Business apps.

![A draft for purchasing that says two sealed bearings are available and the minimum is four](images/handoff.png)

### 4. See what it all cost

Finish a second repair and open History. Each machine shows its cost and downtime.

![The hydraulic press cost $108.50 and the vertical mill $162.90, split into labor and parts](images/repair-cost.png)

### 5. Catch the next one early

CV-02 has three rising vibration readings. The app opened a review before anyone asked.

![Readings of 3, 5 and 7 mm/s on three days extend to the limit of 10](images/vibration-trend.png)

This is a straight-line estimate from readings you type in, not a failure prediction. [How it works](how-it-works.md#the-vibration-estimate).

## Try it with your team

Choose one machine and one stocked part. Ask a technician to record a job, then have the buyer reconcile the stock count and the supervisor check the cost in History.

> This example isolates parts cost. Record labor and downtime separately. Preparing a purchasing review places no order.

[Install it](install.md) · [All guides](README.md) · [Explore the other suite demos](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/tour.md#try-the-other-teams-demos)
