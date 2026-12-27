# How Workflow works

Workflow does three things, over and over: it **reads** what the other apps have shared, **works out** what has to happen next, and **shows** it to the people who can do it. It never writes anything back.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/journey-dark.svg">
  <img src="art/journey-light.svg" width="100%" alt="An order travels from Sales to Demand Desk to Shipping. If parts are missing it takes a second line through a purchase request, an order, a dock arrival, a receipt, a vendor bill and a payment. Workflow raises a task for the right person at each stop.">
</picture></p>

**On this page:** [What it reads](#what-it-reads) · [How it knows the files are right](#how-it-knows-the-files-are-right) · [When it looks](#when-it-looks) · [From a record to a task](#from-a-record-to-a-task) · [How a task ends](#how-a-task-ends) · [What it stores](#what-it-stores) · [Questions people ask](#questions-people-ask)

## What it reads

Each app publishes its own records into the shared site folder. Workflow reads four of these outboxes.

| Outbox | Published by | What Workflow uses |
| --- | --- | --- |
| `outbox/desk` | Production Demand Desk | Sales (`DS-`), the parts each one needs (`MR-`), counted returns, and the Sales order number (`SO-`) |
| `outbox/purchasing` | Purchasing Manager | Purchase requests (`PR-`), orders (`PO-`), receipts (`GR-`) and vendor names |
| `outbox/shipping` | Shipping & Receiving | Arrivals (`AV-`) and shipments (`SH-`) |
| `outbox/ledger` | Ledger | Vendor bills for shared orders (`VI-`), payments (`PAY-`), and customer names if you share them |

Sales keeps a short list of confirmed orders that wait to be sent in `sales/waiting.json`. It names no customer, product or price.

Workflow can also read two extras: a report saved by Operations in `reconcile`, and, for an older Sales, [an order list exported from Sales](setup.md#add-a-sales-export).

Maintenance, Compliance & Safety, and Training work differently. They publish no files and [send their tasks to Workflow](suite.md#tasks-from-other-apps) themselves.

Workflow never opens another app’s database. It sees only what that app chose to publish.

## How it knows the files are right

A to-do list is only useful if you can trust it, so Workflow checks everything before it uses it.

1. **Nothing is ever edited.** Records are added in numbered files, one batch after another. A correction is a new version in a later file.
2. **Every file is listed.** Each outbox has a `manifest.json` with the name, size and SHA-256 fingerprint of every file. If one is missing, added, out of order or changed by a single character, Workflow notices.
3. **All or nothing.** If one file in an outbox fails, Workflow uses nothing from that app and says so. The other apps carry on.
4. **It belongs to this business.** Every record carries the site’s ID. Records from another site are refused.
5. **Records are matched by number, never by name.** Two vendors with similar names cannot be mixed up.

The exact format is written down in [the shared contract](alignment/README.md), which all the apps follow.

## When it looks

| When | What happens |
| --- | --- |
| Every 5 minutes | Workflow reads the shared files in the background, even if nobody has it open. The history then shows when things really changed |
| Someone opens or changes a page | It reads them again, unless it did so in the last few seconds |
| Someone selects **Refresh** | It reads them right away |
| Someone changes a task that came from a record | It reads them first, so nobody closes a task that has just changed |
| Every minute | An open page updates itself, except while someone is typing |

## From a record to a task

Take purchase order `PO-4002`. It was due on December 18, 12 wheels are missing, and nothing at the dock explains the gap.

1. **A rule matches.** An issued order is past its date and units are still missing. That is [one of the rules](tasks.md).
2. **The task gets a home.** Late deliveries belong to the Buyer. Anyone with that duty sees it under **My work**.
3. **It gets a date and a priority.** The order’s own due date, and high priority.
4. **It gets its story.** Workflow follows the numbers back: the order names a request, the request names a need, the need names the sale. That is how a late wheel shows up on the bike order it is holding up.
5. **It keeps its identity.** Tomorrow the same order is still the same task, with the same owner, notes and history. If the vendor sends five wheels, the task changes from 12 to 7. You do not get a second one.

## How a task ends

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="art/life-dark.svg">
  <img src="art/life-light.svg" width="100%" alt="A record changes, a task appears, someone takes it, the work is done in the app that owns the record, and the task finishes itself. A task can also be blocked, impossible to check for now, waiting for a person to confirm it, or come back after someone closed it.">
</picture></p>

**With proof.** A task finishes when current, verified records show that the step is done. A record that has only disappeared proves nothing, so its task stays.

**By a person.** Some facts are never shared, such as customer credits. Those tasks wait for **Mark done**.

**With a reason.** A person can close a task that does not apply. Workflow remembers the facts that were true at that moment. If a quantity, a date or an amount changes later, the task comes back.

**Never by accident.** If an app’s files are missing or damaged, its tasks stay on the list, say **Cannot be checked now** and cannot be closed.

## What it stores

Everything Workflow owns is in one file, `workflow.sqlite`, in the folder `.workflow` in your user folder.

| Part | Holds |
| --- | --- |
| Accounts | Usernames, access, duties, and passwords in a form that cannot be read back |
| Tasks | Title, advice, duty, due date, linked record numbers, who has it and its state |
| History | Who did what and when, with notes and reasons |
| Settings | The site this Workflow belongs to and the date it was connected |

Quantities, vendor names and customer names can appear in a task’s text, because they come from the records the other apps share. Prices appear only in tasks about a bill or a payment.

Only one copy of Workflow can use this file at a time, so nobody works on two different lists. If you open the shortcut while it is running, you just get the page.

## What it is made of

| Part | What it is |
| --- | --- |
| Server | One Node.js program with no installed packages |
| Page | Plain HTML, CSS and JavaScript, with no framework and nothing loaded from the internet |
| Database | SQLite, built into Node.js |
| Checks | The same modules as the [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations) app, [copied and tested against it](operations.md) |

Fewer parts means less to update, less to break and less to explain to whoever looks after it next.

## Questions people ask

### What if two people take the same task?

The first one gets it. The second one is told that the task has changed, and sees the first person’s name on it.

### What if the records change while I am writing?

Your text stays. Workflow tells you that the task changed and shows the new version, so you can decide again.

### What if the computer is off?

The page does not open. Nothing is lost. When it starts again, Workflow reads what the other apps published in the meantime.

### What if I restore an old backup?

Workflow reads the current records and brings the list up to date. Notes and hand-overs made after the backup are gone. [Restore the shared folder and Workflow together](backup-and-updates.md#restore-a-backup).

### Does it use artificial intelligence?

Not to find or finish tasks. Every task comes from [a written rule](tasks.md) that gives the same answer each time. The optional assistant, [Ask Qwen](user-guide.md#ask-qwen), only works with text that somebody puts into its window. It runs on your own computer and cannot change anything.

**Next:** [the Business Suite](suite.md), or [security and privacy](security.md).
