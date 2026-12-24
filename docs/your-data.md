# Your data

Everything you record belongs to you, and it's kept in a form you can open without this app. The files that the apps share are plain text, so a spreadsheet, a report tool or a short script can use them too.

![Bar chart of units in and out at the sample dock each day from December 11 to 23. The busiest day in was December 17 with 36 units, and the busiest day out was the same day with 12.](images/two-weeks.png)

That chart was made from the [sample dock's](../README.md#try-it-in-two-minutes) shared files. Here's how to get the same numbers from yours.

## Open it in a spreadsheet

The app comes with a small script that writes two spreadsheets, `arrivals.csv` and `shipments.csv`, with a row for each line. It also adds up the units for each day.

Open PowerShell in the app's folder and run this. The first folder is your shared folder, and the second is where the spreadsheets should go:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 `
  docs\examples\to-spreadsheet.mjs C:\SiteData C:\Reports
```

On the sample dock it answers with this, and these are the bars in the chart:

```text
Day            In    Out
2026-12-11     12      0
2026-12-13      0      2
2026-12-17     36     12
2026-12-18      8     10
2026-12-19     22      0
2026-12-20      0      4
2026-12-21      4      0
2026-12-22      2      6
2026-12-23     25      5
Total         109     39
```

Double-click a file to open it in Excel. Run the script again for fresh numbers. It replaces the two spreadsheets, so close them first, and save your own work under another name.

The spreadsheets hold customers' addresses. Keep them as private as the app.

> [!TIP]
> In Excel, choose **Insert → PivotTable**, put **Date** in the rows and **Arrived** in the values, and you have the same totals by day, week or month. Put **Damaged** beside it to see how much of it arrived broken.

## Read the files yourself

Each app writes to its own folder under `outbox`, and lists its files in `manifest.json`. This app's folder is `outbox\shipping`. The script above is a good start: [to-spreadsheet.mjs](examples/to-spreadsheet.mjs) is about a hundred lines without any packages.

Each line in a file is one version of one record:

| Field | Holds |
| --- | --- |
| `type`, `id` | What it is, such as `arrival` and `AV-0001` |
| `rev` | The version. **The highest one is the current one** |
| `at`, `by` | When, and the number of the person who made the change |
| `record` | The record itself |

**An arrival** is anything that came in through the door:

| Field | Holds |
| --- | --- |
| `kind` | `purchase` for a delivery, `customer_return` for goods that came back |
| `status` | `recorded` or `cancelled` |
| `purchase_order` or `shipment` | Where it belongs: the order it was for, or the shipment it came back from |
| `arrived_date`, `carrier`, `tracking` | As entered at the dock |
| `lines` | For each: `item`, `qty`, `damaged_qty`, `lot`, `serials`. Damaged units are included in `qty` |

**A shipment** is anything that went out:

| Field | Holds |
| --- | --- |
| `kind` | `sale` for a customer's order, `vendor_return` for goods sent back |
| `status` | `packed`, `shipped`, `delivered` or `cancelled` |
| `customer` or `vendor`, `ship_to` | Who it's for, by number, and the address |
| `shipped_date` | Empty until it leaves |
| `carrier`, `tracking` | As entered, or from the carrier's program |
| `lines` | For each: `item`, `description`, `qty`, and `demand_signal`, the sale it belongs to |

The names behind numbers such as `VEN-3001` and `CUS-0001` are in the files of Purchasing Manager and Accounting. Every field of every record is listed in the [shared rules](alignment/records.json).

### Three rules

1. **Only read.** Never change, add or delete anything under `outbox`. The apps would notice, and stop using that file.
2. **Go by the list.** Use the files in `manifest.json`, in order, and compare each one's `sha256`. That way you never read half a file or a damaged one.
3. **Keep the highest `rev`** for each `id`, and leave out what's cancelled.

## What isn't in the shared files

Notes from the dock, phone numbers, people's names, and the list of who changed what are only in this app's database, `shipping\shipping.sqlite`. Any SQLite program can open it. Open one of the daily copies in `snapshots\shipping` instead of the live file, so that you can't change anything by accident.

## Take it with you

There's nothing to export before you leave. Copy the shared folder, and you have all of it: the database, every shared file and the daily copies. Sales, Workflow and the three newer apps keep their own records elsewhere. The [uninstall guide](uninstall.md#6-your-records) lists every place.

---

Next: [How it works](how-it-works.md) · [Backup and restore](backup-and-restore.md) · [The suite](suite.md)
