# Operator handoff

Print this page for the person responsible for the PC. Keep the filled copy with your internal records. Never include passwords, access tokens or customer details in a public issue.

| Record before making changes | Site notes |
| --- | --- |
| PC, Windows account and person responsible | ______________________________ |
| Program folder and installation method (ZIP, Git or suite) | ______________________________ |
| Data folder, active desk ID and publishing desk ID | ______________________________ |
| Database, backup location and last verified copy | ______________________________ |
| Shared site, Week 1 Monday, time zone and currency | ______________________________ |
| One known sale ID, quantity outstanding and stock count | ______________________________ |

## Find the right files

Check Windows **Edit environment variables for your account** and the paths shown by `uninstall.cmd`. Answer **n** at the prompt to inspect without removing the desk. In a linked installation, `monitor-config.json` under `%LOCALAPPDATA%\ProductionDemandDesk` can name a separate program folder (`appRoot`) and original records folder (`root`). Keep both.

| Configuration | Active database | Default backup location |
| --- | --- | --- |
| Standard setup | `desk.sqlite` in the records folder | `backups` in that folder |
| `DESK_DATA_ROOT` only | `desk\desk.sqlite` under the data root | `snapshots\desk` under that root |
| `DESK_DB` set, even with a data root | The specified file | `backups` in the records folder |

`DESK_BACKUP_DIR` overrides the backup column. For manual starts the server folder is the default records folder. Preserve the shared `site.json` and `outbox\desk` even if the database is elsewhere. Check for custom supplier folders too. Keep live SQLite files on a local disk outside sync services.

## Before the first live order

1. [Install](install.md) once. Open **Production Demand Desk** from Start and check the expected desk name. If an existing shop looks empty, stop. Compare the paths above before creating anything.
2. Turn on [sign-in](administration.md#sign-in-and-the-change-record) before entering real data. Give planners and administrators the roles they need. Check that the person covering the next shift can sign in.
3. Confirm product units, opening balances by location, lead times, weekly minutes and currency. Compare a small build preview against a physical count. Leave the preview without recording a build unless it happened.
4. In **Settings → Backups**, choose **Back up now**. Verify the newest successful copy. A records download is for analysis and cannot restore a database.
5. For a standalone desk, stop here. For a shared site, check the [connection sequence](connect-apps.md) before choosing the permanent publisher.

## Verify a suite handoff

Use an isolated test site for practice. For an existing installation follow one real order without reposting it.

| Trace | What to verify | If it differs |
| --- | --- | --- |
| Sales → Desk | The source order and line appear once in **Sales & POS** | Check product names, due week, desk ID and both apps’ token settings |
| Desk → Purchasing | An uncovered need has an `MR-` number. Check `stock_from` before subtracting stock | Match item IDs and check whether orders are issued or still drafts |
| Desk → Shipping | Customer, units and the `DS-` sale reference match | Check **Settings → Export files** and the publishing site |
| Shipping → Desk | A shipment reduces open units once | Reconcile manual fulfillment before counting the same goods again |
| Ledger → Desk | The chosen shared budget has the expected period and value | Check the sharing setting and any stale-data warning |
| Operations and Workflow | The reader apps show the expected record or task | Check the shared folder and latest published version before editing source data |

## Update, recover or retire

**Update.** Save edits and verify a backup. Run `setup.cmd` in the original Git checkout, or overlay the new ZIP files first if there is no Git checkout. Check the console for a failed download. Reopen the same desk and compare the known order, stock and publishing status. Suite-managed copies follow the [suite update process](install.md#business-suite).

**Undo a mistake on one desk.** Review changes since the desired copy with the operator. Use [Restore this desk](administration.md#restore-a-desk) only after accounting for later entries that will be lost. Reconcile shipments, supplier files and downstream apps separately. A restored desk cannot recall goods or reverse an external invoice.

**Recover a lost database.** Stop the monitor, server and other writers. Preserve the damaged database and any sidecar files together in a separate folder. Copy a verified database backup to the configured database path. Restore the corresponding `outbox\desk` from the same point in time if publishing was enabled. Keep newer files separate. If a matching set is unavailable, pause the recovery and reconcile versions before allowing publication. Reopen and check the known sale, on-hand quantity, latest backup and export status.

**Retire this PC.** Follow [Uninstall](uninstall.md). Confirm the tray and startup shortcut are gone, the database and backup still exist, and any other suite apps still have their scheduled backup. Keep the old copy offline until the replacement is verified. Removing shortcuts alone leaves business data on the PC.
