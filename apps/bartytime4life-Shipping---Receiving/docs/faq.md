# Questions and answers

- [Before you start](#before-you-start)
- [At the dock](#at-the-dock)
- [Records and privacy](#records-and-privacy)
- [The suite](#the-suite)
- [If something happens](#if-something-happens)

## Before you start

### Who is it for?

Small businesses that make or sell things and have a dock, a door or a table where boxes come and go. It fits best if you buy from vendors, build or stock something, and ship it to customers.

### What does it do that a spreadsheet doesn't?

It already knows what's on order and what's been sold, so people count instead of type. It won't let two people pack the same units. What it records turns up in purchasing, stock and invoicing by itself. And it tells you when the numbers disagree.

### Can I look at it first?

Yes. [The sample dock](../README.md#try-it-in-two-minutes) takes about two minutes, needs no account and touches nothing else on the PC.

To look at the whole suite, get the [demo kit](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest/download/BusinessSuiteDemoKit.zip) (ZIP). Extract it and open **Start here.html**. It has a small example for each app, and works without installing anything.

### What does it need?

A 64-bit PC with Windows 10 or later that stays on while people work. Phones, tablets and other computers only need a browser. The app itself also runs on a Mac or Linux, without the suite's installer and automatic updates. [Details](install.md#on-a-mac-or-linux)

### Does it need the internet?

Only to install and update. Receiving, shipping and everything else carry on without it.

### Does it use AI?

Only if you want it to. **Ask Qwen** answers questions about text you give it, with a model that runs on your own PC. It doesn't see your records or change them. You set it up yourself, and everything else works without it. [Ask Qwen](ask-qwen.md)

### What does it cost?

Prices and terms aren't published. [Ask Barta AI Solutions](https://bartaaisolutions.com/#contact), who make it, and tell them a little about your business.

### Can I use or change the code?

You can read all of it here. There's no license yet, so [ask first](https://bartaaisolutions.com/#contact) before you reuse or change it.

### Is it finished?

It does everything these guides describe, and it's young. [Where it stands](../README.md#where-it-stands) lists what has been tested and what hasn't.

## At the dock

### Can I use it on a phone?

Yes, in the phone's browser. The PC needs a [secure address on your own network](suite.md#phones-and-other-computers) first.

### Can several people use it at once?

Yes. Everyone has their own login, and pages catch up with each other within 15 seconds. If two people go for the last units of an order, the second one is told how many are left.

### Can I use a barcode scanner?

Most scanners type like a keyboard, so they should work in any field. Serial numbers can be scanned one after another into their box, because each may be on its own line. We haven't tried particular models.

### A delivery came without an order. Can I receive it?

Not here. Every arrival belongs to a purchase order or to a shipment that came back. Enter the order in Purchasing Manager, issue it, and it appears under **Expected**.

### Can I ship something that wasn't sold, like a sample?

Enter it in the desk as a sale first. That way the units leave stock and someone knows where they went.

### More arrived than we ordered. What now?

Count again. If it's right, tick **More arrived than expected**. The arrival shows what really came, and someone decides about the extra in Purchasing Manager.

### Can I correct something I saved?

Yes, by cancelling it with a reason and entering it again. The first one stays in the list as cancelled, with the reason, so there's always an answer to “what happened here?”. [Arrivals](receiving.md#fix-a-mistake), [shipments](shipping.md#fix-a-mistake), [returns](returns.md#fix-a-mistake)

### Does it print labels and packing slips?

Labels are printed by [UPS WorldShip or FedEx Ship Manager](carriers.md), with the address already filled in. It doesn't print packing slips.

### Does it tell customers their tracking number?

No. It shows on the shipment and on the order in Sales, and you pass it on.

## Records and privacy

### Where are my records?

In one folder on your PC that you choose, such as `C:\SiteData`. [What goes where](install.md#what-goes-where)

### Does anyone else see them?

Nothing is sent to us or to anyone else. [What leaves the PC](security.md#what-leaves-the-pc)

### Can I get my data out?

At any time, without asking the app. [Your data](your-data.md)

### Can I use OneDrive or Dropbox for the folder?

No, and the app refuses to start there. Those programs copy files while they're being written, which can ruin a database. They're a good place for a [copy of the backup](backup-and-restore.md#keep-a-copy-off-the-pc).

### How many records can it hold?

We tried it with made-up records on our test machine. With 1,000 arrivals and 1,000 shipments, a page took about a tenth of a second. With 5,000 of each it took about two seconds, so a busy dock will notice it slowing down after a while.

### Who changed that?

Each arrival and shipment shows who recorded it. An Admin sees the last 200 changes under **Settings → Changes**.

## The suite

### Do I need all the apps?

No. Purchasing Manager is enough to receive, and the Production Demand Desk is enough to ship. The installer puts them all on the PC, but you can leave the ones you don't need closed. Open the others when they'd save you work. [What each one adds](suite.md)

### Does it work with QuickBooks or other software?

Not directly. It works with the apps of this suite. Its files are plain text in a [documented format](your-data.md#read-the-files-yourself), so someone who programs can connect something else.

### Why do I have to post the receipt in another app?

So that one person counts and another confirms, and stock changes in one place only. If you're a small team, the same person can do both. It takes a few seconds, because everything is filled in.

### Can I run two businesses with it?

Each business needs its own shared folder, and the apps refuse to mix the two. One installation serves one business.

## If something happens

### What if the PC breaks?

Install the suite on another one and [open the last backup](backup-and-restore.md#open-a-backup-of-the-whole-suite). This is why a [copy off the PC](backup-and-restore.md#keep-a-copy-off-the-pc) matters.

### What if another app is closed or broken?

The dock keeps working with what it last knew. [What waits, and what doesn't](suite.md#when-one-is-missing)

### What if you stop working on it?

Your copy keeps running. It needs no server of ours and no account, and your records are in formats that other programs can read. Only the updates would stop.

### How do I get rid of it?

There's no single uninstall button. The [uninstall guide](uninstall.md) goes through it in seven steps, and your records stay unless you delete them yourself.

---

Didn't find yours? Look in [Troubleshooting](troubleshooting.md), or [open an issue](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/issues).
