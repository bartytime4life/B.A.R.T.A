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

Issue one BR-6205 bearing to the order. The parts cost rises by $18.50 and stock drops from three to two.

### 3. Hand off the shortage

Open Parts and compare the two remaining bearings with the minimum of four. Prepare a review and inspect the draft under Business apps.

## Try it with your team

Choose one machine and one stocked part. Ask a technician to record a job, then have the buyer reconcile the stock count and the supervisor check the cost in History.

> This example isolates parts cost. Record labor and downtime separately. Preparing a purchasing review places no order.

[Setup and data handling](../README.md#try-a-shift) · [Explore the other suite demos](https://github.com/bartytime4life/Business-Central-storage-Backup/blob/main/docs/tour.md#try-the-other-teams-demos)
