# Security and privacy

This page is for the person who decides whether Sales can hold your customer and order data. It describes what the code does. It is not a certification, and no outside audit is claimed.

<img src="images/private-access.png" alt="Approved devices reach the apps through private HTTPS on the host" width="860">

## Where data goes

| Data | Stays | Leaves only when |
| --- | --- | --- |
| Quotes, orders, accounts | In the database on your host | You export, print or back up |
| Confirmed order lines | Go to Demand Desk **on the same computer** | You press **Send to Desk** |
| Reference, stage and due date of orders that wait to be sent | In the shared site folder, for Workflow | An app or person on the host reads that folder |
| Backups | On the host | You turn on a cloud folder or copy them |
| A question for [Ask AI](assistant.md), and the text shown with it | Goes to Ollama **on the same computer**. Neither Sales nor the page keeps it | Never. Models that run in the cloud are refused |
| Unsaved drafts | In the browser, and on the host in suite installs | You connect Google Drive for drafts |

The app has no telemetry, advertising or outside scripts. It does not contact its maker. On Windows, setup downloads Node.js and Python if they are missing, and the suite updater contacts GitHub for new versions.

## Access

- Sales listens only on `127.0.0.1` until you configure HTTPS. Other network access is refused at startup unless it has a certificate and a private address.
- The first account can be created only on the host.
- [Three roles](user-guide.md#add-your-team) limit who can write orders and manage people. The server enforces them.
- Passwords need 12 characters or more. They are stored as salted scrypt hashes.
- A username is limited to 8 sign-in attempts a minute, and the whole server to 50.
- Sessions last eight hours and end when Sales restarts. Disabling an account or changing a password ends its sessions.
- Cookies are unreadable to scripts and are not sent from other sites. With HTTPS they are also marked secure.
- Requests must come from the exact address you configured.
- Pages send a content security policy and cannot be framed by other sites.

A manager can make a [recovery code](user-guide.md#recovery-code) by entering the password. Sales stores only a SHA-256 fingerprint of it. A code works once and ends every session of that manager. Disabling the account cancels it.

There is no single sign-on, two-step sign-in or reset by e-mail.

**Everyone with an account can read customer names, addresses and prices.** Do not give accounts to people who should not see them.

## Integrity

- Each change is saved together with a history entry naming the person and time.
- Files from other apps are checked for site, order, size and SHA-256 checksum. [One bad file sets aside that app's data](how-it-works.md#reading-the-other-apps).
- Windows runtimes and suite updates are checked against known SHA-256 values.
- The updater makes a backup first, and leaves program files that you edited alone.

## Your part

- Encrypt the host's disk, lock its screen and keep it patched. The database and backups are not encrypted by Sales.
- Keep the host's user account private. Anyone who can open its files can read the orders.
- Allow only your team's network through the firewall, and never forward these ports from your router.
- Keep Demand Desk and Operations on the host. Operations has no sign-in.
- Keep `DESK_POS_TOKEN` out of scripts, tickets and Git.
- Keep backups private and store one away from the host.
- Decide how long you keep customer records, and [remove them](uninstall.md#decide-about-your-data) when you no longer need them.

## Report a problem

Do not post customer data, tokens or details of a weakness in a public issue. Contact [Barta AI Solutions](https://bartaaisolutions.com) privately.
