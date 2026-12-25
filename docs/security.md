# Security and privacy

> [!IMPORTANT]
> Sign-in protects the app, not the file. Someone who can open the Windows or Linux account that runs it can still copy the database. Lock that account, and turn on disk encryption.

| Question | Answer |
| --- | --- |
| Where do records go? | They stay on the computer that runs the app. There are no trackers, ads or cloud accounts |
| Who can reach it? | Only that computer. The app doesn't answer the network |
| Who can see injuries? | Only owners, and people an owner gave injury access |
| Can I see who made a change? | Yes. The activity log has the username, time and note. Changes from before sign-in was added have no name |
| Is the database encrypted? | No. Turn on disk encryption |

## Accounts

The first time you open the app, it asks you to create the **owner** account. Do that yourself, before anyone else opens it. Choose your username at the top right to manage accounts.

| Can see | Register, training and chemicals | Injury log and injury answers | Accounts |
| --- | --- | --- | --- |
| **Everything, and manages accounts** (owner) | Yes | Yes | Yes |
| **Everything, with injuries** | Yes | Yes | No |
| **Everything except injuries** | Yes | No | No |

- The server decides this, not the page. Someone without injury access never receives the answers, the injury activity, the hours worked or the OSHA deadlines.
- **Everyone who signs in can read an incident's title, details and notes.** Keep who was hurt, and how, in the injury check.
- Changing someone's access or password, or switching them off, signs them out at once.
- You are signed out after 8 hours, and when the app restarts. Sign out when others use the same computer.
- After eight wrong passwords for a name in a minute, that name has to wait.

### Forgotten passwords

An owner can set a new password for anyone else, so **make a second owner on the first day**.

If no owner can sign in, [stop the app](uninstall.md#stop-the-app) and run this in the program folder, with the same `SAFETY_HOME` if you set one:

```sh
node server.mjs --forget-accounts
```

It removes every account and keeps every record. Open the app at once and create a new owner. Anyone who can run this could already read the file, which is why the computer's own account matters.

## What leaves the computer

- **A Workflow task**, only when someone confirms it: the record number, due date and urgency. [Details](suite.md).
- **Backups**, if you copy them somewhere else. They hold everything.
- **Drafts**, if you mirror them to Google Drive. Injury answers are never in them.
- **Exports and printed logs**, wherever you put them.

## What the app does

- Refuses requests that come from another address or another website.
- Refuses to save over a change made in another tab.
- Makes exported text safe to open in a spreadsheet, so a note can't run as a formula.
- Keeps injury details out of the activity log.
- Stores passwords only as salted scrypt hashes.

## What you should do

- Run it on a private computer under its own Windows or Linux account, and lock the screen when you leave.
- Don't put a web server or tunnel in front of it. It would open every record to whoever finds it.
- Keep medical details that the log doesn't need out of it.
- Protect backups, exports and printed logs like personnel files.
- Keep `WF_PASSWORD` out of files you share.

## Not a compliance system

It keeps track of follow-up. It doesn't file anything with an agency, judge your case or prove that you comply. Get advice when a case is unclear.
