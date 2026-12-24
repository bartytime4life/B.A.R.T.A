# How it works

![Browsers connect to one server, which keeps one database. Workflow, local AI and Central Storage Backup are optional.](images/how-it-works.png)

One Node.js program serves the pages and keeps the records. There is no build step, no package to download and no outside service. Only [a copy on a web host](godaddy.md) needs a package, for its MySQL database.

## Where things are

| What | Where |
| --- | --- |
| Program | The Maintenance folder. With the suite, `%LOCALAPPDATA%\Programs\Business Suite\Maintenance` |
| Records | `desk.sqlite` in `.maintenance-desk` in your user folder, or in `CMMS_HOME` |
| Who is signed in | The server's memory. A restart signs everyone out |
| Unsaved forms | The browser, and `Central Storage Backups\Drafts` on the server computer |

The sample keeps everything in memory and writes none of these.

## Two people, one record

Every page knows which version of the records it was made from. If somebody saves first, your save is refused with **Records changed. Refresh before trying again.** Nothing is overwritten without you seeing it.

Every accepted change is also added to a list with the user and the date. **History** shows the latest 60. It explains what happened, but someone with access to the file could alter it, so it is not a tamper-proof audit log.

## When work appears by itself

Opening or refreshing the app, or saving a change, looks for work due in the next seven days. Nobody has to run a schedule, but nothing appears while nobody opens the app.

| Kind | Opens when | After it is completed |
| --- | --- | --- |
| **PM** | The service date is seven days away or less | The next date is the completion date plus the interval |
| **Trend** | The estimate is seven days away or less | Waits for a new reading |

A machine has at most one open order of each kind.

## The vibration estimate

![Readings of 3, 5 and 7 mm/s on three days extend to the limit of 10, so a review is due two days after the last one](images/vibration-trend.png)

The app takes the last three readings. If each is higher than the one before, it draws a line from the first to the last and finds where it meets your limit. It rounds up to a whole day and ignores anything more than a year away. A reading at the limit counts as due that day.

In the sample, 3, 5 and 7 rise by 2 a day. Reaching 10 takes another day and a half, so the review is due in two days.

It reads no sensors and knows nothing about bearings, load or speed. Use it as a reminder to look.

## What a repair costs

![Labor and parts for two sample repairs](images/repair-cost.png)

Cost = labor + quantity × the unit cost at the time each part was issued. A unit cost can't be edited, so when a price changes, add a new stock item for the new price. Money is kept in whole cents.

## Limits

All records are one document inside the database and load together, which suits one plant and a small team. Try it with your own amount of history before relying on it for more.

**Next:** [how the suite connects](suite.md) or [security](security.md).
