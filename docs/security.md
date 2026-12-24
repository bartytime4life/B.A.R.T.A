# Security and privacy

Training is for one business and people who trust each other.

| Question | Answer |
| --- | --- |
| Where do records go? | They stay on the computer that runs the app. There are no trackers, ads or cloud accounts |
| Who can reach it? | Only that computer, until you add [a private HTTPS address](install.md#use-it-from-phones-and-other-computers) |
| Who can see what? | Every account sees every person, result and hour |
| How long does a sign-in last? | Eight hours, or until the app restarts |
| Is the database encrypted? | No. Turn on disk encryption, and limit who can use the account |

## Roles

![Viewers read everything, members do the daily work, and managers also correct, import, archive and run accounts](images/roles.png)

| Can | Viewer | Member | Manager |
| --- | --- | --- | --- |
| Read, print transcripts, export CSV | ✓ | ✓ | ✓ |
| Add and edit people and courses, assign, record results and classes | | ✓ | ✓ |
| Void, change or end assignments, archive, import, set requirements | | | ✓ |
| Add and disable accounts, see backup status, run the Workflow test | | | ✓ |

A role is set when you add the account. To change it, add a new account and disable the old one.

## Passwords

- **Account > Change password** changes your own and signs you out everywhere.
- A manager can't see or reset someone else's password. Disable that account and add a new one with another name.
- After eight tries for one name within a minute, wait a minute.

> [!WARNING]
> If the **only** manager forgets the password, there is no way back in through the app. Your records are still in the file, but you would need an older backup whose password you know. Make a second manager on the first day.

## When someone leaves

1. **Account > Disable** their Training account. It signs them out at once.
2. **People > Transcript > Archive** stops their deadlines and keeps the transcript.

## What leaves the computer

- **Workflow tasks**, if you connect it: learner number, course title, due date and urgency. [Details](suite.md#automatic-workflow-handoffs).
- **Backups**, if you copy them somewhere else. They hold everything, including scrambled passwords.
- **Drafts**, if you mirror them to Google Drive.
- **Exports and printed transcripts**, wherever you put them.

## What the app does

- Refuses requests that come from another address or another website.
- Stores passwords only in scrambled form.
- Makes exported text safe to open in a spreadsheet, so a name can't run as a formula.

## What you should do

- Give each person their own account, so the history shows who did what.
- Sign out on shared computers.
- Keep `WF_PASSWORD` out of files you share.
- Don't write medical or personal details in names, reasons or evidence references.
- Keep it off the public internet.
