# Timeline

The suite began on the evening of December 21, 2026, as one planning app. Four days later it was fourteen apps in one repository, updating from their first shared release.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/timeline-dark.svg">
  <img alt="How the suite was built, December 21 to 30, 2026. Ten days with their commit counts and milestones, from the first planner to a build that waited as a draft." src="images/graphics/timeline-light.svg" width="100%">
</picture>

<details>
<summary>The commits as a table</summary>

| Day | Commits | What happened |
| --- | ---: | --- |
| Dec 21 | 7 | **The first two apps.** Production Demand Desk starts in the evening, and Purchasing Manager later the same night. |
| Dec 22 | 381 | **Six more in one day.** Accounting, Shipping, Operations, Sales, Workflow and Central Storage Backup begin. |
| Dec 23 | 268 | **One order through seven apps.** A made-up order goes from quote to invoice. Safety, Training and Maintenance begin. |
| Dec 24 | 426 | **Payroll, portal, support and one front door.** The launcher arrives, the suite takes the name B.A.R.T.A, and releases become drafts. |
| Dec 25 | 94 | **The move to one repository.** Builds 65, 76 and 91 are published, and PCs update from here. Ask AI, IT Helpdesk and Marketing & Advertising arrive. |
| Dec 26 | 22 | **Every app installs and recovers in tests.** A Windows check on each app change installs the suite, backs it up and recovers it. |
| Dec 27 | 52 | **Planning tools for Workflow.** Executive Command Center, recovery plans and Business Time Machine. The old repositories are no longer needed. |
| Dec 28 | 44 | **Builds 199 and 212.** Both are published. Fixes follow for Payroll after a clock change, and for going back a Workflow version. |
| Dec 29 | 56 | **Switch to B.A.R.T.A, and new documents.** A guide brings lists and opening balances in from other software. The records backup runs on Linux too. The wiki opens. |
| Dec 30 | 47 | **A made-up business from first order to payday.** Its books balance. Build 322 waited as a draft that day, and Build 212 was still the published one. |

Counted on `main` at [`1a9bbf93`](https://github.com/bartytime4life/B.A.R.T.A/tree/1a9bbf938dc25bb093b8d98804e6c28c38e19c13), by the date each commit was written, in Chicago time. 904 of the 1,392 are not merges. The count includes the history of the fourteen older repositories.
</details>

## In chapters

### December 21 to 23: apps that pass an order along

Production Demand Desk and Purchasing Manager came first. Accounting, Shipping & Receiving, Operations, Sales, Workflow and Central Storage Backup followed within a day. Six of them agreed on [one contract for sharing records](data-sharing.md). On December 23, one made-up order went from quote to invoice through the seven connected apps.

### December 23 and 24: people, plant and one front door

Compliance & Safety, Training and Maintenance came next, then Payroll, Employee Portal and Product Support. A launcher tied them together ([pull request 4](https://github.com/bartytime4life/B.A.R.T.A/pull/4)). It was first called Mainspring, and became B.A.R.T.A the same day ([25](https://github.com/bartytime4life/B.A.R.T.A/pull/25)). Releases became drafts that the owner approves ([19](https://github.com/bartytime4life/B.A.R.T.A/pull/19)).

### December 25: the move

Updates moved from the older repositories to this one with Builds 65 and 76. [How the move went](switch-over.md). The same day brought Ask AI and Paperwork ([53](https://github.com/bartytime4life/B.A.R.T.A/pull/53)), the All apps menu ([54](https://github.com/bartytime4life/B.A.R.T.A/pull/54)), and IT Helpdesk and Marketing & Advertising ([58](https://github.com/bartytime4life/B.A.R.T.A/pull/58)).

### December 26 to 28: proof and planning

Every change to an app now installs, backs up and recovers the suite on Windows ([70](https://github.com/bartytime4life/B.A.R.T.A/pull/70)). Workflow gained planning tools step by step: a Decision Center ([74](https://github.com/bartytime4life/B.A.R.T.A/pull/74)), Facility twin ([75](https://github.com/bartytime4life/B.A.R.T.A/pull/75)), Operations Pulse ([76](https://github.com/bartytime4life/B.A.R.T.A/pull/76)), the Executive Command Center ([80](https://github.com/bartytime4life/B.A.R.T.A/pull/80)) and a Business Time Machine ([83](https://github.com/bartytime4life/B.A.R.T.A/pull/83)). They work on sample data or on numbers a manager enters. Builds 199 and 212 went out on December 28.

### December 28 to 30: moving in

Payroll keeps working after the computer's clock was wrong, and Workflow can go back a version ([110](https://github.com/bartytime4life/B.A.R.T.A/pull/110)). The records backup also runs on Linux ([111](https://github.com/bartytime4life/B.A.R.T.A/pull/111)). The documentation was rebuilt, and the [wiki](https://github.com/bartytime4life/B.A.R.T.A/wiki) opened ([113](https://github.com/bartytime4life/B.A.R.T.A/pull/113)).

[Switch to B.A.R.T.A](../wiki/Switch-to-BARTA.md) began with QuickBooks and spreadsheets ([149](https://github.com/bartytime4life/B.A.R.T.A/pull/149)), and then learned to bring customers into Sales, and machines, spare parts and inspections into their own apps ([182](https://github.com/bartytime4life/B.A.R.T.A/pull/182), [183](https://github.com/bartytime4life/B.A.R.T.A/pull/183), [184](https://github.com/bartytime4life/B.A.R.T.A/pull/184)). Accounting can follow a figure back to its entries ([155](https://github.com/bartytime4life/B.A.R.T.A/pull/155), [181](https://github.com/bartytime4life/B.A.R.T.A/pull/181)). On December 30 a made-up business went through the whole suite, from its old lists to a payday. On December 30, none of this was in a published build yet. The [release page](https://github.com/bartytime4life/B.A.R.T.A/releases) shows the newest one.

### December 31 to January 2: a month on made-up books, then Build 401

Accounting gained **Make payday**, a page that shows whether the bank covers the next payroll ([196](https://github.com/bartytime4life/B.A.R.T.A/pull/196)). On January 1 a made-up business was walked through a whole month twice, from moving in to restoring a backup on an empty machine. What broke was fixed the same day: builds take their parts out of stock in one step, a product bought to sell again can be ordered and shipped, Accounting prepares a cost of goods entry for a person to post, Payroll imports amounts from earlier in the year, and the backup says when a linked file is missing ([202](https://github.com/bartytime4life/B.A.R.T.A/pull/202), [215](https://github.com/bartytime4life/B.A.R.T.A/pull/215), [216](https://github.com/bartytime4life/B.A.R.T.A/pull/216), [217](https://github.com/bartytime4life/B.A.R.T.A/pull/217), [218](https://github.com/bartytime4life/B.A.R.T.A/pull/218)). [Build 401](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-401-1-79d8d2926c) was published on January 2, 2027, and carries everything above.

## In numbers, up to December 30, 2026

| | |
| --- | ---: |
| Commits, with the older repositories' history | 1,392 |
| Pull requests merged here | 150 |
| Pull requests closed in the fourteen older repositories, as counted on December 25 | 356 |
| Published builds from this repository | 5 |
| Automated tests in the apps and the launcher | 1,683 |
| Lines of program code, without tests | about 142,000 |

**For one app's own history,** see [Sales](../apps/Sales/docs/history.md), [Demand Desk](../apps/production-demand-desk/docs/history.md), [Workflow](../apps/Workflow/docs/history.md) or [Operations](../apps/Operations/docs/history.md). Some of their links point to pull requests in repositories that no longer exist.
