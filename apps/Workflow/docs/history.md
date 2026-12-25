# How Workflow got here

Workflow was built in December 2026, when the other apps had already learned to share their records. This page keeps the steps and the reasons, so that nobody has to guess them later.

## The steps

| When | What changed for the people who use it | Where to look |
| --- | --- | --- |
| December 22 | A first work queue for one business, with order traces, owners and notes | [First commits](https://github.com/bartytime4life/Workflow/commit/9be352d) |
| December 22 | The app you see today replaced it. Tasks come from the records, belong to a duty and finish with proof | [Pull request 1](https://github.com/bartytime4life/Workflow/pull/1) |
| December 22 | Forgotten bookings from Sales, customer returns, billing checks and **Export CSV**. The Operations checks now run inside Workflow | [Pull request 2](https://github.com/bartytime4life/Workflow/pull/2) |
| December 22 | **Mark blocked**, with the reason next to it | [Pull request 3](https://github.com/bartytime4life/Workflow/pull/3) |
| December 22 | Payments from Ledger show up in **Order progress** | [Pull request 4](https://github.com/bartytime4life/Workflow/pull/4) |
| December 22 | Partial deliveries count correctly, and people keep their tasks while an app’s files are missing | [Pull request 5](https://github.com/bartytime4life/Workflow/pull/5) |
| December 22 and 23 | On Windows, a daily backup sets itself up, and Node.js and Python are fetched if they are missing | [Backup](https://github.com/bartytime4life/Workflow/commit/92e99e2) · [Python](https://github.com/bartytime4life/Workflow/commit/886b2f2) · [Node.js](https://github.com/bartytime4life/Workflow/commit/6c58b7e) |
| December 23 | Updates wait until nobody is in the middle of something, and unsaved text survives them | [Restarts](https://github.com/bartytime4life/Workflow/commit/fe1c51c) · [Drafts](https://github.com/bartytime4life/Workflow/commit/225356d) |
| December 23 | Voided bills and payments are checked | [Pull request 6](https://github.com/bartytime4life/Workflow/pull/6) |
| December 23 | A **Calendar** of the whole team’s week. These guides, the help inside the app and the wiki. Links from web mail open the page, and the shortcut works while Workflow is already running | [Pull request 7](https://github.com/bartytime4life/Workflow/pull/7) |
| December 23 | An example to click through without installing anything: [the missing wheels](late-delivery.html) | [Pull request 8](https://github.com/bartytime4life/Workflow/pull/8) |
| December 24 | **Ask Qwen**, an optional assistant that runs on your own computer | [Pull request 10](https://github.com/bartytime4life/Workflow/pull/10) |
| December 24 | Reports that Operations saved with extra evidence count as current, and every app of the suite can be tried from one download | [Pull request 9](https://github.com/bartytime4life/Workflow/pull/9) · [Pull request 11](https://github.com/bartytime4life/Workflow/pull/11) |
| December 24 | Damaged goods, vendor credits and tasks that repeat. Needed parts appear two weeks before an order has to go out, not months ahead | [Pull request 12](https://github.com/bartytime4life/Workflow/pull/12) |
| December 24 | The guides and the help cover Maintenance, Compliance & Safety and Training, the shortcut that connects the apps, and the assistant. On a phone, its button no longer hides the last task | [Pull request 13](https://github.com/bartytime4life/Workflow/pull/13) · [Pull request 15](https://github.com/bartytime4life/Workflow/pull/15) |
| December 25 | **Paperwork**: review sheets, templates and signatures, with optional email and outside signing | [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A) |

## The decisions behind it

### Read everything, write nothing

Each app owns its records. A second program that also changes them would sooner or later disagree with the first. So Workflow only reads, and every correction happens in the app where the record lives.

### Finish with proof

People forget to tick boxes, and they tick them too early. Workflow closes a task when the records show that the step is done. That is also why a closed task comes back when its facts change.

### Ask a person when nobody shares the fact

Ledger keeps customer invoices private, for good reason. Workflow could guess that an invoice exists, but a wrong guess would cost money. It asks someone to confirm it instead. Later that month Ledger began to answer one question itself, for each shipment: does it still need an invoice? Workflow uses that answer when it is there.

### An outage must not look like a finished day

If an app’s files are missing or damaged, an empty list would be the most dangerous thing to show. So its tasks stay, are marked **Cannot be checked now** and cannot be closed until the files are back.

### Duties instead of departments

The first queue sorted work by department. In a small business one person often covers three of them. A duty says exactly which step someone looks after, and one person can have as many as needed.

### An approval is never assumed

The shared files show how many people have reviewed an order, but not how many reviews it needs. Workflow shows the count and leaves the decision to Purchasing.

### Old business stays in the past

The day you connect a company with years of history, nobody wants to confirm every old invoice. Billing tasks begin 30 days before that day.

### The same answer everywhere

Workflow and Operations look at the same records, so they must not disagree. Workflow uses [unchanged copies](operations.md) of the checks from Operations, and a test compares them.

### As few parts as possible

One program, one database file and no packages. There is less to update and less that can break, and a small business can keep it running for years.

## If you used the first queue

It kept its records in a hidden folder in your user folder, with a name ending in `-workflow`. Today’s Workflow uses `.workflow` and does not import the old one. It refuses to open files of a different kind, so nothing gets overwritten by accident.

Keep the old folder if you may need its notes. It holds a standard SQLite file. Everything that came from the other apps appears in the new list by itself.

**Next:** [how it works today](how-it-works.md), or [work on the code](development.md).
