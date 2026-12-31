# Development and tests

Sales uses Node.js 24, SQLite and plain browser JavaScript. There are no runtime packages and no build step.

> [!CAUTION]
> After a merge to `main`, the suite's release job collects the change into a **draft** once this app's checks have passed. Windows PCs get it only after the owner [publishes that draft](https://github.com/bartytime4life/B.A.R.T.A/blob/main/docs/releases.md). Work on a branch, and merge when the checks are green.

## Code map

| File | Does |
| --- | --- |
| `server.mjs` | Web server and every route |
| `lib/orders.mjs` | Order rules, history and versions |
| `lib/demand.mjs` | Sends lines to Demand Desk |
| `lib/feeds.mjs` | Reads and verifies the other apps' files |
| `lib/delivery.mjs` | Matches shipments and returns to orders |
| `lib/accounts.mjs` | Accounts, roles and sessions |
| `lib/config.mjs`, `lib/setup.mjs` | Settings and the setup check |
| `lib/demo.mjs` | The fictional sample |
| `lib/central-backup.mjs` | Backup requests |
| `public/insights.js` | Site calendar, booking totals, customer rankings and delivery bars |
| `public/tour.js` and `public/insights-tour.js` | Demo-only order walkthrough and guided dashboard with read-only order previews |
| `public/help.js` | Search and display local Markdown sections from the authenticated guides endpoint |
| `public/` | The pages, styles and export |
| `scripts/` | Setup check, browser test and suite test |

`suite-drafts.cjs`, `suite-restart.cjs`, `disk-drafts.js`, `restart-client.js`, `install-backup.cjs`, the `Ensure-*.ps1` scripts, `Install-Backup.ps1` and `CentralStorage.zip` are shared across the suite. Change them in [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup), not here.

## Run the checks

```sh
CENTRAL_BACKUP_ON_START=0 npm run check
```

This runs the unit, server and HTTPS tests under `test/`, compares the illustrated orders with a fresh demo, then builds the wiki in `dist/wiki` and checks internal links. Put new tests in `test/` with a `.test.mjs` suffix. The HTTPS test uses the OpenSSL command. Set `SALES_TEST_DESK` and `SALES_TEST_PURCHASING` to trusted checkouts to add a test against those apps.

**Browser test.** Needs Google Chrome and `python -m pip install playwright==1.56.0`. It checks six screen sizes.

```sh
python scripts/browser-smoke.py
```

**Suite test.** Runs one order through the real code of the other apps in a temporary folder and removes it afterwards.

```sh
node scripts/suite-smoke.mjs /path/to/parent-of-checkouts
```

It needs Node.js 24, Python 3.11 or newer with Accounting's requirements, and trusted sibling checkouts named `production-demand-desk`, `purchasing-manager`, `Accounting`, `Operations` and `bartytime4life-Shipping---Receiving`. It also accepts `Purchasing Manager` for Purchasing, and `Shipping---Receiving` or `Shipping & Receiving` for Shipping. It uses the first folder for each app that has every required file. Set `SALES_SMOKE_PYTHON` to choose the Python. Add `--workflow` to include a `Workflow` checkout.

In the test, three kits at $123.45 need six tubes. One is in stock, so five are requested. Two kits ship, Operations sees one remaining and Accounting previews two to invoice. The last kit ships, then a return is recorded, acknowledged and reversed.

With `--workflow` it also checks the order, its documents, open tasks and stable task IDs in Workflow. On versions with [CSV reminders](companions.md#optional-checks-before-desk-publishes), it checks that an older confirmation asks for review and that a matching sent export clears it.

## Update the pictures

The screenshots, charts and diagrams are generated, so they can follow the app.

```sh
python -m pip install playwright pillow
python .github/art/capture.py     # screenshots and walkthrough from the demo
python .github/art/graphics.py    # charts and diagrams
python .github/art/brief.py       # offline review, one-page PDF and preview
```

Use Google Chrome and install Inter for the gallery. Every record is fictional. Charts read `.github/art/demo-data.json`, which the first script writes. Edit `.github/art/brief.html` for the review. The brief generator checks the sample totals and order filters at three widths. Inspect the PDF for a single page and compare the commentary with the sample after any data change.

## The guides and the wiki pages

Sales also reads selected guides from `docs/` when a signed-in user opens **Help center**. Keep those files with the application. Restart Sales after editing them to refresh its in-memory copy. Use second-level headings for searchable topics. The in-app reader presents text, lists, code and tables. Use the guides on GitHub for images and linked resources.

B.A.R.T.A publishes no wiki, so readers use the guides in `docs`. The command below still builds the pages, which checks every link on the way.

```sh
node .github/wiki/build.mjs /tmp/sales-wiki
```
