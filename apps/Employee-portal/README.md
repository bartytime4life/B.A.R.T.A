> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Employee-portal` before running any app-specific commands. Keep existing business records separate.

# Employee Portal

**One front door for the whole crew: what changed, what needs you today, and who to ask.**

![Home page of the sample company: an ice warning, a line with today's shift and events, five things that need an answer, and cards for news, events and birthdays](docs/images/home.png)

*Made-up company and people, from the built-in sample.*

A company intranet that you set up by clicking. It comes with **60 kinds of sections**, from announcements and policies to shift swaps, anonymous reports and a tool library. Switch on what you need, rename it, decide who sees and posts it, and give it your colors. It runs on your own computer, needs no cloud account, and has no dependencies besides Node.js.

[What belongs in a portal](docs/content.md) · [Setup guide](docs/setup.md) · [Install](docs/install.md) · [Security and privacy](docs/security.md) · [Development](docs/development.md)

## Try it

**Without installing anything:** read the [one-page brief](docs/brief.pdf), or download [docs/demo.html](docs/demo.html) (choose **Download raw file**) and open it. Pick another person at the top to see the portal through their eyes.

**The real app with the same sample:** install [Node.js 24](https://nodejs.org/) or newer, then run **Demo.cmd** on Windows, or `node server.mjs --demo` anywhere. Open <http://127.0.0.1:4431>. Everything resets when it stops.

**Your own portal:** run **Launch.cmd** or `node server.mjs`, open <http://127.0.0.1:4430> and choose what kind of workplace you have. [Install](docs/install.md) covers phones and other computers.

## What makes it different

| | |
| --- | --- |
| **Your day on a line** | The home page opens with your shift, today's events, your reservations and lunch, on one strip with a “now” marker. |
| **Things that need you** | Policies to confirm, polls, first-week steps. Finished ones disappear. |
| **Life moments** | “I'm having a baby.” “I got hurt at work.” One page with every step, whichever department owns it. |
| **Speak up** | Reports are stored without a name. A private code lets the sender read the reply and answer, also without signing in. |
| **Break-room screen** | A TV turns through news, menu, numbers and kudos. It never shows requests or anything meant for one team. |
| **Nobody needs e-mail** | People get a start code on paper and choose a password. |
| **It asks whether it is still true** | Sections can have owners and a review interval. Entries that are due land under **To handle**. |
| **Build your own section** | Choose the fields, layout and abilities. The sample's tool library was made this way. |

![The break-room screen with four measures and their targets](docs/images/screen.png)

## What you can set

![Setup, Sections: each section with a switch, options and order](docs/images/sections.png)

- **Look:** 8 color sets or your own color, 4 typefaces, corners, light or dark, spacing, 1 to 3 columns, logo, cover picture, greeting, day line hours.
- **Each section:** on or off, name, icon, menu group, order, introduction, layout (9 kinds), reactions, comments, sign-up, thumbs-up, who sees it, who posts, approval, names shown or left out, owners, confirmations, review interval, home page, break-room screen.
- **Company:** sites, teams, shifts, your own words for them, values, which contact details coworkers see.
- **Start quickly:** 8 templates, for example shop floor, office, stores, field crews, clinics and nonprofits. A setup file copies everything to another portal.

Each person can also keep cards on top, hide others, and choose a text size and light or dark.

## With B.A.R.T.A, the business suite

It works alone. Inside [B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A) it is the page people open first. **Setup, B.A.R.T.A** connects it:

| | |
| --- | --- |
| **App tiles** | One click adds a tile for each of the other apps. A tile says when its app isn't running. |
| **Requests become tasks** | Switch it on for time off, expenses or help. Each open request puts one task into Workflow, and answering it closes the task. |
| **Your Workflow tasks** | People see their own open tasks under “things that need you”. |
| **Time sheets** | Approved hours go to Payroll as a file. [How it works](docs/setup.md#time-sheets) |
| **E-mail** | Alerts, and news that a request is waiting or answered, through your own mail server. |
| **Backups and updates** | The [suite's setup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/install.md) installs the portal, backs it up daily and keeps it up to date. [How to add it](docs/install.md#with-the-business-suite). |

A task or a request e-mail names the section and nothing else. Reports without a name never send either. [How to connect it](docs/setup.md#connect-it-to-barta)

Each app stays the owner of its records: courses in Continuing Education & Training, incidents in Compliance & Safety, tasks in Workflow. **There is no single sign-on.** People sign in to each app with the account they have there.

## Know before you rely on it

- **Administrators can read requests and reports**, also in sections with other owners. [What anonymous means here](docs/security.md#what-anonymous-means-here).
- **An alert is a page, not a siren.** It can send an e-mail if you connect a mail server, but no text message and no phone call.
- **Not a payroll or HR record.** It takes hours in, but works out no pay and tracks no leave balances. [Payroll](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Payroll) does both. Keep pay stubs, bank details and medical details out of it.
- **English only**, though you can write entries in any language.
- **Built for one company of up to a few hundred people.** It loads everything a person may see at once.
