# Questions before you choose

Short answers for someone deciding whether Operations fits their business.

## What it is

**What does it do?**
It compares the records of four apps and lists what disagrees: a bill for more than arrived, a delivery nobody received into stock, a need that changed after you ordered, a shipment that was cancelled after it left. Each one shows its evidence and who usually sorts it out. [See the tour](tour.md)

**Who is it for?**
Small businesses that buy parts, make or assemble something and ship it, with purchasing, dock and accounting work done by different people. The sample is a bicycle maker.

**Which apps does it read?**
[Demand Desk, Purchasing, Shipping & Receiving and Ledger](suite.md), all part of the same suite. Sales orders come through Demand Desk.

**Can it read QuickBooks, an ERP or a spreadsheet?**
Not today. The shared file format is [documented](alignment/outbox.md), so a connector could be written, but none exists yet.

**Can I try it on my own records first?**
Yes, on a copy that changes nothing. [Demo and pilot plan](demo.md#try-it-on-your-own-orders) has the steps, what to write down and when to stop.

**Do I need all the apps?**
No. Two can be enough. Purchasing and Ledger together run 9 of the checks, and all four apps run 19. [What each combination gives you](suite.md#start-with-the-apps-you-have)

## Trust

**Can it change or delete my records?**
No. It reads files and never opens another app's database. There is no edit, approve or delete button.

**Will it stop a wrong payment?**
It points the bill out. It does not block anything. Someone still has to look at the list before the bill is paid.

**If the list is empty, is everything fine?**
Only as far as it could see. Open **Checks & feeds** to see which checks ran and what each one could not cover. Four of the 23 wait for data that no app shares yet. [What the checks can see](gallery.md#what-the-23-checks-can-see)

**Is the data in these pages real?**
No. Every picture and number uses a fictional business that is built into the app. You can open the same sample yourself.

**How was it tested?**
Automated tests run on Windows and Linux for every change, and it was run against the real apps in a temporary site. [What was tested](verification.md)

## Your data

**Does my data leave the computer?**
Not through Operations. It has no telemetry and makes no internet connection of its own. [Security and privacy](security.md)

**Does it need the internet?**
Not to run. Windows setup may download Node.js and Python once, and automatic updates check GitHub.

**Is there a password?**
No. It answers only on the computer it runs on, so that computer's lock is what protects it.

**What happens to my records if I remove it?**
Nothing. It keeps none of its own. [How to move or remove it](uninstall.md)

**Is my data backed up?**
On Windows, setup adds a daily backup of the installed apps and tests each archive. On Linux you use your own tool. [Which copy brings back what](backups.md)

## Day to day

**How many people can use it?**
Whoever uses that computer. It has no accounts and no access from other devices, apart from [an SSH connection](connect.md#open-it-from-another-computer) set up by someone technical.

**Can I open it on my phone?**
No. The page fits a narrow window on the PC, but the PC is the only place it answers.

**Does it update by itself while I look at it?**
No. Select **Refresh** to read the files again. You decide when the picture changes.

**Can I mark an item as done?**
No. It goes away when the records agree. If you want tasks with owners and notes, [Workflow](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow) turns the items into a task list.

**Is it quick enough for years of records?**
On a 4-core Linux test machine, a refresh read and checked 20,000 record changes in about half a second and 40,000 in about a second. Windows opens many small files more slowly, so expect it to take longer there. [How that was measured](verification.md#size-test)

## Money and terms

**Which currencies?**
US dollars only.

**What does it cost, and may I reuse the code?**
The code is public so you can read it, but the repository does not include a license yet and sets no price. [Ask first](https://bartaaisolutions.com) about using it in your business, reusing it or changing it.

**Who built it, and who helps me?**
[Barta AI Solutions](https://bartaaisolutions.com). Get in touch there about setup or a version for your business. For a public question about the software, open an [issue](https://github.com/bartytime4life/B.A.R.T.A/issues) without any of your own data.

**Next:** [try the sample](install.md#try-the-sample) or [see what it takes to install](install.md).
