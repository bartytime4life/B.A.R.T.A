# Architecture

B.A.R.T.A is a set of separate programs on one computer. Each one is a small web server with its own records, and you use it in a browser. Nothing needs a cloud account.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/architecture-dark.svg">
  <img alt="How B.A.R.T.A is built. Browsers reach each app on the same computer. Each app has its own server and its own database. Four apps publish files to a shared folder that others read. Ollama is optional and local. Central makes backups, and updates come from GitHub releases." src="images/graphics/architecture-light.svg" width="100%">
</picture>

## The parts

| Part | What it is | Where |
| --- | --- | --- |
| **Launcher** | A page that starts, opens and stops the apps. It also holds two workspaces, IT Helpdesk and Marketing & Advertising | [`front-door/`](../front-door/README.md) |
| **Thirteen apps** | One program for each job, with its own port, records and rules | [`apps/`](../apps) |
| **Central Storage Backup** | The Windows program that installs, updates and backs up the rest. Counted with the apps, it makes fourteen | [`apps/Business-Central-storage-Backup`](../apps/Business-Central-storage-Backup/README.md) |
| **Shared site folder** | Files that four apps publish and others read. [How it works](data-sharing.md) | A folder you choose |
| **Release tools** | Build one tested package for the whole suite. [How it works](releases.md) | [`release/`](../release) |

## Every app at a glance

"Sample port" is where the made-up data opens. "Own port" is for your own records. The two can run side by side.

| App | Folder in `apps/` | Runs on | Own port | Sample port | Records |
| --- | --- | --- | ---: | ---: | --- |
| Launcher | `../front-door` | Node.js 24 | 4300 | 4301 | SQLite, one file for each workspace |
| Sales | `Sales` | Node.js 24 | 4360 | 4361 | SQLite |
| Production Demand Desk | `production-demand-desk` | Node.js 24 | 4387 | 4386 | SQLite |
| Purchasing Manager | `purchasing-manager` | Node.js 24 | 4320 | 4321 | SQLite |
| Shipping & Receiving | `bartytime4life-Shipping---Receiving` | Node.js 24 | 4340 | 4341 | SQLite |
| Accounting | `Accounting` | Python 3.11 or newer | 8766 | 8770 | SQLite, one file for each company |
| Product Support | `product-line-customer-support-` | Node.js 24 | 4440 | 4441 | SQLite |
| Workflow | `Workflow` | Node.js 24 | 4370 | 4371 | SQLite |
| Operations | `Operations` | Node.js 24 | 4350 | 4351 | None. It reads the shared folder |
| Maintenance | `Maintenance` | Node.js 24 | 4388 | 4389 | SQLite, or MySQL when hosted |
| Compliance & Safety | `compliance-safety` | Node.js 24 | 4410 | 4411 | SQLite |
| Continuing Education & Training | `Continuing-Education-Training` | Node.js 24 | 4400 | 4401 | SQLite |
| Payroll | `Payroll` | Node.js 24 | 4420 | 4421 | SQLite |
| Employee Portal | `Employee-portal` | Node.js 24 | 4430 | 4431 | SQLite, plus uploaded files |
| Central Storage Backup | `Business-Central-storage-Backup` | Python, on Windows | None | None | ZIP files |

Accounting also has a single-user edition without sign-in, at port 8765. It can't join the shared folder. On screen, Accounting calls itself **Ledger**.

The launcher keeps the same list in one file, [`front-door/lib/catalog.mjs`](../front-door/lib/catalog.mjs).

## Choices that shape everything

- **One app, one job, one set of records.** No app opens another app's database. If one stops, the others keep going.
- **Almost nothing to install.** The Node.js apps use what Node.js already contains, including its SQLite. The one exception is Maintenance, which carries a MySQL driver for its hosted edition. Accounting needs two Python packages, `reportlab` and `waitress`.
- **No build step.** The browser gets plain JavaScript, HTML and CSS. What you read in the repository is what runs.
- **History is added, not edited.** Orders, books, training results and approvals keep earlier versions.
- **Every app has a sample mode** with made-up records. It never touches real ones.
- **The same small files everywhere.** The **All apps** menu is one set of files copied into every app, and a test compares the copies.

## How a page gets its data

```mermaid
sequenceDiagram
    actor You
    participant B as Browser
    participant A as One app
    participant D as Its database
    participant S as Shared folder
    You->>B: Open an order
    B->>A: Request at 127.0.0.1, with your sign-in
    A->>A: Check the address, the sign-in and the role
    A->>D: Read its own record
    A->>S: Read what other apps published
    S-->>A: Files, checked by fingerprint
    A-->>B: The page
    You->>B: Save a change
    B->>A: The change
    A->>D: Write the change and its history together
    opt The app publishes this kind of record
        A->>S: Add a new numbered file
    end
```

## Where the code is

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/code-chart-dark.svg">
  <img alt="Size of each app. Horizontal bars with lines of program code in each app, without tests, guides and pictures. The same numbers are in a table below the picture." src="images/graphics/code-chart-light.svg" width="100%">
</picture>

<details>
<summary>The same numbers as a table</summary>

| Part | Lines of code |
| --- | ---: |
| Purchasing | 39,657 |
| Workflow | 22,034 |
| Accounting | 15,700 |
| Demand Desk | 9,581 |
| Shipping | 7,336 |
| Operations | 7,116 |
| Central Backup | 6,611 |
| Sales | 5,949 |
| Employee Portal | 4,330 |
| Training | 4,089 |
| Maintenance | 3,672 |
| Product Support | 3,332 |
| Safety | 3,191 |
| Payroll | 3,151 |
| Launcher | 1,466 |
| **Total** | **137,215** |

Counted at commit [`b301d107`](https://github.com/bartytime4life/B.A.R.T.A/tree/b301d107cb68cbe06e0ee6de711368a901893f55) on December 29, 2026, in `.mjs`, `.cjs`, `.js`, `.py`, `.ps1`, `.cmd`, `.sh`, `.html` and `.css` files. Tests, guides, demos and pictures are left out. Files that several apps share are counted in each.
</details>

**Next:** [how the apps share data](data-sharing.md) or [security and sign-in](security.md).
