# What is proven, and what isn't

This is young software. Use this page to decide what to try yourself before you rely on it. Checked against the code, tests and releases on December 29, 2026.

## Proven by a test you can repeat

| What | How |
| --- | --- |
| All thirteen apps start, answer and stop | `npm run test:suite` in `front-door` |
| Each app's own rules | [1,552 automatic tests](testing.md), none failing |
| The suite installs twice, backs up and recovers with made-up records | GitHub's Windows check on each change to an app |
| The six copies of the sharing contract are identical | Compared file by file |
| Apps open on a phone-sized screen | Browser checks in most apps |

## Tried once, with made-up data

- One order from quote to invoice through the seven connected apps, on December 23, 2026.
- Moving a Linux Accounting server to this repository, on December 24, 2026.

## Not proven

| What | What is missing |
| --- | --- |
| **A person's sign-off on recovering all apps together** | The [acceptance checklist](../apps/Business-Central-storage-Backup/docs/suite-recovery-acceptance.md) is still open |
| **Payroll with real employees** | Nobody has paid people from it, and no tax professional has reviewed it. No file has been uploaded to ADP, Paychex, Gusto, QuickBooks or Xero |
| **Switching from other software** | The practice import passed with six real Excel exports from QuickBooks Online's sample company, on December 29, 2026. No business has switched with it. QuickBooks Desktop, CSV files from QuickBooks and every other system are untested with real exports |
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

## Where the sources disagree

These pages follow the code. The older statements below are still in the apps' own guides, and are listed here so that they can be corrected with the next change to each app.

| Where | It says | The code or GitHub says |
| --- | --- | --- |
| [Central's update guide](../apps/Business-Central-storage-Backup/docs/updates.md#where-releases-come-from) | GitHub checks the apps about every ten minutes | The release job runs after each merge and once an hour |
| Guides in [Accounting](../apps/Accounting/docs/suite.md) and [Shipping](../apps/bartytime4life-Shipping---Receiving/docs/suite.md) | The suite has eleven apps | Thirteen, plus Central |
| [Accounting's suite guide](../apps/Accounting/docs/suite.md#employee-portal) | The installer doesn't include Employee Portal | It does |
| [Shipping's guide](../apps/bartytime4life-Shipping---Receiving/README.md) | Desktop Safari is tested on a Mac | That job has been paused since December 28 |
| [Operations' guide](../apps/Operations/README.md) | "The 23 checks" | 23 are listed, and one can't run in full yet |
| Accounting's screens | "Ledger" | The suite calls the same app Accounting |
| [Shipping's status](../apps/bartytime4life-Shipping---Receiving/README.md#where-it-stands) | Ask Qwen was tested only with a stand-in | [Accounting's status](../apps/Accounting/docs/status.md) reports one answer from a real model. Both may be true, each for its own app |
