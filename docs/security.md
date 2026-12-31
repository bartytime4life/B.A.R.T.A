# Security and sign-in

This page says who can reach the apps, how people sign in and what stays your job. It describes the code on December 31, 2026. No outside security review has been done, and no certification is claimed.

## Who can reach the apps

| Setup | Who can open the apps |
| --- | --- |
| **As installed** | Only a browser on the same computer. Every app answers at `127.0.0.1` |
| **With a private HTTPS address** | People on your own network or VPN, after you [set it up for each app](../wiki/Phones-and-Other-Computers.md) |
| **Maintenance on a web host** | Anyone who has its web address and a password. Only this edition listens on all addresses |
| **A port opened on your internet router** | Everyone. **Never do this**, for any app. No app here has had an outside security review |

The launcher, Operations, Demand Desk and Compliance & Safety always need a browser on the same computer.

## Signing in

There is **no single sign-on**. Each app has its own accounts.

| App | Sign-in | Roles | Shortest password | Way back in for a locked-out admin |
| --- | --- | --- | ---: | --- |
| Launcher, IT Helpdesk, Marketing | None | None | | |
| Operations | None. It only reads | None | | |
| Sales | Yes | Manager, sales, viewer | 12 | Recovery code |
| Demand Desk | Off until you turn it on | Planner, buyer, receiver, site admin | 10 | None in the app |
| Purchasing | Yes | Nine, from requester to admin and supplier | 12 | Recovery code |
| Shipping | Yes | Admin, receiver and shipper, receiver, shipper, viewer | 12 | Recovery code |
| Accounting, online edition | Yes, with optional two-step codes | Owner, bookkeeper, accountant | 12 | Ten one-time codes for two-step sign-in, and password reset links |
| Accounting, single-user edition | None | None | | |
| Product Support | Yes | Owner, manager, agent, viewer | 12 | Recovery code |
| Workflow | Yes | Manager, member, viewer | 12 | Recovery code |
| Maintenance | Names set by whoever runs it | None. Everyone can change everything | 14 | Change the setting and restart |
| Compliance & Safety | Yes | Owner, with injuries, without injuries | 12 | Recovery code |
| Training | Yes | Manager, member, viewer, learner | 12 | None in the app. Another manager can reset it |
| Payroll | Yes | Owner, preparer, approver, viewer | 12 | Recovery code |
| Employee Portal | Yes | Administrator, editor, employee | 10 | Recovery code |

**Make a recovery code** in every app that has one, on the day you set it up. It works once. Keep it on paper, away from the computer. In Training and Demand Desk, give a second person the highest role instead.

## What the apps do for you

- **Passwords are scrambled** with scrypt and a random salt. Maintenance is different: it keeps the names and passwords from its setting in memory.
- **The server checks the role** on every request, not only the page.
- **Other websites can't act for you.** An app accepts a change only from its own page.
- **Files from other software.** [Switch to B.A.R.T.A](../wiki/Switch-to-BARTA.md) reads them in the browser and hands them to the app on the same computer. The app still asks for its own sign-in and role, and the person there decides. Files that look like pay, health or injury records are set aside.
- **Two people for important steps.** Purchasing and Payroll don't let you approve your own work, unless you turn on working alone.
- **History can't be edited in the app.** It names the person and the time.
- **No tracking.** The apps contain no telemetry, ads or outside scripts.

## What goes over the internet

| What | When |
| --- | --- |
| Setup and updates | Downloads from GitHub, nodejs.org and python.org |
| Email from Accounting, Workflow or Employee Portal | Only after you connect a mail service |
| Backup copies and drafts in the cloud | Only after you choose a folder. They are not encrypted |
| Moving books from other accounting software | Only when you connect it. It only reads |
| Questions to the assistant | Never. [Cloud models are refused](ai.md) |

## Your part

1. **Encrypt the disk** with BitLocker or device encryption. The apps don't encrypt databases, backups or drafts.
2. **Protect the Windows account.** Anyone who can use it can open the launcher, Operations and the files behind every app.
3. **Lock the screen,** and give each person their own account in each app.
4. **Keep backups private.** They can hold wages, injuries, customer details and scrambled passwords.
5. **Keep the apps off the public internet.**

## Report a problem

Issues in this repository are public. Never post customer data, passwords, a backup or details of a weakness there. Contact [Barta AI Solutions](https://bartaaisolutions.com) privately instead.

Each app's own page has more: [Sales](../apps/Sales/docs/security.md), [Accounting](../apps/Accounting/docs/security.md), [Workflow](../apps/Workflow/docs/security.md), [Shipping](../apps/bartytime4life-Shipping---Receiving/docs/security.md), [Purchasing](../apps/purchasing-manager/docs/help/security.md), [Operations](../apps/Operations/docs/security.md), [Maintenance](../apps/Maintenance/docs/security.md), [Safety](../apps/compliance-safety/docs/security.md), [Training](../apps/Continuing-Education-Training/docs/security.md) and [Central](../apps/Business-Central-storage-Backup/docs/security.md).
