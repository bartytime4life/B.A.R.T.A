# Working on Payroll

- Node.js 24, ES modules, no packages, no semicolons. Browser code is plain HTML, CSS and JavaScript.
- Money is whole cents and hours are hundredths. Round half away from zero through `lib/tax.mjs`. Never use floating point for a stored amount.
- `lib/calculate.mjs` has no database and no clock. Keep it that way.
- Approved payrolls never change. Correct them with a reversal.
- Pay and tax details are added with a start date, never overwritten.
- A model never approves a payroll and never does its arithmetic.
- Tax numbers need an official source next to them, and a test that works an example by hand.
- When a new year's tables come out, add the year in `lib/tax.mjs`. Never let one year's tables answer for another.
- Use made-up people and a temporary `PAYROLL_HOME` in tests. This repository is public.
- Escape everything that goes into HTML, and use the `csv` helper for exports.
- `CentralStorage.zip`, `Install.cmd`, `Install-Backup.ps1`, `Ensure-*.ps1` and `central-backup.cjs` come from `python bundle.py Payroll <folder>` in Business-Central-storage-Backup. `suite-restart.cjs` and `restart-client.js` are copies from its `companion` folder. Change them there.
- `disk-drafts.js` is empty on purpose. Don't replace it with the suite's copy, which stores unsaved forms.
- Keep `docs/limits.md` and `docs/compatibility.md` true. Say what was not tested.

- After a change in `lib/problem.mjs`, `lib/tax.mjs`, `lib/calculate.mjs`, `public/domain.js` or `scripts/demo.html`, run `node scripts/demo.mjs`. `scripts/pictures.mjs` makes the pictures and the brief.
- `docs/demo.html`, `docs/brief.pdf` and `docs/workspace.png` go into the suite's demo kit. If one moves, change `suite/demo_kit.py` in Business-Central-storage-Backup too.

Run `node --check public/app.js` and `node --test`. To include the real Workflow app, set `WORKFLOW_SOURCE` to a checkout of it.
