# Security and privacy

This page is for the person who decides whether Operations may read your business records. It describes what the code does. It is not a certification, and no outside audit is claimed.

**In short:** it reads files, changes none of them, answers only on the computer it runs on and sends nothing out. It has no sign-in, so the computer's own lock is the door.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/data-boundary-dark.png">
  <img src="assets/data-boundary-light.png" alt="Your records stay on your PC. The apps, the shared folder, Operations and your browser are all inside it. Only three things leave, and only when you choose: a review you export, cloud copies of backups, and drafts in Google Drive." width="860">
</picture></p>

## What it reads

| It reads | It never opens |
| --- | --- |
| `site.json` in the shared folder | The database of any app |
| The files each app lists in its `outbox` folder, and Ledger's summary, `books.json` | Attachments, scans or email |
| Its own setting and sample data | Anything outside the shared folder |

Every file is checked before it is used. [How a file earns trust](how-it-works.md#how-a-file-earns-trust)

## What it shows

The page shows only fields on a fixed list, such as quantities, dates, prices, status, and the names of vendors and items. Everything else in the files is left out.

- **Customer names are removed.** If Ledger shares customers, you see the record's number and status without the name.
- **Addresses never reach the page.** When a packed order no longer matches, it tells you to check the destination in Shipping & Receiving.
- **Typed order references are hidden.** People put names in them. Only numbers made by Sales are shown.
- **An unreadable file is described, not quoted.** Error messages never repeat what was inside it.

The automated tests check that private fields stay out of the report.

## Where data goes

| Data | Stays | Leaves only when |
| --- | --- | --- |
| Your records | In the other apps and the shared folder | Never through Operations |
| The review | In the browser on this PC, until you close it | You export it |
| Daily summaries, with `--watch` | In `reconcile` in the shared folder | You copy or back up that folder |
| Your view and filters, on suite installations | In the browser and in `Central Storage Backups\Drafts` | You connect Google Drive for drafts |
| Backups | On the PC, unencrypted | You turn on a cloud copy |

**Other apps** asks this PC whether each app's port is open, and sends nothing to it. An app you placed at another address is not asked.

The app has no telemetry, advertising or outside scripts, and it does not contact its maker. On Windows, setup downloads Node.js and Python if they are missing, and the suite updater contacts GitHub for new versions.

## Who can open it

- The page answers only at `127.0.0.1` on the computer it runs on. Other computers and phones cannot reach it, and it needs no firewall rule.
- **There is no sign-in.** Anyone who can use that computer while Operations runs can read the review, including someone in another Windows account.
- Other websites open in the same browser are refused. Requests must come from the page itself.
- The page cannot load outside scripts or be shown inside another site, and the browser is told not to keep a copy.

## What it can change

Nothing in your records. The server answers only read requests, with one exception that stores your own view and filters on suite installations. It has no route that edits, approves, posts or deletes.

It writes only [the few things listed here](how-it-works.md#what-it-writes).

## What the checks can prove

A matching SHA-256 fingerprint shows that a file is complete and unchanged since the app listed it. It does not prove who wrote it. Someone who can write to the shared folder could change a file and its list together, so protect that folder as you would the apps themselves.

## The code

- It uses Node.js and nothing else. There are no runtime packages to keep patched.
- The source is public, so your IT adviser can read it. The reader, the checks and the server together are about 1,500 lines.
- Downloads and updates on Windows are checked against known SHA-256 values. The updater makes a backup first and leaves program files you edited alone.
- The Windows suite installer is not code-signed. [How to check your download](install.md#install-the-whole-suite-on-windows)

## Your part

- Encrypt the disk, lock the screen and keep Windows or Linux patched.
- Use a separate account for people who should not see vendor prices, and close Operations when you leave a shared PC.
- Limit who can open the shared folder and the [backups](backups.md).
- Treat exports and `--report` output as private. They hold prices and vendor names. [What each one holds](reports.md#what-you-can-save)
- Never forward port 4350 or publish it through a web server. To see it from your desk, [use SSH](connect.md#open-it-from-another-computer).
- Decide how long you keep daily summaries and backups. Nothing deletes them for you.

## Report a weakness

Do not post details of a weakness, or any business data, in a public issue. Contact [Barta AI Solutions](https://bartaaisolutions.com) privately.

**Next:** [settings](settings.md) or [how it works](how-it-works.md).
