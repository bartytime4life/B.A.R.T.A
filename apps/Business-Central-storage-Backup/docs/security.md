# Security and privacy

| Question | Answer |
| --- | --- |
| Where do my records go? | To `Central Storage Backups` on the same PC. Anywhere else is [your choice](backups.md#keep-a-second-copy), and off at first |
| Are backups encrypted? | **No.** Anyone who can open a ZIP can read it |
| What is in them? | Books, customers, orders, attachments, notes, drafts, and scrambled sign-in passwords. With Compliance & Safety, also injuries. With Payroll, also names, wages and tax details. With Employee Portal, also staff contact details, requests and reports. With Product Support, also customer contact details and what customers wrote |
| What isn't? | Signed-in sessions, cloud sign-ins, service passwords and encryption keys |
| Does Central ask for cloud passwords? | No. It writes to a folder, and the service's own app uploads it |
| Does it need an administrator? | No, except for optional volume snapshots |
| What goes online by itself? | It downloads Node.js and Python if they are missing, and looks for updates on GitHub. If you connect Drive for drafts, it checks them there |

## What you should do

- Turn on BitLocker or device encryption, and lock the PC.
- Use a separate Windows account for the person who runs the apps.
- Keep second copies in a private folder, never a shared one.
- Delete a recovery folder when you are done. It holds the same records.
- Restore only ZIPs that you trust. The fingerprints find damage, but they can't prove who made a ZIP.

## The installer and updates

The installer is a short script you can read before running. It isn't signed. It downloads the release package and checks it the same way the updater does. Each release has SHA-256 checksums and the exact version of every app. Runtimes come from nodejs.org and python.org and are checked before use. Updates are accepted only from the project's own GitHub releases.

## Local AI

**Ask Qwen** sends your question, and a passage if you paste one, to Ollama on the same PC. It can't open files or change anything. [How to set it up or turn it off](../QWEN.md).

## Report a problem

Issues on GitHub are public. Never post records, passwords or a backup there.
