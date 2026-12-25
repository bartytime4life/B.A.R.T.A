# Security and privacy

Training is for one business and people who trust each other.

| Question | Answer |
| --- | --- |
| Where do records go? | They stay on the computer that runs the app. There are no trackers, ads or cloud accounts |
| Who can reach it? | Only that computer, until you add [a private HTTPS address](install.md#use-it-from-phones-and-other-computers) |
| Who can see what? | A learner sees only their own record. Every other account sees every person, result and hour |
| How long does a sign-in last? | Eight hours, or until the app restarts |
| Is the database encrypted? | No. Turn on disk encryption, and limit who can use the account |

## Roles

![Viewers read everything, members do the daily work, and managers also correct, import, archive and run accounts. Learners see only their own record](images/roles.png)

| Can | Learner | Viewer | Member | Manager |
| --- | --- | --- | --- | --- |
| Read and print their own transcript, answer their lessons | ✓ | | | |
| Read, print transcripts, export CSV | | ✓ | ✓ | ✓ |
| Add and edit people and courses, assign, record results and classes, review answers | | | ✓ | ✓ |
| Void, change or end assignments, archive, import, set requirements | | | | ✓ |
| Add, disable and reset accounts, see backup status, run the Workflow test | | | | ✓ |

A role is set when you add the account. To change it, add a new account and disable the old one.

## Learners

![A learner's page with their hours, courses, due dates and history](images/my-training.png)

A learner account belongs to one person in **People**. It opens **My training**: their hours, courses, due dates, history and the lessons for their courses. It shows no other person. A learner can change their password and [answer a lesson's questions](user-guide.md#review-a-learners-answers), and nothing else.

1. **People > Transcript > Add sign-in.** Choose a username and a first password.
2. Give them the password in person. They have to choose their own before anything opens.
3. To sign in from a phone, Training needs [a private HTTPS address](install.md#use-it-from-phones-and-other-computers). In Employee Portal, add that address under **Apps and links**.

Reasons for a moved, ended or voided entry are on the learner's page, without the name of who wrote them. Each person can have one account. Archiving the person closes it, and restoring opens it again.

After a rollback to a version before 0.5, learner accounts can't sign in. They work again after the next update.

## Passwords

- **Account > Change password** changes your own and signs you out everywhere.
- **Account > Reset password** gives someone else a temporary one and signs them out. They have to choose their own before anything opens. A manager can't see anyone's password.
- An account that Maintenance or Compliance & Safety signs in with stops working after a reset. Sign in with it once, choose the final password and put that in the other app's settings.
- After eight tries for one name within a minute, wait a minute.

> [!WARNING]
> Make a second manager on the first day. If the **only** manager forgets the password, someone at the computer that runs Training has to open a command window in the program folder and run the line below, with the manager's username.
>
> `node server.mjs --reset-password alex`
>
> It prints a temporary password. Anyone who can use that computer's account can do this, so lock the screen.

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
