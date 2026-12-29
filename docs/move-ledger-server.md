# Move a Ledger server to this repository

For whoever runs Ledger on their own Linux or Windows server, as in its [Linux](../apps/Accounting/docs/server.md) or
[Windows](../apps/Accounting/docs/server-windows.md) guide. The Business Suite updater doesn't reach those servers.
After this move, their updates come from `apps/Accounting` here. The old Accounting repository is gone from GitHub, so a server that still points there gets no updates.

The books, accounts, settings and web address stay as they are. People see an error for a minute or so.
Books are upgraded when first opened, and older versions may not open them afterwards. Make the backup first.

## Linux

The old folder is assumed to be `~/ledger`. Change the paths if yours is somewhere else.

1. Make a fresh backup, and copy it off the server if you use off-site backups.

   ```sh
   cd ~/ledger/deploy
   docker compose exec -T ledger python src/online.py back-up
   docker compose run --rm offsite backup /backups
   ```

2. Get this repository beside the old folder, and copy your settings. `connections.env` exists only if you made it.

   ```sh
   cd ~
   git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
   cp -p ledger/deploy/.env suite/apps/Accounting/deploy/
   [ ! -f ledger/deploy/connections.env ] || cp -p ledger/deploy/connections.env suite/apps/Accounting/deploy/
   ```

   If you changed `Caddyfile` or `compose.yaml` yourself, make the same changes in the new folder.

3. Start Ledger from the new folder. **Don't run `docker compose down -v`**, which deletes the books. This replaces the
   running copy and uses the same books, because Docker knows both folders by the name `ledger`.

   ```sh
   cd ~/suite/apps/Accounting/deploy
   docker compose up -d --build
   docker compose ps
   ```

4. When `ledger` shows `healthy`, sign in and check each company. Then run `crontab -e` and change the folder in the nightly
   backup line to `/home/you/suite/apps/Accounting/deploy`, with your own home folder. The next morning, check
   `docker compose run --rm offsite snapshots`.
5. Rename the old folder, so nobody starts it by mistake: `mv ~/ledger ~/ledger-old`.

From now on, update with `git pull` in `~/suite`, then follow **Update Ledger** in the Linux guide from
`~/suite/apps/Accounting/deploy`.

## Windows

1. Start a backup, and wait until `Get-ScheduledTaskInfo "Ledger backup"` shows a `LastTaskResult` of 0.

   ```powershell
   Start-ScheduledTask "Ledger backup"
   ```

2. Download [this repository as a ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a short folder, such as `C:\Suite`.
3. In PowerShell opened as an administrator, run setup without an address. It keeps your settings and backs up the books again.

   ```powershell
   cd C:\Suite\B.A.R.T.A-main\apps\Accounting
   powershell -ExecutionPolicy Bypass -File deploy\windows\setup.ps1
   ```

4. Sign in and check each company. For later updates, repeat steps 2 and 3.

## What was tried

On December 24, 2026, with made-up books:

- **Linux:** a server started from an older Accounting version was moved with the steps above. Sign-in, companies and
  balances were unchanged, and the off-site copies continued in the same place. The web address was `localhost`, the off-site
  storage was a local folder, and the image was built without its extra font, because that computer couldn't download it.
- **Windows:** GitHub's Windows check installs, backs up, recovers and updates a Ledger server from `apps/Accounting` here.
  Moving a server that was set up from the old repository's ZIP has not been tried.
