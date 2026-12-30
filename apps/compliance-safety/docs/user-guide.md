# User guide

![Nine open sample records on a time line. Two are overdue and seven are due within the next 19 days. Each has one owner.](images/due-dates.png)

- [Start the day](#start-the-day) · [Add a record](#add-a-record) · [Bring in a list](#bring-in-a-list) · [Follow it up and close it](#follow-it-up-and-close-it) · [Checklists](#checklists) · [Reviews that repeat](#reviews-that-repeat)
- [Incidents and injuries](#incidents-and-injuries) · [Corrective actions](#corrective-actions) · [Training](#training) · [Chemicals](#chemicals)
- [Find and export](#find-and-export) · [Fix a mistake](#fix-a-mistake) · [Unsaved work](#unsaved-work)

## Start the day

Sign in with the account an owner made for you. Your username is at the top right, where you can change your password and sign out.

**Register** shows four numbers: active records, overdue, due within 7 days, and closed. Choose one to see only those. The list is sorted by due date.

Notices above them point at injuries nobody has checked, OSHA deadlines, training that is late and chemicals without a data sheet. Choose a notice to go there.

The day comes from this computer's clock. If a page stayed open overnight, refresh it.

## Add a record

Choose **+ New record**.

| Type | Use it for |
| --- | --- |
| **Incident** | Something happened. It also asks whether anyone was hurt |
| **Near miss** | Something almost happened |
| **Hazard** | Something could go wrong |
| **Inspection** | A check that someone does, once or on a schedule |
| **Obligation** | A permit, agreement or review with a due date |
| **Action** | A fix that follows from another record |

Give it one owner. **Record date** is the day it happened, or the day you entered an obligation. **Related reference** can hold a number from another app, such as an equipment tag or a purchase order.

Check before you save: only the owner, the due date and an inspection's checklist can be changed afterwards.

Everyone who signs in can read the title and details. For an incident, leave out who was hurt and how. The injury check asks for that.

## Bring in a list

If your open inspections and obligations are in a spreadsheet, use **Switch to B.A.R.T.A** on the B.A.R.T.A page. The [guide](../../../wiki/Switch-to-BARTA.md) checks the file, then an owner reviews it here and chooses **Import these records**.

- It takes inspections, obligations, hazards and actions that are still open. Closed ones stay in the old list.
- **Incidents never come this way**, because they can say who was hurt. The guide counts them, and you enter them yourself with the injury check.
- A later import adds what is new. It updates an owner, due date or priority that you haven't changed here, and it doesn't bring back a record you closed.
- To take the newest import back, open **Activity log** and choose **Undo the last import**. Any record with a note, a change or an action since stays, and the log names it.

## Follow it up and close it

![The press guard inspection with its owner, dates, a box for progress notes or closure evidence, and its activity](images/record.png)

- **Add note** records progress. The record stays open, and overdue if it was.
- **Start work** marks it **In progress**.
- **Change owner or due date** needs a reason, which is kept.
- **Close record** needs a note. Say what was done and where the evidence is, such as a photo's file name or a signed form. The app keeps text, not files.

A closed record can't be reopened.

## Checklists

An inspection can have up to 40 items. Enter them one per line when you make the record, or later with **Add a checklist**.

1. Open the inspection and answer each item with **OK**, **Problem** or **Not needed**. A problem needs a note.
2. Choose **Save checklist**. You can stop halfway and finish later.
3. Choose **Add action** beside a saved problem to give the fix its own owner and due date.

The inspection can't close until every item is answered. If it repeats, the next one starts with the same items and no answers. **Change the checklist** keeps the answers of the items you didn't change.

## Reviews that repeat

![A sample inspection was due yesterday. It is closed today, so the next one is due 30 days from today.](images/next-review.png)

Closing an inspection or obligation that repeats opens the next one. The two records link to each other.

| Repeat | The next one is due |
| --- | --- |
| 7, 30, 90 or 365 days after closing | That many days after **the day you closed it** |
| Every month, 3 months, 6 months or year | On the same day of the month as **the due date**. If you close it so late that the next date has passed too, that one is skipped |

A review due on the 31st falls on the last day of a shorter month, then goes back to the 31st. Changing the due date of a monthly or yearly review moves the later ones with it.

The interval can't be changed later, and closing always opens the next one.

## Incidents and injuries

Open **Injury log**. Incidents that nobody has checked are listed under **Was anyone hurt?** Check each one within 7 days of hearing about it.

[Injuries and OSHA](injuries.md) goes through the questions, the deadlines and the yearly totals.

## Corrective actions

Choose **Add action** on an open record. The action gets its own owner and due date. The first record can't close until all its actions are closed.

## Training

![People down the side and courses along the top. Each box says current, expiring, expired, missing or not needed.](training.png)

| Box | Meaning |
| --- | --- |
| **Current** | Trained, and not close to running out |
| **Expires** | Runs out within 30 days |
| **Expired** | Ran out on the date shown |
| **Missing** | The course is needed, and there is no record |
| **Not needed** | The person's department doesn't need it |

- **Record training** takes one course, one date and everyone who was there.
- Choose a course or a person's name to change it. A course with no departments is for everyone, and `0` months means it never expires.
- Choose a training result to remove it, with a reason.
- **No longer works here** takes a person off the list. Their past records stay.

This is a short list for safety courses. [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Continuing-Education-Training) has assignments, hours and transcripts. Connect it, and this page [shows its records instead](suite.md#show-training-from-the-training-app).

## Chemicals

![Three products with where they are kept, the label warning, hazards and data sheet location. The degreaser has no data sheet.](images/chemicals.png)

List each product, where it is kept, the signal word on its label and where the safety data sheet is. A web address becomes a link. Without a location, the product is marked **Missing**.

## Find and export

Search looks in titles, owners, locations, record numbers, references and details. It works together with the four numbers at the top, so choose **Reset** first to search everything.

| Button | Saves |
| --- | --- |
| **Export CSV** on Register | The records you see now |
| **Export CSV** on Activity log | Every change and note |
| **Log CSV** on Injury log | The cases for the chosen year |
| **Print** on Injury log | The same page on paper |

## Fix a mistake

| What happened | What to do |
| --- | --- |
| Wrong owner or due date | **Change owner or due date** |
| Wrong title, location, priority or details | Add a note with the right facts. If that isn't enough, close it with a note and make a new one |
| Record made by mistake | Close it with a note that says so |
| Closed too early | Make a new record that refers to it |
| Wrong injury answers | **Edit injury details**, also after the incident is closed |
| Wrong training record | Choose it in the table and remove it with a reason |
| Wrong person, course or chemical | Choose its name, correct it and save |

## Unsaved work

Forms you started are kept as drafts on this computer. After a restart, open **Drafts**, check the text and save as normal. A draft never becomes a record by itself.

**Injury answers are never kept as drafts.** Finish those in one go. The sample keeps no drafts at all.

**Next:** [injuries and OSHA](injuries.md) or [look up a message](troubleshooting.md).
