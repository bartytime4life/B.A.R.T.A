# Development

Operations is plain JavaScript on Node.js 24. It has no runtime packages and no build step.

## Northline test company

Run this optional integration exercise on a workstation with trusted sibling checkouts named Sales, Production-demand-desk, Purchasing Manager, Shipping & Receiving, Accounting and Workflow. Use Node 24 and the Accounting Python environment. Update Workflow to a version that understands `sourceDigest` first. Set `TEST_COMPANY_WORKFLOW` to select a separate Workflow checkout.

```powershell
$env:TEST_COMPANY_PYTHON = (Resolve-Path '../Accounting/.venv/Scripts/python.exe').Path
node scripts/northline.mjs --create
```

The script creates a fresh `Northline-TEST-*` directory under your home folder. Use `--trial` for a fresh folder under the system temporary directory instead. Neither mode opens an existing company, changes the production launch settings or uploads files. Use the printed path to inspect your run. The temporary test accounts have randomly generated passwords that are discarded. The result is a reviewable test snapshot, with no persistent app servers or provisioned human logins.

Open **Northline.html** locally to inspect the order, both departures, purchases and payment. The 12 racks sell for $4,188. The shop receives 30 rails, uses 24 and retains $111 of stock. The $555 bill is half paid. The script records a synthetic approval separately and uses the books for the invoice flags and control balances. It checks that a one-cent change in memory raises R12. The clean scenario has no exceptions. Workflow retains review reminders for both private invoices and the remaining payment.

The `site` subfolder holds the four publishing databases, outboxes and Operations summary. The Sales and Workflow databases sit alongside it. The `export` subfolder holds only the validated outboxes and dated test controls. For a sync test, copy only that subfolder's contents into a new private test folder on Drive. Never use a production intake. Point **only the test process** at `site` and the new folder. Verify all files online and rerun the report on the same site day. Create a fresh exercise to obtain current evidence on another day. Delete only the run's own folders when retiring it.

The exercise now requires all 23 rules to have sufficient evidence. To rerun an existing exercise, run `node scripts/review-company.mjs "ABSOLUTE-COMPANY-FOLDER"` with the path printed above. The command compares the local export with the four databases in read-only mode and writes a new dated folder containing HTML, JSON and CSV. It returns exit code 2 for incomplete coverage. Keep the original evidence date. The synthetic payment approval is specific to this exercise and cannot attest to approvals in live books.

The optional `sourceDigest` fingerprints the site, report date, four feeds and events for readers such as Workflow. The full report digest also covers the additional controls, Drive status and local review results. For fulfilled sales the review can also show purchasing links from an earlier revision of a cancelled requirement. Those links are labeled as historical and do not change planning quantities.

> [!CAUTION]
> **Merging to `main` publishes to users.** The suite's release job watches `main` and offers changes to installed Windows PCs, without waiting for the tests. Work on a branch and merge only when the checks pass.

