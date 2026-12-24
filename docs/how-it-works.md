# How it works

![Browsers connect to one server, which keeps one database. Workflow and Central Storage Backup are optional.](images/how-it-works.png)

One Node.js program serves the pages and keeps the records. There is no build step, no package to download and no outside service.

## Where things are

| What | Where |
| --- | --- |
| Program | The Training folder. With the suite, `%LOCALAPPDATA%\Programs\Business Suite\Continuing Education & Training` |
| Records and accounts | `training.sqlite` in `Business Suite Data\Training` in your user folder, or in `TRAINING_HOME` |
| Who is signed in | The server's memory. A restart signs everyone out |
| Unsaved forms | The browser, and `Central Storage Backups\Drafts` on the server computer |

The sample keeps everything in memory and writes none of these.

## What each status means

| Status | Meaning |
| --- | --- |
| **Overdue** | The due date is before today |
| **Due soon** | Due today or within 30 days |
| **Assigned** | First training, due later than that |
| **Current** | Passed, with no renewal or one more than 30 days away |
| **Ended** | Excused, or the person or course is archived |

Someone can be **Due soon** and still qualified: a pass counts until its renewal date has gone by.

## Dates and hours

- The next date is the day of the pass plus the course's renewal days. Renewing early or late starts a new count from that day.
- A retry adds no hours and moves nothing. An earlier pass still counts until its date.
- `0` renewal days means the pass never runs out.
- If two requirements name the same course, the shorter time to finish applies.
- Voiding the latest pass brings back the date of the pass before it, or the first deadline.

The day comes from the server's clock.

## The library

The programs come with the app and can't be edited. **Add to Courses** makes your own copy of the title, hours and renewal. An app update can improve a lesson, but never changes your courses.

## Two people, one record

Every page knows which version of the records it was made from. If somebody saves first, your save is refused with **Records changed. Refresh before saving.** Nothing is overwritten without you seeing it.

Each change is stored with the account and the time. Voids, moved dates and ended assignments show on the transcript with who did them. Someone with access to the file could alter it, so it is not a tamper-proof audit log.

## Limits

All records load together, which suits one small business. Try it with your own amount of history before relying on it for more. Run one server for each register.

The matrix follows your dates and nothing else. It doesn't check the law, accredit a course or decide that someone may do a job.

**Next:** [how the suite connects](suite.md) or [security](security.md).
