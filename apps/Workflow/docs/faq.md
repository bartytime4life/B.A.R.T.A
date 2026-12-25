# Questions and answers

Short answers for people who are deciding whether Workflow fits, and for people who just started with it.

- [Is it right for us?](#is-it-right-for-us)
- [Setting it up](#setting-it-up)
- [Every day](#every-day)
- [Our data](#our-data)

## Is it right for us?

### Who is it for?

Small manufacturers and workshops that buy parts, build or assemble something, ship it and pay vendors, and where several people depend on each other’s work. If one person does everything, a paper list may be enough. As soon as a late part can surprise three people, Workflow helps.

### What does it do that a task app does not?

A normal task app knows what people type into it. Workflow finds the work by itself in the records of your other apps, gives it to the right duty and notices when it is done. Nobody has to remember to tick a box, and nothing is forgotten because nobody wrote it down.

### Do we need all the other apps?

No. It works alone, for tasks you type in. It gets better with each app you connect. [This table](suite.md#which-ones-do-you-need) shows what each one adds.

### Can we use it with the software we already have?

Only if that software can write files in the [shared format](alignment/README.md). The format is open and documented, so a developer can connect another system. There is no ready-made link to other products. You can still use Workflow for tasks you type in.

### Can we try it with real records before we decide?

Yes. Workflow only reads the shared files and never changes them, so you can connect it, look around for a week and [remove it](uninstall.md) again. The other apps do not notice.

### How many people can use it?

There is no built-in limit on accounts. It is made for the team of one business in one place, not for hundreds of people in several countries.

### What can it not do?

- It sends no text messages or phone notifications. Email is off until you [set it up](settings.md#optional-email), and covers only paperwork. People open the page, which stays up to date by itself.
- It works in English and with US dollars.
- It follows one business at a time. For a second one, run a second Workflow.
- It has no Gantt chart, no time tracking and no chat.
- Its rules cannot be changed on a settings page. They are [written down](tasks.md) and part of the program.
- It cannot see [facts that no app shares](tasks.md#what-workflow-cannot-see), such as customer credits or finished stock.

### Does it use artificial intelligence?

Not for the tasks. Each one comes from a fixed rule that anyone can [read and check](tasks.md).

There is one optional helper. [Ask Qwen](user-guide.md#ask-qwen) answers questions about text you give it, for example to turn a note into a checklist. It runs on your own computer, sees no records and changes nothing. You do not have to set it up, and you can [switch it off](settings.md#the-local-assistant).

### Can repairs, safety and training be on the same list?

Yes. Maintenance, Compliance & Safety, and Continuing Education & Training can [send their tasks](suite.md#tasks-from-other-apps) to Workflow. A leaking machine, a safety review and an expiring certificate then stand next to the late delivery, and nobody has to look in four places.

### What does it cost, and who can help us?

[Barta AI Solutions](https://bartaaisolutions.com) builds Workflow. Ask there about prices, setup or a version for your business. The code is public so that you can read it and try it, but the repository has no license yet. Ask first about reuse or changes.

## Setting it up

### What do we need?

One Windows or Linux computer that is on while people work, and a browser for everyone else. There is nothing to install on phones or other computers. [Before you start](install.md#before-you-start) lists the details.

### Does it run on a Mac?

As a visitor, yes. Any current browser works. Running Workflow itself on a Mac has not been tested, and there is no installer for it.

### Do we need the internet?

Only to download and update it. After that, Workflow and the shared folder stay on your own network. Nothing is loaded from the internet while you use it. If you set up [paperwork email](settings.md#optional-email), Workflow also connects to your mail server.

### Can we use it from home or on the road?

Yes, through your company’s VPN. [Do not open it to the internet](security.md#keep-it-inside-your-network).

### Why does Windows warn about the installer?

Because the setup script is not signed with a paid certificate yet. It is short enough to read in Notepad. [Compare its checksum](install.md#check-the-download) to be sure that you have the original.

### Does it slow down the other apps?

No. It reads their finished files every five minutes and does not touch their databases.

## Every day

### Do people have to stop using the other apps?

No. Workflow says **what** to do next. The work is still done in Purchasing, Shipping, Demand Desk, Sales or Ledger. A link in each task opens the right one.

### Why is my list empty?

Either everything is done, or you have no duty yet. A manager gives you one under **Team**. Look under **All work** to see everything.

### Why does a finished job still show?

The app that owns the record has not shared it yet, or the record is not in its final status. Check it there, then select **Refresh**.

### Can I add my own tasks?

Yes. Select **New task**. You can add a due date, a duty and a record number, and repeat it every week, month or year. These tasks wait for you to select **Mark done**.

### What happens when somebody is ill or leaves?

A manager hands their tasks to someone else, or disables the account, which returns the open tasks to the team. Notes and history stay.

### Can managers see who did what?

Yes, and so can everyone else. Each task shows who took it, who wrote a note and who closed it. It is a record of the work, not a performance report. Workflow has no rankings and measures no times.

## Our data

### Where is it stored?

In one file on your own computer. There is no cloud service behind Workflow. [How it works](how-it-works.md#what-it-stores) lists what is in it.

### Who can see our prices and customers?

Everyone with a Workflow account sees quantities, vendor names and customer names in the tasks. Amounts appear only in tasks about a bill or a payment. Prices from a Sales export are never shown. See [who can see what](security.md#who-can-see-what).

### Does it send anything to the maker?

No. Workflow has no tracking and no advertising, and it does not contact any server of ours. The Windows updater asks GitHub whether there is a new version, and that is all.

### Can we get our data out?

Yes. **Export CSV** saves the list as a spreadsheet at any time. The complete data is a standard SQLite file that many programs can open, and the shared files are plain text.

### What if this project ends one day?

What you have keeps running. There is no license server and no online account that could switch it off. The whole program is on your computer in readable form.

### Is there a backup?

On Windows, yes, every day and at every start. On Linux you [copy one folder](backup-and-updates.md#linux).

**Next:** [take the tour](tour.md) or [install it](install.md).
