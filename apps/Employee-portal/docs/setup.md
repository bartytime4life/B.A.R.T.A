# Setup guide

![Setup with the Orchard colors](images/look.png)

## The first hour

1. **Choose a template** at the first start. You can apply another later under **Setup, Sections**. Your entries stay.
2. **Company:** enter sites, teams and shifts first. Entries can then be aimed at them, and the day line knows who works when.
3. **People:** add them one by one, or bring in a CSV. Print the start codes and hand them out.
4. **Look:** colors, logo, greeting. Changes save by themselves.
5. **Sections:** switch off what you won't keep up. An empty page teaches people not to look.
6. **Preview as an employee**, for each site and team.
7. Add one real entry to every section you kept, then invite people.

## Who can do what

| Role | Can |
| --- | --- |
| Employee | Read, answer, sign up, request, and post where everyone may |
| Editor | Also publish in every section that has no owners of its own |
| Owner of a section | Publish there, or handle its requests, whatever their role |
| Administrator | Everything, including setup, people, and reading requests and reports |

## Aim it at the right people

A section or an entry can be for some sites, some teams, or both. With both, a person has to match each. People outside don't see it in lists, search, files or the screen. Editors do see it, marked “Not for your team or site”.

## Ask for confirmation

Choose **Ask each person to confirm they read it** on an entry. **See who** lists names and dates, and gives a CSV. When the meaning changes, tick **Ask everyone to confirm again**. A confirmation shows that someone pressed the button. It isn't a test of whether they understood.

## Build your own section

**Setup, Sections, Add a section, Build your own.** Give it fields: text, dates, numbers, choices, links, files, pictures, people, sites. Then choose a layout and what people can do: react, comment, sign up, reserve, vote it up. Dated layouts sort by the built-in date fields only, so in your own sections put the date in the title if the order matters.

## Requests

Time off, expenses, help and reports are private between the sender and the handlers. Choose handlers under **Options**. With none, only administrators see them. The steps are yours to name. The first is the start and the last means finished.

## Time sheets

Employees enter hours worked and hours off for each day of a week. Someone else approves them, and Payroll from the Business Suite imports the approved hours.

1. In a new portal, switch on **Time sheets** under **Setup, Sections**. In an older one, choose **Add a section** and then **Time sheets**.
2. Under **Options**, choose who handles them and the first day of the week. Use the same day as in Payroll.
3. Under **People**, enter the employee number that Payroll has. Without one, Payroll matches the name, which then has to be the same in both.
4. Employees choose **Enter hours**, for this week or one of the last eight. There is one time sheet for each week.
5. A handler sets each one to **Approved** or **Returned**. Nobody can approve their own hours, not even an administrator. A returned one comes back filled in when the employee enters hours again.
6. After the period ends, a handler chooses **File for Payroll**. It holds the approved weeks that end in the period, and the page names anyone still waiting. In Payroll, open the draft and choose **Import hours**.

The portal doesn't know what Payroll has already paid. If hours are approved late, enter them in an extra payroll.

## Connect it to B.A.R.T.A

Everything is under **Setup, B.A.R.T.A**. The settings below are [environment variables](install.md#settings) on the computer that runs the portal. Restart the portal after a change.

### Tiles for the other apps

**Add a tile for each** puts the other apps under **Apps and links**. Rename them, aim them at a team, or remove the ones you don't use. Each app keeps its own accounts.

If phones and other computers use the portal, they can't open an address that starts with `127.0.0.1`. Give each app its own HTTPS address, then tell the portal, for example `PORTAL_WORKFLOW_URL=https://workflow.example.internal`. The names are `WORKFLOW`, `TRAINING`, `MAINTENANCE`, `SAFETY`, `PAYROLL`, `SALES`, `DESK`, `PURCHASING`, `SHIPPING`, `ACCOUNTING`, `OPERATIONS` and `SUPPORT`.

### Workflow

1. In Workflow, add a person for the portal, such as `portal`, with a password of its own.
2. Set all four: `WF_URL` (`http://127.0.0.1:4370`, or Workflow's HTTPS address), `WF_LOGIN`, `WF_PASSWORD` and `WF_SITE` (the site's code in Workflow). New tasks go to the duty `site_admin`. Set `WF_DUTY` for another one.
3. Restart the portal. **Setup, B.A.R.T.A** says whether it is connected.
4. Under **Sections, Options**, tick **Make a task in Workflow for each open request** where you want it.
5. To show people their own tasks, enter their Workflow username under **People, Change**.

A task closes by itself when the request reaches its last step, or is approved, declined or paid. If a colleague took the task and the portal's account isn't a manager in Workflow, that colleague has to close it. If Workflow is off, tasks wait and are sent later. Keep the same site and account: with another one, the portal stops instead of making every task twice.

### E-mail

1. Ask your mail provider for SMTP access. Many want an app password.
2. Set `PORTAL_SMTP_URL`, such as `smtps://portal%40example.com:password@mail.example.com`, and `PORTAL_MAIL_FROM`, such as `portal@example.com`. Write `@` in a username as `%40`. `smtp://` with port 587 works too, if the server offers encryption.
3. Restart the portal, choose **Send me a test**, then switch on what you want.

An alert goes to everyone it is for who has an address in their profile. People can switch request e-mail and ordinary alerts off under their name. An emergency reaches them anyway. Mail that can't be delivered is tried again for a day. Don't rely on it alone in an emergency.

## Copy the setup

**Backup and transfer, Get the setup file** saves look, sections, options, sites and teams, without people, entries, pictures or passwords. Load it in another portal.
