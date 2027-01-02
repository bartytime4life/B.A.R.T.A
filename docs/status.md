# What is proven, and what isn't

This is young software. Use this page to decide what to try yourself before you rely on it. Checked against the code, tests and releases on December 31, 2026.

**Two versions matter.** PCs run the published build, [Build 401](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-401-1-79d8d2926c) from January 2, 2027. This page describes the code, which can be newer. [What Build 401 added](roadmap.md#added-in-build-401). Nobody has installed Build 401 by hand on a Windows PC yet.

## Proven by a test you can repeat

| What | How |
| --- | --- |
| All thirteen apps start, answer and stop | `npm run test:suite` in `front-door` |
| Each app's own rules | [1,683 automatic tests](testing.md), none failing |
| The suite installs twice, backs up and recovers with made-up records | GitHub's Windows check on each change to an app |
| The six copies of the sharing contract are identical | Compared file by file |
| Apps open on a phone-sized screen | Browser checks in most apps |

## Tried once, with made-up data

- A whole made-up business, on December 30, 2026, from its old lists to a customer's payment, a return, a repair, an inspection, a support case and a payday. It ran from the code here, on Linux, in one sitting and with one person. Every step was completed, and the books balanced.
- One order from quote to invoice through the seven connected apps, on December 23, 2026.
- Moving a Linux Accounting server to this repository, on December 24, 2026.

## Not proven

| What | What is missing |
| --- | --- |
| **A person's sign-off on recovering all apps together** | The [acceptance checklist](../apps/Business-Central-storage-Backup/docs/suite-recovery-acceptance.md) is still open |
| **Payroll with real employees** | Nobody has paid people from it, and no tax professional has reviewed it. No file has been uploaded to ADP, Paychex, Gusto, QuickBooks or Xero |
| **Switching from other software** | The practice import passed with six real Excel exports from QuickBooks Online's sample company, on December 29, 2026. No business has switched with it. QuickBooks Desktop, CSV files from QuickBooks and every other system are untested with real exports. So are the steps for Sales customers, machines, spare parts and inspections. The guide is in the published build since Build 401 |
| **Product Support on a real desk** | It has only been used with sample cases |
| **Real bank files, email services and carriers** | Tested with stand-ins and sample files, including UPS WorldShip and FedEx Ship Manager |
| **How good the assistant's answers are** | Never measured |
| **Workflow's planning tools with a real plant** | Facility twin, Recovery Lab and the 30-day lab are simulations. Treat their results as something to discuss |
| **Safety and OSHA rules in your state** | The app applies the general federal rule to your answers. It never contacts OSHA |
| **Security** | No outside review or certification |
| **Customers and results** | None are claimed. Every company in the pictures is made up |

## Known limits

- US dollars only.
- No single sign-on. Operations and the launcher have no sign-in at all.
- Databases and backups are not encrypted.
- The Windows setup script isn't signed.
- The installer is only for Windows.
- Payroll's federal tables cover paydays in 2026 and 2027. It has no state tables.

## One app, two names

The suite calls the bookkeeping app **Accounting**. Its own pages still say **Ledger**. They are the same app ([issue 130](https://github.com/bartytime4life/B.A.R.T.A/issues/130)).

**Next:** [the goal, and what comes next](roadmap.md).
