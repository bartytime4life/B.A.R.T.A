# Security and privacy

Workflow runs on your own computer, for your own team. This page says who can see what, how it is protected, and what you still have to do yourself.

**In short**

- Nothing is stored in a cloud, and nothing is sent to us.
- Out of the box, only the computer it runs on can open it. The team gets in through a private address with HTTPS.
- It reads the other apps’ files and can never change them.
- Everyone with an account can read every task. Give accounts only to people who may know what the business is working on.

## Who can see what

| | Manager | Member | Read only |
| --- | :---: | :---: | :---: |
| All tasks, notes and history | ✓ | ✓ | ✓ |
| All sales, with quantities and where they stand | ✓ | ✓ | ✓ |
| Vendor names, and customer names if Ledger shares them | ✓ | ✓ | ✓ |
| Amounts in tasks about a bill or a payment | ✓ | ✓ | ✓ |
| Take, finish, block and add tasks, and write notes | ✓ | ✓ | |
| Change tasks that belong to other people | ✓ | | |
| Add and disable accounts, and set duties | ✓ | | |

Nobody sees these in Workflow, because they never get there: customer invoices and credits, the prices in a [Sales export](setup.md#add-a-sales-export), and the passwords of other people.

A duty decides which tasks are listed first. It is not a lock. Someone without the **Payables clerk** duty can still read bill tasks under **All work**.

## Signing in

- Every person has an account of their own. It is separate from the accounts in the other apps.
- A password needs at least 12 characters. Workflow stores only a scrambled form of it (scrypt with a random salt), which cannot be turned back into the password.
- After 8 wrong tries, a name has to wait a minute.
- People stay signed in for 8 hours at most. A restart of Workflow signs everyone out.
- A manager can disable an account, which signs the person out at once.
- Changing a password signs that person out on every device.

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
| Starts the backup on Windows, and sets it up the first time | Sends your records anywhere |
| Opens your browser when you start it | Shows your records to someone who has not signed in |

It is less than 5,000 lines of readable code and uses no packages from other people, so there is little that could hide something. The Windows setup downloads Node.js and Python from their official sites if they are missing, and checks the fingerprint of each file before it uses it.

## Protection against other websites

A website that somebody has open in another tab cannot read or change anything in Workflow.

- Workflow only answers when it is addressed by its exact name.
- A change is accepted only from Workflow’s own page.
- The sign-in cookie is invisible to scripts and is never sent along from another site.
- The page loads nothing from elsewhere, runs only its own script files and cannot be shown inside another website.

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

Workflow has no screen for deleting a person or a note, because the history is meant to be complete. So do not write anything into a note that does not belong there, such as health details or bank numbers. Backups keep it too.

## Checklist for whoever looks after it

- [ ] Two people have manager access.
- [ ] Everyone has an account of their own. Nobody shares one.
- [ ] Accounts of people who left are disabled.
- [ ] The web address starts with `https://` and opens without a warning.
- [ ] No port on the internet router points at this computer.
- [ ] The last backup is from today, and a copy is kept somewhere else.
- [ ] The computer’s disk is encrypted.

## Report a security problem

Please do not describe it in a public issue. [Report it privately on GitHub](https://github.com/bartytime4life/Workflow/security/advisories/new), so that it can be fixed before others learn about it. Leave out real business data.

**Next:** [the Business Suite](suite.md).