[Code map](#code-map) · [Run the tests](#run-the-tests) · [Changing the rules](#changing-the-rules) · [Changing the guides](#changing-the-guides) · [The wiki](#the-wiki) · [What reaches a client's PC](#what-reaches-a-clients-pc)

## Code map

| File | Does |
| --- | --- |
| `server.mjs` | Options, the web server and every address it answers |
| `src/reader.mjs` | Reads and verifies `site.json` and the four outboxes |
| `src/reconcile.mjs` | The 23 checks |
| `src/dispatch.mjs`, `src/returns.mjs` | What is left to ship, and returns |
| `src/sales.mjs` | Finds the lines and purchases behind a Sales order |
| `src/report.mjs` | Builds the report the page shows, from a fixed list of fields |
| `src/watch.mjs` | The daily summary |
| `src/apps.mjs` | Where the other apps of B.A.R.T.A open |
| `src/demo.mjs` | The fictional business |
| `public/` | The page, its styles and the help page |
| `docs/alignment/` | The contract shared with the other apps. Do not edit it here alone |
| `scripts/` | Sample files, browser checks, pictures, wiki and the size test |
| `test/` | Automated tests and captured files from the real apps |

`suite-drafts.cjs`, `suite-restart.cjs`, `disk-drafts.js`, `restart-client.js`, `central-backup.cjs`, `install-backup.cjs`, the `Ensure-*.ps1` scripts, `Install-Backup.ps1` and `CentralStorage.zip` are shared across the suite. Change them in [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup), not here.

## Run the tests

```sh
CENTRAL_BACKUP_ON_START=0 npm test
```

These need no packages, network or site. They include a replay of files captured from the four real apps, and checks on these guides. GitHub runs them on Windows and Ubuntu for every push.

**Browser checks** need Google Chrome:

```sh
npm ci --ignore-scripts
npm run preview
npm run test:browser
```

They walk through the sample at 1440×900, 1024×768, 768×1024, 390×844 and 320×640, and save screenshots to `dist/layouts`.

**The whole suite.** Sales has a [test](https://github.com/bartytime4life/Sales/blob/main/docs/development.md#run-the-checks) that sends one order through the real code of every app, Operations included.

**Size.** `node scripts/size.mjs` times a refresh as a site grows. [Results](verification.md#size-test)

On Windows without an installed Node.js, [use the private copy](install.md#install-operations-alone-on-windows) for these commands.

## Changing the rules

The checks follow [reconciliation.json](alignment/reconciliation.json) in the shared contract. The five `OPS` checks are local to this repository.

1. Change the code in `src` and add a test with made-up records.
2. Update [The 23 checks](checks.md) and the help page. A test compares the page with the code.
3. Update Workflow. It carries an unchanged copy of `src` and the contract, pinned to a commit in its [docs/operations.md](https://github.com/bartytime4life/Workflow/blob/main/docs/operations.md). Its own tests do not notice when that copy is old.
4. Keep `operations.report/1` compatible. Sales and Workflow read the saved summary.

**Changing the contract** means a new version and matching changes in every app. [The contract's own steps](alignment/README.md#changing-the-spec) cover that. A test here fails if a file no longer matches its checksum.

**Checking a new version of a source app:**

1. Compare the `set` value in its `docs/alignment/CHECKSUMS.json` with the one here.
2. Run it with made-up records and point Operations at a copy of its files.
3. Look at all four feed states, and open a few records to see their revisions.
4. Note the versions in [verification](verification.md).

Never use real business records in a test, an issue or a picture.

## Changing the guides

The guides in `docs` are the only copy. The wiki is built from them.

| To update | Run |
| --- | --- |
| Every picture and the [two-page brief](Operations-brief.pdf) | `npm run guide` |
| One of them, by its file name | `npm run guide -- screen-overview` or `npm run guide -- brief` |
| A preview of the wiki in `dist/wiki` | `npm run wiki` |

The pictures and the brief come from the sample business and the app's own report, so the numbers in them follow the code. Building them needs Playwright from `npm ci --ignore-scripts`, a Chrome or Chromium it can start, and `ffmpeg`. Set `GRAPHICS_BROWSER=chrome` to use the installed Chrome. Look at each changed picture, and at both pages of the brief, before you commit them.

`npm test` checks that every link, heading and picture in the guides exists, that each picture is described in words, and that the sample figures, options, columns and messages quoted here match the code. It does not follow links to other sites, so try those by hand.

**A new guide** also needs a line in [scripts/wiki.mjs](../scripts/wiki.mjs), the [README](../README.md) and the [list of guides](README.md). A test reminds you.

**Writing style.** Short sentences and everyday words. Say what a feature does today, and state its limit next to it. Use the sample business in every example.

## The wiki

The [wiki](https://github.com/bartytime4life/Operations/wiki) holds the same guides with a sidebar. The **Publish wiki** workflow rebuilds it when `docs` changes on `main`. To run it by hand, open **Actions → Publish wiki** and choose **Run workflow**.

Edit the guides here and not on the wiki, because the next update replaces those pages. Pages you add to the wiki under other names stay.

A page's address follows its title in `scripts/wiki.mjs`. Keep the titles steady, because renaming one leaves the old page behind and breaks links to it. In a fork, turn on **Wikis** under **Settings → General → Features** and save a first page before the workflow can publish.

## What reaches a client's PC

The installer and the updates carry every file on `main`, guides and pictures included, so the guides also work from an installed copy. One update holds all the suite apps and must stay under 64 MB. A test keeps the pictures here below 6 MB in total.

The release job refuses some file types, such as databases, keys, logs and `.env` files. The updater never touches folders with names such as `data`, `exports`, `reports` or `settings`, so do not put program files in them.

**Next:** [tests against the real apps](verification.md) or [project history](history.md).
