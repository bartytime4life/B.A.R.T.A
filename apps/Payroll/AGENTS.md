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
- Keep `docs/limits.md` and `docs/compatibility.md` true. Say what was not tested.

Run `node --check public/app.js` and `node --test`. To include the real Workflow app, set `WORKFLOW_SOURCE` to a checkout of it.
