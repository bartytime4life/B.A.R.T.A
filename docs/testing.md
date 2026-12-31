# Testing

Every app has its own tests, and GitHub runs them on each change to that app.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/tests-chart-dark.svg">
  <img alt="Automated tests in each app. Horizontal bars with the number of tests each app’s own suite ran on December 30, 2026. The same numbers are in a table below the picture." src="images/graphics/tests-chart-light.svg" width="100%">
</picture>

<details>
<summary>The same numbers as a table</summary>

| App | Ran | Skipped on Linux |
| --- | ---: | ---: |
| Accounting | 361 | 0 |
| Workflow | 357 | 0 |
| Demand Desk | 174 | 0 |
| Operations | 129 | 0 |
| Central Backup | 107 | 6 |
| Purchasing | 100 | 0 |
| Shipping | 83 | 0 |
| Launcher | 79 | 0 |
| Sales | 69 | 0 |
| Payroll | 48 | 1 |
| Employee Portal | 42 | 0 |
| Product Support | 42 | 2 |
| Training | 38 | 0 |
| Safety | 31 | 1 |
| Maintenance | 23 | 6 |
| **Total** | **1,683** | **16** |

Run on Linux on December 30, 2026, at commit [`1a9bbf93`](https://github.com/bartytime4life/B.A.R.T.A/tree/1a9bbf938dc25bb093b8d98804e6c28c38e19c13), with Node.js 24 and Python. Skipped tests need Windows, a MySQL server or another app that wasn't set up. These counts come from each app's own test command. Tests differ in size, so more tests doesn't mean a better-tested app.
</details>

## Run them yourself

You need Node.js 24. Start in the root of the repository.

| What | Command |
| --- | --- |
| Most apps | `cd apps/Sales`, then `npm test` |
| Purchasing | `cd apps/purchasing-manager`, then `npm run verify` |
| Operations | `cd apps/Operations`, then `node --test` |
| Accounting | `cd apps/Accounting`, then `python -m unittest discover -s tests`, with its [packages](install-and-update.md#run-it-from-source) installed |
| Central | `cd apps/Business-Central-storage-Backup`, then `python -m unittest` |
| Launcher | `cd front-door`, then `npm test` |
| **All thirteen apps start and stop** | `cd front-door`, then `npm run test:suite` |
| **Switching from other software**, in a browser | `cd front-door`, then `npm run test:switch`. Needs Playwright, and `BARTA_PYTHON` for Accounting |
| Release tools | `python release/test_publish.py` |
| These documents | `node tools/docs/check.mjs` |

Tests use made-up records in temporary folders.

## What GitHub checks

| Check | Runs on | Covers |
| --- | --- | --- |
| One for each app and the launcher | Linux and Windows | The app's own tests. Most add a real browser |
| **Shipping tests** | Linux, Windows, and GitHub's Macs | Chrome, Edge, Firefox and WebKit at 12 screen sizes. The desktop Safari and iPad jobs are paused, because GitHub often has no free Mac ([issue 109](https://github.com/bartytime4life/B.A.R.T.A/issues/109)) |
| **Ledger windows** | Windows | Accounting's download and its server: install, crash, update, backup and recovery |
| **Suite release** | Windows | Builds the package. For a change to an app, the launcher or the release tools, it also installs every app twice, then backs up and recovers |

## What tests can't show

Automatic tests use made-up data. They don't show how the suite does with a real team, bank, carrier or tax return. [What is proven, and what isn't](status.md) lists that honestly.
