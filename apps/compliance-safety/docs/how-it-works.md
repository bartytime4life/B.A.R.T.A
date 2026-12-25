# How it works

![A browser on the same computer connects to one server, which keeps one database. Workflow and Central Storage Backup are optional.](images/how-it-works.png)

One Node.js program serves the pages and keeps the records. There is no build step, no package to download and no outside service.

## Where things are

| What | Where |
| --- | --- |
| Program | The app's folder. With the suite, `%LOCALAPPDATA%\Programs\Business Suite\Compliance & Safety` |
| Records | `safety.sqlite` in `Business Suite Data\Safety` in your user folder, or in `SAFETY_HOME` |
| Unsaved forms | The browser, and `Central Storage Backups\Drafts` in your user folder |

The sample keeps everything in memory and writes none of these.

## Record numbers

| Starts with | Is |
| --- | --- |
| `CS-` | A record in the register, of any type |
| `EMP-` `TRN-` `CERT-` | A person, a course, one person's training |
| `CHEM-` `YEAR-` | A chemical, a year's hours worked |

## Two tabs, one register

Every page knows which version of the register it was made from. If another tab saved first, your save is refused with **Register changed. Reload and review before retrying.** Nothing is overwritten without you seeing it.

Every change is also added to the activity log with its time, its note and who made it. Someone with access to the file could alter it, so it is not a tamper-proof audit log.

For injuries, the activity log says that details changed, never what they are.

## Dates

- **Overdue** means that the due date is before today on this computer's calendar. Something due today isn't overdue.
- A review that repeats after a number of days counts from the closing day. Monthly and yearly ones keep to the day of the due date.
- Training expires a number of calendar months after the training date.
- OSHA deadlines count hours from when you learned of the event, in this computer's time zone.

Nothing runs in the background. There are no e-mails or pop-ups, so somebody has to open the app.

## Limits

All records load together, which suits one site. Try it with your own amount of history before relying on it for more. Run one server for each register.

A closed record shows that someone closed it. It doesn't prove that you comply with a rule.

**Next:** [how the suite connects](suite.md) or [security](security.md).
