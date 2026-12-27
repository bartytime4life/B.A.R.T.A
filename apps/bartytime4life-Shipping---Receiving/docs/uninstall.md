# Uninstall

There's no single uninstall button yet, and nothing appears under **Settings → Apps** in Windows. The apps live in ordinary folders, so taking them off means deleting those by hand. It's seven short steps, and your records stay until you decide otherwise.

![Taking it off a PC. Make a last backup, close the apps, delete two scheduled tasks, delete the programs, clear the settings. Keep your records and your backups.](images/uninstall.png)

> [!NOTE]
> On December 24, 2026, a script did steps 1 to 4 on a clean Windows machine at GitHub, signed in as an ordinary user. Nothing of the suite was left running, and the records and backups outside the program folders were still there. Nobody has done it by hand on an ordinary office PC yet, so look at each folder before you delete it.

**Only want to stop using this app?** You don't need any of this. Close its window and leave it closed. To take away this app but keep the others, go to [Remove only this app](#remove-only-this-app).

## 1. Make a last backup

1. Open **Start → Business Suite → Central Storage Backup** and choose **Back up now**.
2. Wait for **Local backup verified**.
3. Choose **Open local backups**, and copy the newest ZIP to a USB drive or another PC.

## 2. Close the apps

1. Close the black window of each app.
2. The Production Demand Desk has its own uninstaller. Open its folder, normally `%LOCALAPPDATA%\Programs\Business Suite\Production-demand-desk`, double-click **uninstall.cmd** and type `y`. It stops the desk, removes its shortcuts, and tells you where its records and backups are.
3. Close the Central Storage Backup window.

An app that restarted after an update has no window. The end of the next step takes care of it.

<details>
<summary>The desk has no uninstall.cmd</summary>

Then it's an older copy. Right-click its icon near the clock and choose **Quit**. Press **Windows+R**, type `shell:startup`, press **Enter**, and delete **Production Demand Desk Monitor**. Do the same with `shell:programs` and **Production Demand Desk**.

</details>

## 3. Delete the scheduled tasks

1. Press **Start**, type **Task Scheduler**, and open it.
2. Choose **Task Scheduler Library**.
3. Right-click each of these and choose **Delete**:
   - **Business Suite Updates**, followed by a code for your Windows account
   - **Central Storage Backup**
4. Did you make an app start with Windows? Press **Windows+R**, type `shell:startup`, press **Enter**, and delete its shortcut.
5. Sign out of Windows and back in. Now nothing of the suite is running, and nothing starts it again.

## 4. Delete the programs

Paste each of these into the address bar of File Explorer, check what's there, and delete it.

| Folder | What it is |
| --- | --- |
| `%LOCALAPPDATA%\Programs\Business Suite` | All the apps and the updater |
| `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Business Suite` | The Start menu folder |
| `%LOCALAPPDATA%\CentralStorage` | Node.js, fetched for the apps |
| `%LOCALAPPDATA%\Business Central Storage Backup` | Python, fetched for the apps |
| `%LOCALAPPDATA%\ProductionDemandDesk` | The desk's log and settings. Keep `Exports` if you need the lists in it |

> [!WARNING]
> **Did you ever set up a shared folder?** If not, some apps kept their records inside their own program folder. Look for files ending in `.sqlite` or `.sqlite3` in each one, and move them somewhere safe before you delete it.

If your apps were already in another folder when you ran the installer, it left them there. Delete that folder instead.

Two more folders can be left over. Delete them too, unless you use Python or rclone for something else:

- `%LOCALAPPDATA%\pip` holds parts that Python downloaded.
- `%APPDATA%\rclone` holds the desk's sign-in to Google Drive, OneDrive or Dropbox, if you connected one.

## 5. Clear the settings

1. Press **Start**, type **environment**, and open **Edit environment variables for your account**.
2. Under **User variables**, delete the names ending in `_DATA_ROOT`: `SHIPPING`, `PURCHASING`, `DESK`, `LEDGER`, `SALES`, `OPERATIONS` and `WORKFLOW`.
3. Delete `DESK_POS_TOKEN` and `SALES_DESK_ID` too. If they're there, also delete `PUBLIC_ORIGIN`, `SUITE_QWEN_MODEL`, and any name that starts with `CMMS_`, `SAFETY_`, `TRAINING_`, `PAYROLL_`, `WF_` or `CENTRAL_`.

