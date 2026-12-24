# Development

Workflow is plain Node.js 24. There is no build step, no framework and nothing to install.

```sh
git clone https://github.com/bartytime4life/Workflow.git
cd Workflow
node server.mjs --demo     # the sample, on http://127.0.0.1:4371/
npm run check              # syntax and unit tests, no network needed
```

> [!WARNING]
> A change on `main` reaches users. The Windows suite collects the newest `main` of every app as soon as its checks have passed, and installed computers update themselves within minutes. Work on a branch and merge only when all checks are green.

**On this page:** [Where things are](#where-things-are) · [Files that belong to others](#files-that-belong-to-others) · [Tests](#tests) · [Add a task rule](#add-a-task-rule) · [Pictures and screenshots](#pictures-and-screenshots) · [The guides and the wiki](#the-guides-and-the-wiki) · [House rules](#house-rules)

## Where things are

```text
server.mjs          the web server, its routes and the 5-minute check
local-qwen.cjs      passes a question to the assistant on this computer
lib/
  config.mjs        reads the settings and refuses unsafe ones
  storage.mjs       opens the database, for one process only
  accounts.mjs      accounts, passwords and sign-ins
  steps.mjs         the task rules
  payables.mjs      the rules for vendor bills
  integration.mjs   adds bookings, returns, damaged files and Operations findings
  board.mjs         stores tasks and everything people do with them
  source.mjs        puts the records, the report and the Sales export together
  project.mjs       follows a sale through all its records
  sales.mjs         reads the optional Sales export
  report.mjs        reads the optional saved Operations report
  demo.mjs          the sample company
  training-checks.mjs  separate lists in memory for Training’s own test
src/                the reader and the checks, copied from Operations
public/             the page, its styles and the help
docs/               these guides, the pictures and the shared contract
scripts/            browser tests, cross-app tests, pictures and the wiki
test/               unit tests and recorded files from the real apps
```

### From files to a page

1. `src/reader.mjs` checks the shared folder and returns a snapshot.
2. `src/report.mjs` runs the Operations checks on it.
3. `lib/steps.mjs` and `lib/integration.mjs` turn both into steps. Each step has a key that stays the same while the same record needs the same action, and a `basis` with the facts behind it.
4. `lib/board.mjs` compares the steps with the stored tasks. It adds, updates, finishes or reopens them, and writes the history.
5. `server.mjs` sends the result to `public/app.js`, which draws it.

Steps 1 to 3 change nothing, so they are easy to test with a made-up snapshot.

## Files that belong to others

Some files are copies that must stay identical. Change them where they come from, or the next update overwrites your work.

| Files | Come from | How to update |
| --- | --- | --- |
| `src/` and `docs/alignment/` | [Operations](https://github.com/bartytime4life/Operations) | [Bundled Operations checks](operations.md) |
| `CentralStorage.zip`, `disk-drafts.js`, `suite-drafts.cjs`, `suite-restart.cjs`, `restart-client.js`, `Install-Backup.ps1`, `install-backup.cjs`, `Ensure-Node.ps1`, `Ensure-Python.ps1`, `Install.cmd`, `lib/central-backup.mjs` | [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) | Change them there. It rolls them out to every app |
| `local-qwen.cjs`, `public/qwen.js` and `public/qwen.css` | Seven apps of the suite have a copy | Only the words about Workflow differ. Change all of them in the same round |
| `BUSINESS-SUITE.md` | The same text is in nine repositories | Change it in all of them |

Other repositories rely on these. Keep them stable, or change the others in the same round:

- Workflow’s settings and its API. Maintenance, Compliance & Safety, and Training send their tasks through it, and tests in Sales and Maintenance start a Workflow of their own.
- The path `docs/setup.md`, which the guides of the other apps link to.
- `docs/late-delivery.html`, `docs/workflow-brief.pdf` and `docs/screens/my-work.webp`. They go into the [customer demo kit](https://github.com/bartytime4life/Business-Central-storage-Backup/blob/main/suite/README.md#customer-demo-kit) under these names.

[BUSINESS-SUITE.md](../BUSINESS-SUITE.md) says which repository owns what, and [AGENTS.md](../AGENTS.md) has the ground rules for coding assistants.

## Tests

| Command | What it proves | Needs |
| --- | --- | --- |
| `npm run check` | Rules, accounts, storage, damaged files, settings, guides and wiki links | Nothing |
| `npm run test:layouts` | Every page of the sample and the help fit on five screen widths, from a small phone to a desktop, without errors | Playwright |
| `npm run test:team` | A manager gives a task to a buyer, who adds a note on a phone that a read-only colleague can see | Playwright |
| `npm run test:operations -- <folder>` | `src/` matches Operations, and both give the same answers | A copy of Operations |
| `npm run test:dock -- <folder>` | Returns, a held pickup and a canceled vendor return from the real dock app lead to the right task | The other apps |
| `npm run test:purchasing -- <folder>` | An order in the real Purchasing Manager goes through two reviews, issue and a partial receipt until nothing is left to do | The other apps |
| `npm run test:purchase-cycle -- <folder>` | One purchase, step by step, through a running Workflow and the real Purchasing Manager and Operations | The other apps |
| `npm run test:suite -- <folder>` | One order through Sales, Demand Desk, Purchasing, Shipping, Ledger and Operations, followed by one task list | The other apps |

The browser tests use a tool that is not part of the app:

```sh
npm install --no-save --ignore-scripts playwright@1.56.0
npx playwright install chromium
```

For the cross-app tests, `<folder>` holds a copy of each app. [The checks on GitHub](../.github/workflows/checks.yml) list the exact versions. Set `CENTRAL_BACKUP_ON_START=0` on a Windows computer with real data, so that a test never starts a real backup.

GitHub runs everything in this table on each pull request, and the unit tests on both Linux and Windows.

## Add a task rule

1. Describe the rule in one sentence: when it appears, who does it, when it is due and which record proves that it is done. If no app shares that proof, the rule needs `confirm`.
2. Add it to `kinds` in `lib/steps.mjs`, then add the condition that creates it.
3. Give it a `key` that does not change while the work is the same, and a `basis` that changes when the facts do.
4. Test four cases: it appears, it disappears with proof, it stays when the files are missing, and it comes back when the facts change.
5. Describe it in [what creates a task](tasks.md). A test fails if a rule is missing there.

## Pictures and screenshots

The pictures are drawn by code from the same sample that people can try, so their numbers are never invented.

```sh
npm install --no-save --ignore-scripts opentype.js@2.0.2 @fontsource/inter@5.3.2 playwright@1.56.0
npm run art            # diagrams and charts in docs/art, light and dark
npm run screens        # screenshots in docs/screens, from the running app
npm run walkthrough    # the short film in docs/screens, also from the running app
npm run brief          # the one-page PDF, made from the pictures above
```

- `scripts/art/diagrams.mjs` holds the diagrams, `scripts/art/charts.mjs` the charts and `scripts/art/kit.mjs` the colors and shapes.
- `scripts/art/stage.mjs` starts the sample company for the screenshots and the film, with a fixed date and a made-up team.
- Text is stored as outlines, so the pictures look the same everywhere and load no fonts.
- Look at every changed picture in light **and** dark mode before you commit it.
- `docs/art/social-preview.jpg` is the picture shown when somebody shares a link. GitHub takes it only by hand, under **Settings > General > Social preview**.

## The guides and the wiki

Everything is written once, in `docs/`. The [wiki](https://github.com/bartytime4life/Workflow/wiki) is made from it. Do not edit wiki pages, because the next change replaces them.

```sh
npm run wiki       # builds the pages in dist/wiki and checks every link
```

After a merge to `main` that changes the guides, [an action](../.github/workflows/wiki.yml) publishes the wiki by itself. GitHub creates the wiki’s storage only when somebody saves a first page by hand, so do that once in a new copy of the repository.

To publish without waiting for GitHub:

```sh
git clone https://github.com/bartytime4life/Workflow.wiki.git ../Workflow.wiki
node scripts/wiki.mjs ../Workflow.wiki
cd ../Workflow.wiki
git add -A && git commit -m "Update from docs" && git push
```

The help inside the app is `public/help.html`. It also opens from disk with **Help.cmd**, so it uses no script and no outside files.

## House rules

- **Sentences that anyone understands.** The page and the guides are for people who run a workshop. Say what happened and what to do next.
- **Never invent.** If the records do not say it, Workflow does not either.
- **Never write to another app.** Not even to fix something.
- **Only fictional data** in tests, pictures and issues.
- **No new packages** without a very good reason.
- **Small file names.** Avoid `:`, `?` and names such as `aux` or `con`, and do not add `.pem`, `.key`, `.exe`, `.log` or database files. The Windows installer refuses them.

There is no license file in this repository yet. Ask [Barta AI Solutions](https://bartaaisolutions.com) before you reuse the code elsewhere.

**Next:** [bundled Operations checks](operations.md).
