# Security and privacy

What protects your records, what doesn't, and what only you can do.

- [What leaves the PC](#what-leaves-the-pc)
- [What protects the app](#what-protects-the-app)
- [Where personal details are](#where-personal-details-are)
- [What it doesn't protect against](#what-it-doesnt-protect-against)
- [Your part](#your-part)
- [Report a security problem](#report-a-security-problem)

## What leaves the PC

**From this app: nothing.** It has no cloud account, no tracking and no usage reports. It doesn't contact UPS or FedEx. Tracking numbers are links, and the carrier's page opens only when you click one. If you set up [Ask Qwen](ask-qwen.md#what-it-sees), your question goes to a program on this same PC.

Three things that come with the suite do use the internet. Only the last one sends your records, and only after you connect it:

| What | Goes to | Sends |
| --- | --- | --- |
| Update check, every 15 minutes | GitHub | A request for the newest version. No records |
| Setup | nodejs.org, and python.org and pypi.org for Accounting | Requests for the programs it needs |
| A copy in the cloud, if you connect one in Central Storage Backup | Your own Google Drive, OneDrive or Dropbox | Your backups, and unsaved forms if you connect Google Drive |

The other apps have their own guides, and some of their options do send data out when you turn them on.

## What protects the app

| Protection | How |
| --- | --- |
| **Only this PC can reach it** | The app listens on `127.0.0.1`, an address that other devices can't connect to. It takes a deliberate step to [let a phone in](suite.md#phones-and-other-computers), and then only over an encrypted `https` address |
| **Other web pages can't use it** | It answers only to its own address, and saves only what its own page sends. Its sign-in cookie can't be read by scripts and isn't sent along from other sites |
| **Passwords can't be read back** | They are kept as salted scrypt hashes, never as text. The same goes for sign-ins: the database holds only a hash of each one |
| **Guessing is slow** | After eight wrong tries in a minute, that login waits |
| **Recovery codes are kept as a fingerprint** | Making one takes the password. It works once, ends that Admin's other sign-ins, and shows in the list of changes |
| **Sign-ins end** | After 8 hours, when a password changes, and when an Admin turns someone off |
| **The first account is made on the PC itself** | So nobody on the network can claim a new install |
| **Roles** | The server checks them on every save, not only the buttons on the page. [All roles](settings.md#people) |
| **Files from other apps are checked first** | Size, SHA-256 fingerprint, order, company, version and every field. One that fails isn't used. [How that works](how-it-works.md#how-the-apps-talk) |
| **Few parts** | No third-party packages run in the app, so there are none to keep patched. Node.js itself does need its updates |

## Where personal details are

| Where | What it holds |
| --- | --- |
| `shipping\shipping.sqlite` | Everything recorded here: customer names, delivery addresses, tracking numbers, notes, phone numbers entered for a label, and the names and logins of your people |
| `outbox\` | What the apps share, in plain text: names and addresses of customers and vendors, what was sold and at what price, tracking numbers. No phone numbers and no notes from the dock |
| `snapshots\shipping` | Daily copies of the database |
| `shipping\ups` and `shipping\fedex` | If you use them: names, addresses and phone numbers of boxes that haven't left yet |
| `Central Storage Backups` in your user folder | Copies of all of that, and drafts of half-filled forms. If you use Payroll, names, wages and tax details too |

The other apps don't learn who made a change. They see only a number, such as `u-3`.

Accounting shares its customers only after someone turns that on. It's off at first.

If someone asks you to delete their details, know that old files in `outbox` and old backups keep them. This app has no button that removes a person from the past.

## What it doesn't protect against

- **Someone who can sign in to Windows as you.** The database, the shared files, drafts and backups aren't encrypted. Anyone with that Windows account, or with the disk in their hands, can read them.
- **A stolen backup.** The ZIPs can be opened by anybody.
- **Mistakes and dishonesty by an Admin.** Every change is listed with a name, but someone with the files can alter the database itself.
- **A harmful program running under your account.** It can do whatever you can.
- **Installer trust.** The installer isn't signed yet, so Windows can't tell you who made it. It's a short script, so you can read it in Notepad before you run it. Compare it with the `SHA256SUMS.txt` on [its download page](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest), as the [install guide](install.md#1-run-the-installer) shows.

Nobody outside the project has audited the code. It's public, so you or someone you trust can read all of it.

## Your part

- [ ] **Turn on BitLocker or device encryption**, so that a stolen PC is only a stolen PC.
- [ ] **Lock the screen** when you walk away. Windows key + L.
- [ ] **Give everyone their own login**, with the smallest role that does the job. Turn it off the day they leave.
- [ ] **Keep a second backup somewhere else**, and treat it like the cash box. [How](backup-and-restore.md#keep-a-copy-off-the-pc)
- [ ] **Keep the shared folder on this PC's own disk**, not in Dropbox, OneDrive or Google Drive, and don't share it on the network.
- [ ] **Don't open a port on your router.** For phones, use your own Wi-Fi or a VPN.
- [ ] **Keep Windows and Node.js up to date.** If setup fetched Node.js for you, it stays at that version. Install the newest version 24 from [nodejs.org](https://nodejs.org) now and then. The apps use it from their next start.

## Report a security problem

Tell [Barta AI Solutions](https://bartaaisolutions.com/#contact), who make the app, and say how to reach you. Don't open an issue on GitHub for it, because issues are public.

---

Next: [Backup and restore](backup-and-restore.md) · [Settings and people](settings.md) · [Troubleshooting](troubleshooting.md)