If phones used the apps, stop the [secure address](suite.md#phones-and-other-computers) too, and remove its certificate from them.

Did someone install Ollama for **Ask Qwen**? It's a separate program with large files of its own. [Take it off](ask-qwen.md#turn-it-off-or-remove-it), unless something else uses it.

## 6. Your records

These are your business records. Many must be kept for years, so ask your accountant before deleting any.

| Folder | What's in it |
| --- | --- |
| Your shared folder, such as `C:\SiteData` | Orders, stock, arrivals, shipments, sales to ship and the books |
| `%USERPROFILE%\.sales`, or an older folder ending in `-sales` | Quotes and orders from Sales |
| `%USERPROFILE%\.workflow` | Tasks and notes from Workflow |
| `%USERPROFILE%\.maintenance-desk` | Equipment, work orders and spare parts from Maintenance |
| `%USERPROFILE%\Business Suite Data` | Incidents and inspections from Compliance & Safety, training records, and the wages and taxes in Payroll |

What this app shared is [readable without the app](your-data.md).

**Coming back one day?** Install the suite again and give **Connect the apps** the same shared folder. Records that you left in place are used again. If you deleted some, put back the records of every app before you open any, not only this one's. [Where each folder goes](backup-and-restore.md#open-a-backup-of-the-whole-suite)

## 7. Your backups

`%USERPROFILE%\Central Storage Backups` holds a ZIP for each backup and the forms that weren't saved. They aren't encrypted, and each ZIP holds everything. Move one to a safe place. Delete the rest once you're sure. If you sent copies to Google Drive, OneDrive or Dropbox, they're in `Central Storage Backups` and `Business Suite Drafts` there.

Each browser also kept unsaved forms. To clear them, open the browser's settings, search for **site data**, and remove what it holds for `127.0.0.1`.

## Remove only this app

The suite's backup remembers every app it has protected, so it has to be told that this one is gone.

1. [Make a last backup](#1-make-a-last-backup), then close this app.
2. Delete `Shipping & Receiving` from the Business Suite folder and from the Start menu folder, and delete the setting `SHIPPING_DATA_ROOT`.
3. In `%USERPROFILE%\Central Storage Backups`, rename `status.json` to `status-old.json`.
4. Open Central Storage Backup and choose **Back up now**. It starts a new list with the apps that are left. If it says **Missing projects/Shipping & Receiving**, remove that entry from `apps.json` in the same folder and try again.

If you skip steps 3 and 4, every backup fails with **Previously protected projects missing**, and [updates stop too](updates.md). That's its safety net against losing an app by accident. Afterwards the update status keeps a line saying that this app was deferred, which does no harm.

If you only want it out of the way, leave the folder where it is and don't start the app. Then there's nothing to clear up.

Running the suite's installer again puts this app back.

**Want to take off one of the others?** Follow its own guide: [Sales](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/uninstall.md), [Purchasing Manager](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/purchasing-manager/docs/help/uninstall.md), [Production Demand Desk](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/production-demand-desk/docs/uninstall.md), [Accounting](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Accounting/docs/uninstall.md), [Operations](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/uninstall.md), [Workflow](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Workflow/docs/uninstall.md), [Maintenance](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Maintenance/docs/uninstall.md), [Compliance & Safety](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/uninstall.md) or [Continuing Education & Training](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Continuing-Education-Training/docs/uninstall.md). For Payroll, follow [the general steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md#remove-one-app-completely).

**Did you install only this app from a ZIP?** Then delete its folder. If no other app on the PC uses Central Storage Backup, delete its task too, as in [step 3](#3-delete-the-scheduled-tasks), and the folder `Business-Central-storage-Backup` beside this app's. Your shared folder stays.

---

Leaving because something didn't work? [Tell us what it was](https://github.com/bartytime4life/B.A.R.T.A/issues). It helps the next person.
