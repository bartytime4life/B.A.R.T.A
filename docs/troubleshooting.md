# Troubleshooting the computer that runs the suite

For whoever looks after the computer. If you only use the apps, start with [When something goes wrong](../wiki/When-Something-Goes-Wrong.md).

## Find the layer first

```mermaid
flowchart TD
    A{Does the B.A.R.T.A page open?} -->|No| B[Start it from the Start menu.<br>Keep its window open]
    A -->|Yes| C{Is the app marked Running?}
    C -->|No| D[Choose Start.<br>Read the message on its line]
    C -->|Yes| E{Does the app show<br>its own records?}
    E -->|No| F[Check its data folder<br>before you type anything]
    E -->|Yes| G{Is something from<br>another app missing?}
    G -->|Yes| H[Look at Checks & feeds<br>in Operations]
    G -->|No| I[Read the app's own<br>troubleshooting page]
```

## Starting

| What you see | Usual reason | What to do |
| --- | --- | --- |
| An app opens empty and asks for a first account | It looks in another folder than before | **Stop.** Don't make an account. Check its folder setting in the [list below](#where-the-records-are) |
| Maintenance won't start from the launcher | It needs names and passwords | Open it with its own `Launch.cmd`, or set `CMMS_USERS` |
| Operations is blocked in the launcher | No shared folder yet | [Connect the apps](../wiki/Connect-the-Apps.md) |
| Accounting is blocked or missing Python | Python isn't set up for it | Run `Launch.cmd` in the Accounting folder once |
| "Port in use" | A copy is already running | Close the other copy. [All ports](architecture.md#every-app-at-a-glance) |
| The clock is wrong, and dates look odd | Windows' clock is off | Correct the clock before you enter records or update |

## Sharing

| What you see | What to do |
| --- | --- |
| Operations or Workflow says a file is missing, altered or out of order | Don't edit the shared folder. Restart the app that owns the file. If it stays, bring back that app's records **and** the shared folder from the same backup |
| "Configured site roots disagree" | Two apps point at different folders. Give them the same one |
| An app refuses to start and names Dropbox, OneDrive or Google Drive | The shared folder is inside a synced folder. Move it to the computer's own disk |
| Sales doesn't show **Send to Desk** | The desk's ID isn't set. Run **Connect the apps** once more |

## Backups and updates

| What you see | What to do |
| --- | --- |
| **Previously protected projects missing** or **databases missing** | Something moved or is gone. Find out what before anything else. Your older ZIPs are safe |
| **Overlapping paths** | One data folder is inside another. Separate them |
| Nothing ran at 9 AM | It runs only while you are signed in. Check **Central Storage Backup** in Task Scheduler |
| An update says **deferred** | Someone changed a program file, or the folder moved. That app waits, the others update |
| "No changes made because backup did not complete" | Fix the backup. Updates carry on by themselves |

[Every backup and installer message](../apps/Business-Central-storage-Backup/docs/troubleshooting.md).

## Where the records are

[Central's list](../apps/Business-Central-storage-Backup/docs/suite.md#where-each-app-keeps-its-records) names each app's folder and the setting that moves it. To see what the backup finds, run this in Central's folder:

```powershell
. .\Ensure-Python.ps1
& (Resolve-CentralPython) live.py check
```

## Each app's own page

[Sales](../apps/Sales/docs/troubleshooting.md) · [Demand Desk](../apps/production-demand-desk/docs/troubleshooting.md) · [Purchasing](../apps/purchasing-manager/docs/help/troubleshooting.md) · [Shipping](../apps/bartytime4life-Shipping---Receiving/docs/troubleshooting.md) · [Accounting](../apps/Accounting/docs/troubleshooting.md) · [Workflow](../apps/Workflow/docs/troubleshooting.md) · [Operations](../apps/Operations/docs/troubleshooting.md) · [Maintenance](../apps/Maintenance/docs/troubleshooting.md) · [Safety](../apps/compliance-safety/docs/troubleshooting.md) · [Training](../apps/Continuing-Education-Training/docs/troubleshooting.md)

**Still stuck?** [Open an issue](https://github.com/bartytime4life/B.A.R.T.A/issues) with the exact message. Issues are public: leave out names, records and private paths, and never attach a backup.
