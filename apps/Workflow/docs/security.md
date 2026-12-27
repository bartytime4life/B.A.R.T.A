# Security and privacy

Workflow runs on your own computer, for your own team. This page says who can see what, how it is protected, and what you still have to do yourself.

**In short**

- Nothing is stored in a cloud, and nothing is sent to us. Workflow sends email only after you [set it up](settings.md#optional-email).
- Out of the box, only the computer it runs on can open it. The team gets in through a private address with HTTPS.
- It reads the other apps’ files and can never change them.
- The optional assistant answers on your own computer and sees only what somebody puts into its window.
- Everyone with an account can read every task. Give accounts only to people who may know what the business is working on.

## Who can see what

| | Manager | Member | Read only |
| --- | :---: | :---: | :---: |
| All tasks, notes and history | ✓ | ✓ | ✓ |
| All sales, with quantities and where they stand | ✓ | ✓ | ✓ |
| Vendor names, and customer names if Ledger shares them | ✓ | ✓ | ✓ |
| Amounts in tasks about a bill or a payment | ✓ | ✓ | ✓ |
| Read and print review sheets in **Paperwork** | ✓ | ✓ | ✓ |
| Take, finish, block and add tasks, write notes, and send review sheets | ✓ | ✓ | |
| Change tasks that belong to other people | ✓ | | |
| Sign or return review sheets, edit templates and invite an outside signer | ✓ | | |
| Add and disable accounts, and set duties | ✓ | | |

Nobody sees these in Workflow, because they never get there: customer invoices and credits, the prices in a [Sales export](setup.md#add-a-sales-export), and the passwords of other people.

A duty decides which tasks are listed first. It is not a lock. Someone without the **Payables clerk** duty can still read bill tasks under **All work**.

If Maintenance [sends tasks](setup.md#let-other-apps-send-tasks), everyone who can sign in there also sees the titles of Workflow’s tasks and where each sale stands. Compliance & Safety and Training show none of that.

## Signing in

- Every person has an account of their own. It is separate from the accounts in the other apps.
- A password needs at least 12 characters. Workflow stores only a scrambled form of it (scrypt with a random salt), which cannot be turned back into the password.
- After 8 wrong tries, a name has to wait a minute.
- People stay signed in for 8 hours at most. A restart of Workflow signs everyone out.
- A manager can disable an account, which signs the person out at once.
- Changing a password signs that person out on every device.
- A manager can make a recovery code by entering the password. Workflow stores only a SHA-256 fingerprint of it. The code works once and signs that manager out everywhere else. Disabling the account cancels it.

There is no two-step sign-in and no single sign-on. That is one more reason to keep Workflow inside your network.

## Keep it inside your network

Workflow is made for an office network, not for the open internet.

| Setup | Who can reach it |
| --- | --- |
| As installed | Only a browser on the same computer |
| With [a private web address](setup.md#share-it-with-the-team) | Computers and phones on your own network, over HTTPS |
| With your company’s VPN | The same people, from anywhere |
| With a port open on your internet router | Everybody in the world. **Never do this** |

Without HTTPS, Workflow only answers on its own computer. It also refuses to listen on a public address.

## What the program can do on your computer

| It does | It never |
| --- | --- |
| Reads the shared site folder | Changes, renames or deletes anything in it |
| Writes to its own folder, `.workflow` | Opens the databases of the other apps |
| Starts the backup on Windows, and sets it up the first time | Sends your records anywhere, except a document a manager chooses to share [for signing](settings.md#invite-a-signer) |
| Opens your browser when you start it | Shows your records to someone who has not signed in |
| Asks Ollama on the same computer when somebody uses **Ask Qwen** | Sends a question to any other computer |

It is about 6,000 lines of readable code and uses no packages from other people, so there is little that could hide something. The Windows setup downloads Node.js and Python from their official sites if they are missing, and checks the fingerprint of each file before it uses it.

## Paperwork and signatures

- A signature here is a typed name with the account, the time and a SHA-256 fingerprint of the sheet. It is not checked against an identity document.
- Email and outside signing are off until someone sets them up on the server. Notifications hold only the sheet number and its status.
- A signing link opens one document, works once and ends after 72 hours. Anyone who has the link can use it. A manager can revoke it.
- Workflow stores a fingerprint of each link, not the link itself. The mail password stays in the server’s settings, not in the database.

## Protection against other websites

A website that somebody has open in another tab cannot read or change anything in Workflow.

- Workflow only answers when it is addressed by its exact name.
- A change is accepted only from Workflow’s own page.
- The sign-in cookie is invisible to scripts and is never sent along from another site.
- The page loads nothing from elsewhere, runs only its own script files and cannot be shown inside another website.

## The local assistant

**Ask Qwen** is optional. Without [a model on your own computer](setup.md#set-up-ask-qwen) it does nothing.

| It gets | It never gets |
| --- | --- |
| The question somebody types | Tasks, orders or people, unless somebody copies them into the window |
| The excerpt in the window, which starts with the text that was selected on the page | Passwords, files or earlier questions |
| A fixed instruction from the program | A way to change something |

- The question goes from the browser to Workflow, and from there to Ollama on the same computer. A model that runs in a cloud is refused.
- Workflow stores neither the question nor the answer. Closing the window clears both.
- Everyone who can sign in may use it, also with **Read only** access.
- Its answers can be wrong. No task, date or amount in Workflow depends on them.
- To be sure that it is off, set [`SUITE_QWEN_MODEL`](settings.md#the-local-assistant) to `off`.

## Files on the disk

Anyone who can use the Windows or Linux account that runs Workflow can read its data without a Workflow password. The database is not encrypted, and neither are the backups.

- Use a good password for that account and lock the screen.
- Turn on disk encryption, such as BitLocker, especially on a laptop.
- Keep [backups](backup-and-updates.md#keep-a-second-copy) where only you can open them.
- On Linux, Workflow creates its files so that only your own user can read them.

With the suite installer, [unsaved text](user-guide.md#work-on-a-task) is also kept in the browser and in `Central Storage Backups\Drafts`. Passwords are never part of it.

## Personal data

| What | How long |
| --- | --- |
| Usernames, access and duties | Until you delete the database. A disabled account keeps its name on past notes |
| Who took, noted, closed or handed over a task, and when | The same |
| Customer and vendor names inside tasks | Until the shared record changes, and in the history of finished tasks |
| The technician and the repair note, in a task that Maintenance sent | Until you delete the database |

Workflow has no screen for deleting a person or a note, because the history is meant to be complete. So do not write anything into a note that does not belong there, such as health details or bank numbers. Backups keep it too.

## Checklist for whoever looks after it

- [ ] Two people have manager access.
- [ ] Everyone has an account of their own. Nobody shares one.
- [ ] Accounts of people who left are disabled.
- [ ] The account that [other apps](setup.md#let-other-apps-send-tasks) use is a **Member** with a password of its own.
- [ ] The web address starts with `https://` and opens without a warning.
- [ ] No port on the internet router points at this computer.
- [ ] The last backup is from today, and a copy is kept somewhere else.
- [ ] The computer’s disk is encrypted.

## Report a security problem

Please do not describe it in a public issue. [Report it privately on GitHub](https://github.com/bartytime4life/B.A.R.T.A/security/advisories/new), so that it can be fixed before others learn about it. Leave out real business data.

**Next:** [the Business Suite](suite.md).
