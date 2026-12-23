# Install and launch

[Field guide](Home.md) / Setup · [Move or uninstall](Move-or-uninstall.md)

| Goal | Best starting point | What changes |
| --- | --- | --- |
| Explore fictional data | Explicit demo from source | Local server only. No startup backup request |
| Use Operations with existing publishers | Source plus an existing site path | Dashboard reads the selected outboxes |
| Install the Windows business suite | Central's Windows installer | Apps, shortcuts, dependencies, backup and update tasks |

## 1 · Get the dashboard

Download the [main branch ZIP](https://github.com/bartytime4life/Operations/archive/refs/heads/main.zip) and extract it into a writable local folder, or use Git.

```sh
git clone https://github.com/bartytime4life/Operations.git
cd Operations
node --version
node server.mjs --demo
```

Use **Node.js 24 or later**. The server runs without installing npm packages. Open [127.0.0.1:4350](http://127.0.0.1:4350/) and check for **Sample data**. Stop with Ctrl+C in the launching terminal. If another instance is running, add `--port 4352` and use the address it prints.

On Windows without Node, run this from the extracted folder in PowerShell for a demo. The helper may download a verified runtime for this account.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Ensure-Node.ps1 server.mjs --demo --open
```

## 2 · Choose the installation you will maintain

### Windows suite

Use the [Windows release and checksums](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest). Compare the installer with the matching SHA-256 entry before running it. In the download folder, use `Get-FileHash .\BusinessSuiteSetup.exe -Algorithm SHA256`. Stop if the values differ.

Run **BusinessSuiteSetup.exe** as the Windows account that runs the business apps. Open **Start → Business Suite**. New installs default to `%LOCALAPPDATA%\Programs\Business Suite`. Setup can reuse existing app folders and scheduled tasks. It does not move an existing business to the new computer. Finish first-time accounts, company selection and publishing in [Connect the suite](Connect-the-suite.md).

### Windows source copy

- **Install.cmd** checks Central Storage Backup, registers the project when supported and arranges the backup schedule. It does not start a review. **Launch.cmd** starts Operations and opens the browser.
- Setup looks for a compatible Node 24+ and Python 3.13+ with Tk and SQLite. Missing supported x64 or ARM64 runtimes may require internet access. Private installs use `%LOCALAPPDATA%\CentralStorage\Node` and `%LOCALAPPDATA%\Business Central Storage Backup\Runtime`. System PATH stays unchanged.
- The bundled `CentralStorage.zip` is a backup helper, separate from the full suite installer. Setup checks the bundle hash before extraction, reuses compatible installations and leaves conflicting tasks unchanged. The first installation normally registers **Central Storage Backup** for 9 AM.
- Normal Windows launch requests a backup even when no root was supplied and sample data appears. Explicit `--demo` and report-only runs skip that request. Direct npm installation runs the postinstall helper. For browser tests use `npm ci --ignore-scripts`.

### Linux source copy

Use a supported Node release and run the commands above from the project directory. Windows runtime helpers, scheduled tasks and automatic suite installation do not run here. Arrange a separate backup for site data. A terminal launch must stay running while the dashboard is in use.

## 3 · Select the real site

Use the **existing** absolute local folder containing `site.json` and `outbox`. Keep it outside the checkout and outside synced folders. A new site needs the [publisher setup steps](Connect-the-suite.md) first.

| Priority | Setting | Lifetime |
| --- | --- | --- |
| 1 | `node server.mjs --root "C:\SiteData"` or `node server.mjs --root /srv/site-data` | This invocation |
| 2 | `OPERATIONS_DATA_ROOT` | Process or Windows account, depending on how it was set |
| 3 | `operations-root.txt` beside `server.mjs` | This installation only. One absolute path, no quotes, UTF-8 |
| 4 | No setting | Sample dashboard. A report or watch needs an explicit mode or site |

Explicit `--demo` ignores the environment and path file. Combining it with `--root` fails. A blank or broken setting is an error. A path file affects Operations only. Check Central's sources separately. Use `--port` or `OPERATIONS_PORT` to change the default 4350.

**Acceptance check** — restart, verify the business name, open **Checks & feeds**, compare one known record per publisher, then refresh after a real publication. Keep the loopback listener on a trusted computer. The dashboard has no sign-in.

## 4 · Update and recover

- **Git checkout** · Save work, verify a backup, stop the server, inspect `git status`, then use `git pull --ff-only` on a clean tracking branch. Keep local work if Git declines the update. Restart and repeat the acceptance check.
- **ZIP** · Stage a fresh extraction away from automatic project discovery. Retain the previous folder and ignored path file. Swap only after testing, then recheck Central registration. Avoid two discoverable copies.
- **Managed Windows suite** · The **Business Suite Updates** task checks while signed in. Look in `%LOCALAPPDATA%\Programs\Business Suite\Updates\status.txt` for conflicts or deferrals. Save work and close suspended tabs if restart waits. Keep recovery copies before opening newer code that could migrate a database.

[Windows suite details](https://github.com/bartytime4life/Business-Central-storage-Backup/blob/main/suite/README.md) · [Resolve startup errors](Troubleshooting.md) · [Backups](Backups-and-drafts.md)
