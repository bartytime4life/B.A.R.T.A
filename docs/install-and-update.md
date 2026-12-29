# Install and update

This page explains what setup and updates do to a computer. For the steps, follow [Install the suite](../wiki/Install-the-Suite.md).

## What you need

| | |
| --- | --- |
| **Whole suite** | Windows 10 or 11 and the Windows account that will run the apps. No administrator rights |
| **Internet** | For setup and updates. Everyday work doesn't need it |
| **Linux or macOS** | Most apps run from source with Node.js 24. There is no installer, updater or scheduled backup |

Setup downloads private copies of Node.js and Python if the computer has no suitable version. Other versions and the system path stay as they are.

## What setup does

`BusinessSuiteSetup.ps1` is a short script that you can read first. It isn't signed, so Windows asks before running it.

1. It asks GitHub for this repository's latest published release.
2. It accepts the release only if its tag has the expected form and GitHub's release job made it.
3. It downloads `BusinessSuiteUpdate.zip` and compares its SHA-256 fingerprint.
4. It installs Central, thirteen apps and the launcher for your Windows account.
5. It adds a daily backup, an update check and shortcuts under **Start > Business Suite**.

| What | Where |
| --- | --- |
| Programs | `%LOCALAPPDATA%\Programs\Business Suite` |
| Backups, drafts and settings | `Central Storage Backups` in your user folder |
| Daily backup | The task **Central Storage Backup** |
| Update checks | The task **Business Suite Updates**, followed by your account's ID |

Running setup again is safe. It adds missing apps and never replaces an app folder that looks incomplete, because your records may be inside.

**Check the file first** by comparing this with `SHA256SUMS.txt` on the [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest):

```powershell
Get-FileHash .\BusinessSuiteSetup.ps1 -Algorithm SHA256
```

## How updates arrive

Windows looks for a new release when you sign in and every 15 minutes after that.

```mermaid
sequenceDiagram
    participant G as GitHub release
    participant U as Updater on the PC
    participant C as Central Storage Backup
    participant A as Apps
    U->>G: Is there a newer published release?
    G-->>U: Yes, with its fingerprint
    U->>U: Download, compare and test the package
    U->>C: Make a backup
    alt The backup fails
        C-->>U: Failed
        U->>U: Change nothing, try again later
    else The backup is verified
        C-->>U: Verified
        U->>A: Replace program files nobody edited
        A->>A: Restart when no page is in use
    end
```

- **Your records are left alone.** Databases, settings, exports, logs and keys are never replaced.
- **An app you edited keeps your version** and shows as **deferred**.
- **Updates don't add new apps.** Run setup again for those.
- **There is no going-back button.** A backup holds the earlier programs, but newer programs may have changed the records. [Recover both together](backup-and-recovery.md).

`Updates\status.txt` in the Business Suite folder says where each app stands. [What each line means](../apps/Business-Central-storage-Backup/docs/updates.md#is-it-up-to-date).

## Other ways to install

| You want | Read |
| --- | --- |
| One app only | [Install one app](../apps/Business-Central-storage-Backup/docs/install.md#one-app). It won't update itself |
| Another PC | [Move to another PC](../apps/Business-Central-storage-Backup/docs/install.md#move-to-another-pc) |
| Accounting on a server | [Windows server](../apps/Accounting/docs/server-windows.md) or [Linux server](../apps/Accounting/docs/server.md) |
| Maintenance on a web host | [Put it on GoDaddy](../apps/Maintenance/docs/godaddy.md) |
| To remove it | [Uninstall](../apps/Business-Central-storage-Backup/docs/uninstall.md). Don't just delete an app's folder: the backup then fails for every app |

## Run it from source

With [Node.js 24](https://nodejs.org) and Git:

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git
cd B.A.R.T.A
node front-door/server.mjs --demo --open
```

This opens the sample launcher at `http://127.0.0.1:4301`. Choose **Start all**. Accounting also needs Python once:

```sh
cd apps/Accounting
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

On Windows, run `Demo.cmd` in `apps\Accounting` once instead.
