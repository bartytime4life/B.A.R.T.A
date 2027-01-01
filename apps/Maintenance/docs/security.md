# Security and privacy

Maintenance is for one plant and a small team who trust each other.

| Question | Answer |
| --- | --- |
| Where do records go? | They stay on the computer that runs the app. There are no trackers, ads or cloud accounts |
| Who can reach it? | Only that computer, until you add [a private HTTPS address](install.md#use-it-from-phones-and-other-computers) |
| Who can see what? | Everyone who signs in can see and change every record. Only **owners** can add people or turn them off |
| How long does a sign-in last? | Eight hours, or until the app restarts |
| Is the database encrypted? | No. Turn on disk encryption, and limit who can use the account |

## What the app does

- Refuses requests that come from another address or another website.
- Accepts passwords of 14 or more characters only, and slows down after 30 sign-in attempts in a minute.
- Keeps a salted scrypt hash of each password with the records, never the password. Backups contain the hashes too.
- Signs a person out everywhere when their password changes or an owner turns them off.
- Makes exported notes safe to open in a spreadsheet, so a note can't run as a formula.

## What you should do

- Run it under its own Windows or Linux account. Anyone who can use that account can open the files, or [set a new password](install.md#a-forgotten-password).
- If you still have `CMMS_USERS`, [remove it](install.md#if-you-already-use-cmms_users) after the first start. Keep `WF_PASSWORD` and `CMMS_TRAINING_PASSWORD` out of files you share.
- Protect backups and CSV exports like the records themselves. Neither is encrypted.
- To remove someone's access, choose **Turn off** under **People**. If they are also in `CMMS_USERS`, take them out of it.
- Keep it off the public internet.

## Local AI

Off unless you set `CMMS_MODEL`. When someone chooses **Ask local model**, the app sends the machine's name, the symptoms they typed, its last five readings and the titles and notes of up to five finished jobs to Ollama **on the same computer**. Names that contain "cloud" are refused, but turn off cloud features in Ollama too.

**Ask Qwen** is a separate button for general questions. It sends only your question and the text you put in the excerpt box to Ollama on the same computer. Closing it clears both. Set `SUITE_QWEN_MODEL=off` to turn it off.

The answer is only text. It never changes a record and can be wrong. A qualified person decides, using your own procedures and the manufacturer's guidance.

## Not a safety system

It doesn't control machines, issue permits or verify lockout. The [training warning](suite.md#check-training) repeats what Training says and doesn't authorize anyone. Check the person's qualifications yourself.
