# Uninstall and reinstall

Removing Purchasing Manager and erasing business records are separate decisions. The Windows launcher runs the project from its folder. The repository includes no one-click uninstaller.

## Remove Purchasing Manager only

1. **Plan the cutover.** Tell users when writes will stop. Finish open drafts. List outstanding receipts, unposted arrivals, vendor returns and Ledger bills. Record which suite users depend on the Purchasing feed.
2. **Protect the records.** [Take and test a snapshot](Recovery.md). Copy it outside the folder being retired. Preserve the site configuration, history and required exports. The default database and manual copies may sit inside the application folder.
3. **Stop the app.** Use Ctrl+C in its server window. If your administrator runs it as a service, stop that specific service and its restart policy. Verify the old address no longer serves the app. Closing the browser alone leaves the server running.
4. **Disconnect intentionally.** Retire only Purchasing-specific shortcuts, launch entries, proxy routes and environment settings. Document the previous values. Tell other teams when the feed stopped. Their last valid records may remain visible.
5. **Check Central registration.** Inspect the backup panel and the Purchasing Manager entry in `%USERPROFILE%\Central Storage Backups\apps.json` if present. Keep a protected copy before changing configuration. When relocating, retire the old path before registering the new one. Recheck the archive status for remaining apps.
6. **Retire the code.** Move the verified application folder to protected storage for your retention period. Remove the code copy only after you have verified the archive and confirmed no live database, keys, custom settings or uncommitted work depend on it.

## Shared components to retain

| Component | Why it may still be needed |
| --- | --- |
| Site root, `site.json`, outboxes and snapshots | Other apps read the same site identity and history. |
| **Central Storage Backup** task and sibling installation | One Windows task may protect several projects. |
| `%LOCALAPPDATA%\CentralStorage\Node` | Other suite launchers may use this account’s Node runtime. |
| `%LOCALAPPDATA%\Business Central Storage Backup\Runtime` | The backup panel may use this Python runtime. |
| Browser site data and `Central Storage Backups\Drafts` | Unsaved work may be recoverable. Configured sync may also retain copies elsewhere. |

For full suite retirement, inventory every dependent app first. Confirm the final archive can be restored. In Task Scheduler verify the owner and target of **Central Storage Backup** before retiring that task. Retire only dedicated backup files and private runtimes after confirming no remaining consumer. Leave pre-existing system Node and Python installations alone. Coordinate archive, synced draft and business record disposal with the record owner.

## Optional Desk connector

If someone ran `connect-desk.mjs`, that separate checkout has its own changes. Stop it and compare `server.mjs`, `public/index.html`, `public/connect.mjs` and `public/live.mjs` with the pre-connector copy. Restore the original files, preserving later local edits. Remove only connector files created by that installation. Start the Desk and confirm standalone behavior.

## Reinstall

Download a fresh copy. Use [installation](Install.md) and [recovery](Recovery.md) to reconnect the intended database. Start with the same company and latest PO. If first-run setup appears unexpectedly, stop before creating an Admin. Verify the path and user account. Check that the backup panel points to the new installation and that other apps can read a new test record at the test site.
