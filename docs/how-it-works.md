# How it works

Central is a small Windows app. A scheduled task runs it, so its window can stay closed.

## How a backup is made

![Find the apps, copy while they run, test, pack, unpack again and keep. If any step fails there is no new ZIP.](images/archive-steps.png)

1. **Find.** It looks for each app beside its own folder, and in the places the apps have registered. If something it protected last time is gone, it stops.
2. **Copy.** Databases are copied with SQLite's online backup, so open apps carry on. Other files are read twice, and the run stops if one changed in between.
3. **Test.** Each copied database gets an integrity check. Signed-in sessions are removed from the copy.
4. **Pack.** Everything goes into one ZIP, with a list of SHA-256 fingerprints.
5. **Unpack.** The ZIP is opened again and every file and database is compared.
6. **Keep.** Only now does it get its final name. Then the second copies are made and compared, if you use them.

## Why it fails when an app is missing

A backup that quietly saves less is worse than one that complains. Central remembers which apps and databases were in the last good set. If one is gone, it makes no new ZIP and names what is missing. The older ZIPs stay as they are.

The dated copies that some apps keep in their own `backups` folder are the exception. The apps delete the oldest of those themselves, so Central doesn't miss them.

That is why [removing an app takes a few extra steps](uninstall.md).

## What it does not copy

- Settings stored only in Windows, passwords for services and encryption keys
- Older ZIPs, code history, caches and installed packages
- Records on another computer, or in an online service

## Try the real thing with sample data

`python docs/recovery_demo.py` makes a small database, backs it up while it is open, changes it and gets the old value back. [Walk through it](tour.md#run-a-real-recovery-with-sample-data).

**Next:** [updates](updates.md) or [the Business Suite](suite.md).
