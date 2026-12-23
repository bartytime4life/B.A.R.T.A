# Troubleshooting and support

**Protect the work first.** Copy any unsaved edits to a private location. Record the time, screen, status and relevant order ID. If the app unexpectedly asks you to create an Admin, stop before submitting the setup form.

## Startup and access

| Symptom | What to check |
| --- | --- |
| Launch window closes or Node is missing | Start **Launch.cmd** from a terminal in the extracted folder. Check the first error, runtime version and download access. Run **Install.cmd** again after correcting setup. |
| Address already in use | Check for a running server on port 4320. Open its local address first. Use a different port and a separate database for a demonstration. |
| Setup appears after an upgrade | Confirm the launch account and [database selection order](Recovery.md). A different install folder can point to a new database. |
| Data root refused | Use an absolute path on local, unsynced storage. Check for a database beside the server, a malformed site file or a second target database. |
| Another device cannot connect | Use the configured team HTTPS address. Verify the host and certificate with your administrator. Localhost on a phone refers to the phone. |
| Switching tabs changes the signed-in user | Tabs share a browser profile. Use separate profiles for separate people. Sign in again after an access change or session expiry. |
| A supplier sees the wrong company’s orders | Disable that account immediately. Confirm the organization on the account and order with the Admin before restoring access. |

## Daily work

**My edits were refused.** Someone may have changed the same record. Preserve your typed text privately, reopen the latest version and compare before reapplying the changes. A recovered draft is unfinished work. Check Activity for a saved transaction before submitting again.

**The Approve button is missing.** Check the role, author, most recent editor, submitter and prior reviewers. A team order can require a second distinct reviewer. Check the maximum and approval state. [Review settings](Orders.md).

**The request is missing from the Desk.** Confirm whether you use the bundled Desk or a separate app. Check the matching SKU, site, plan horizon and stock settings. A submitted request is different from issued incoming supply.

**An arrival is still listed.** Check the receipt history and shared file status. Link a matching receipt rather than adding another. For a mistaken link choose **Unlink**. For a mistaken delivery review the [undo rules](Receiving.md).

**Stock arrived but is unavailable.** Check inspection, hold bins, expiry, serial identification and warehouse eligibility. Compare physical on-hand stock with eligible supply.

**The invoice view is empty.** In live workspaces check Ledger’s **Read orders** setting and the site file. Confirm the bill was entered from the correct order. A demo workspace does not read the live feed. Local treasury and journal entry screens are demo features.

**A bill is on hold.** For a Ledger bill, **Awaiting delivery** means the required goods have not been received. **On hold** means Ledger could not verify the order. Review exceptions there. Older local invoices may be on hold because the claimed quantity or amount exceeds the order. Avoid entering an existing bill again.

**A suite link works but the records are stale.** Check **Settings → Other apps**, shared folder identity and the source app’s publication status. A damaged feed can leave the last validated version on screen. [Test the exchange](Suite.md#verify-one-complete-exchange).

**Backup shows a warning.** Check available disk space, destination permissions and the last successful snapshot. Validate Central separately. If the scheduled task belongs to another installation, do not overwrite it. [Make a manual backup](Recovery.md).

## Request help

For a reproducible software problem, [open a repository issue](https://github.com/bartytime4life/purchasing-manager/issues/new) with a fictional example. Include the app revision, operating system, Node version, role, workspace type, reproduction steps and expected and actual outcomes. A public issue is visible to everyone. Omit real supplier information, database copies, credentials, private paths, site files, draft contents and unredacted screenshots.

[Help home](Home.md) · [Full reference](../../REFERENCE.md)
