# How it works

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.png">
  <img alt="Demand Desk, Purchasing, Shipping and Ledger each publish their own files into one shared folder. Operations checks the files, links the records and compares them. Your team works through the list and fixes problems in the app that owns the record." src="assets/how-it-works-light.png" width="860">
</picture></p>

Operations keeps no records of its own. Each time you open the page or select **Refresh**, it reads the files the other apps have shared and works everything out again from the start.

1. **It reads the site.** `site.json` names the business, its time zone and its currency.
2. **It checks the files.** Each app has its own folder under `outbox`. A file that fails a check is not used.
3. **It takes the latest version of each record** and keeps the earlier ones as history.
4. **It links records by number.** A bill names its purchase order, the order names its material requirement, and the requirement names the sale. Names and descriptions are only for display.
5. **It runs the checks** and lists what disagrees, most urgent first.

[Metrics and reports](reports.md) explains each number on the page and what you can save.

## How a file earns trust

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/feed-check-dark.png">
  <img alt="Eight checks on every shared file: the right site, nothing missing, no gaps in file numbers, same size, same contents, every row readable, history in order and sensible values. If all pass the app is verified. If one fails the app is rejected and the others still work." src="assets/feed-check-light.png" width="860">
</picture></p>

Each app lists its files in a `manifest.json` with the size, row count and SHA-256 fingerprint of each one. Operations compares the files with that list before it uses a single number.

- **One failure rejects that app's whole feed.** Using half of a feed could hide the very record that matters.
- **The other apps carry on.** Checks that need the rejected app show **Unavailable**.
- **A file may be caught halfway.** An app can be between saving a file and updating its list. Refresh a moment later.
- **Unfinished files are ignored.** Their names end in `.partial`.

> [!NOTE]
> These checks catch damaged, missing and altered files. They cannot catch a record that an app never shared, a mistake made inside an app, or a change to a file and its list together.

The **Evidence SHA-256** at the foot of the page is a fingerprint of everything a review read. The same records on the same date always give the same fingerprint, so two people can confirm they looked at the same thing. It is not a signature.

## A check that cannot see says so

| State | Meaning |
| --- | --- |
| **Checked** | The check had everything it needs. |
| **Partial** | It ran, with a limit it spells out. |
| **Unavailable** | A record it needs is not shared, so it did not run. |

This matters most when the list is short. An item also disappears when the feed behind it goes missing, so look at **Checks & feeds** before you treat an empty list as good news.

## What it writes

It writes nothing to the other apps, ever. For completeness, this is everything it does write:

| What | Where | When |
| --- | --- | --- |
| [Daily summary](reports.md#the-daily-summary) | `reconcile` in the site folder | Only with `--watch` |
| Your current tab, filters and search text | The browser and `Central Storage Backups\Drafts` | Suite installations on Windows. Also in Google Drive if you connected draft sync. |
| CSV and JSON exports | Your Downloads folder | When you select **Export review** |

On Windows, a normal start also asks the backup app to run. [Settings](settings.md#files-and-folders) lists the folders involved.

## What to know about its limits

- **A review is a snapshot.** The four apps save at their own pace, so two of them can be a moment apart.
- **It rereads the full history on every refresh.** That keeps the result easy to trust. On a Linux test machine, 20,000 record changes took about half a second. More history takes longer, and so does Windows. [How that was measured](verification.md#size-test)
- **It works in US dollars.** A site in another currency is refused.
- **It does not decide anything.** There is no approve or dismiss button. The result of a review belongs in the app that owns the record.

## Which versions work together

The shared file format is [contract 0.2.3](alignment/README.md), and Operations also reads older 0.2 files. An older Shipping version may share arrivals and shipments without the links that returns need. [Tests against the real apps](verification.md) records which versions were run together.

The format was agreed in [Demand Desk #24](https://github.com/bartytime4life/B.A.R.T.A/commit/baf1a6fe84640bffac58b10fd1d98629ba6795b5), [Ledger #45](https://github.com/bartytime4life/B.A.R.T.A/commit/1bb512717f682c4ab0de886568b39f7fd99a26d4) and [Purchasing #20](https://github.com/bartytime4life/B.A.R.T.A/commit/3737f653f0ec065798caa0a462ef5d92a434cfa2). [Shipping #2](https://github.com/bartytime4life/B.A.R.T.A/commit/8f83ad95d2afa664adc9e85e40f13f9f9a05f1ea) and older 0.2 files still work. Never edit a site's version or a manifest to turn a feature on.

**Next:** [what each check means](checks.md) or [connect your site](connect.md).
