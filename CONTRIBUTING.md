# Working on Purchasing Manager

Use Node.js 24, Git and Chrome. Run `npm ci` for development dependencies. The server itself runs without third-party dependencies.

## Project map

| Path | Responsibility |
| --- | --- |
| server.mjs | Local HTTP and optional team HTTPS listeners |
| api.mjs | Accounts, sessions, SQLite transactions, revisions and audit events |
| workflow.mjs | Permissions, order state changes and demand reconciliation |
| inventory.mjs | SKU and bin balances, transfers, warehouse eligibility, incoming supply and replenishment calculations |
| counts.mjs | Count snapshots, saved sheets, stale checks, variance valuation and independent posting |
| trace.mjs | Lot and serial identities, receipt metadata, holds and rotation |
| model.mjs | Shared calculations, CSV handling and synthetic data |
| index.html, app.mjs, style.css | Purchasing interface |
| desk/ | Bundled Demand Desk client and planning logic |
| connect-desk.mjs | Installs the optional connector into a separate checkout |
| assets/ | Offline font, icons and ZXing barcode decoder with their licenses |
| intake.mjs, intake.test.mjs | Suppliers and items loaded from a spreadsheet |
| snapshot.mjs, backup.mjs | Checked database snapshots, daily and on demand |
| dataroot.mjs, dataroot.test.mjs | Shared data folder: placement, synced-folder refusal and `site.json` checks |
| outbox.mjs, outbox.test.mjs | Supplier numbers, and the files shared with the other apps |
| needs.mjs, needs.test.mjs | What production needs and the sales behind it, read from the Production Demand Desk and turned into requests |
| arrivals.mjs, arrivals.test.mjs | What reached the dock, read from Shipping & Receiving and posted as receipts |
| returns.mjs, returns.test.mjs | Goods sent back to vendors, read from Shipping & Receiving and taken out of stock |
| apps.mjs, apps.test.mjs | Links to the other apps, and whether their files could be read |
| bills.mjs, bills.test.mjs | Vendor bills and their status, read from Ledger |
| fixtures/desk, fixtures/ledger, fixtures/returns, fixtures/shipping | Files written by those apps' own code, for the tests. Do not edit them by hand |
| docs/alignment/, alignment.test.mjs | Shared contract with Ledger, Production Demand Desk and Shipping & Receiving, identical in all four repositories, and its check |

## Change and test

1. Pull the latest main branch with `git pull --ff-only` and create a branch with `git switch -c feature/short-description`.
2. Use a separate development checkout and sample data. Set PORT to an unused port if another server already uses 4320. Use a different PURCHASING_DB path for each environment.
3. Run `npm run verify` for isolated database and workflow tests. Run `npm run test:browser` for the two-user Chrome test on port 4397. Run both with `npm test`. Leave TEST_DESK unset unless deliberately testing a separate Demand Desk checkout.
4. Review `git diff` and `git status --short`, stage the intended files and open a pull request. GitHub Actions repeats both test suites.

## Deploy an update

Run `npm run backup` from the live installation before updating it. Keep a protected copy outside the repository. Stop the app, update the source, retain the database and environment settings, then restart and verify the workflow with test accounts. Never commit a production database, exports, private keys or real user data.
