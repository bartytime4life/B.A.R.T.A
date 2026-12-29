# Back up and recover

One ZIP holds the records of every app. It is made each day at 9 AM while you are signed in, when an app starts and before an update.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/images/graphics/backup-cycle-dark.svg">
  <img alt="How a backup earns the word verified. Five steps: copy every database while the apps run, pack one ZIP, unpack it again, check every file and database, then keep it. A second copy in a cloud folder is optional." src="../docs/images/graphics/backup-cycle-light.svg" width="100%">
</picture>

## Back up now

1. Open **Start > Business Suite > Central Storage Backup**.
2. Choose **Back up now**.
3. Wait for **Local backup verified**. Anything else means it isn't safe yet.

<img src="../apps/Business-Central-storage-Backup/docs/images/backups.png" width="100%" alt="The Central Storage Backup window with recent verified backups of a made-up account">

## Bring something back

| What happened | What to do |
| --- | --- |
| An unfinished form is gone | Open **Drafts** in Central Storage Backup |
| One record is wrong | Correct it in the app. Recover to a new folder only to read the old value |
| An app's records are damaged | Stop typing in it, and follow the [recovery guide](../apps/Business-Central-storage-Backup/docs/recovery.md) |
| The computer is gone | Install on a new one and use a ZIP kept somewhere else |

Recovery writes to a **new** folder and never over your live records.

> [!WARNING]
> The ZIPs aren't encrypted and contain wages, injuries and customers. The first copy is on the same computer, so it doesn't help if the disk fails.

## Once a month

- See that a backup was verified this week.
- Check the free disk space. Old ZIPs are never deleted for you.
- Practice: recover to a new folder and open one record.

[How backups work](../docs/backup-and-recovery.md)
