# Install Purchasing Manager

Choose one host for the workspace. Team members use a browser to reach it. Installing a separate database on each workstation creates separate records.

| Goal | Choose | What persists |
| --- | --- | --- |
| Evaluate the interface | [In-memory demo](../../README.md#try-it-without-connecting-a-business-database) | No SQLite records after stopping the process |
| Keep orders on one PC | Windows launcher or Node.js 24 | Local SQLite file and snapshots |
| Connect other apps | [Shared data folder](Suite.md) before first launch | Separate databases and published records for one site |
| Serve other devices | One host with [team HTTPS](../../REFERENCE.md#access-from-other-devices) | Same workspace for every signed-in member |

## Windows setup

1. Download the [main branch ZIP](https://github.com/bartytime4life/purchasing-manager/archive/refs/heads/main.zip) and extract it completely, or clone the repository. Use a writable, permanent, local folder outside cloud sync. Keep the scripts, assets and bundled ZIP together.
2. For suite use, [choose the site and data folder](Suite.md) now. Start the app from the configured session. A desktop double-click does not inherit variables set in a separate terminal.
3. Run **Install.cmd** to set up Central Storage Backup. It checks for Node.js 24+ with SQLite and Python 3.13+ with Tk and SQLite. On supported Windows x64 and ARM64 machines, missing runtimes can be downloaded and verified for the current user. Allow internet access for those downloads. The app server itself only needs Node.
4. Run **Launch.cmd** to start Purchasing Manager. It resolves Node and starts the server with `--open`. Keep its window open. If the browser does not open, use [the default local address](http://127.0.0.1:4320/).
5. Check the backup panel in its sibling folder. The first setup normally schedules **Central Storage Backup** daily at 9 AM for the signed-in account. Existing schedules are reused. Windows server startup also requests a backup. See [what gets installed](Uninstall.md).

If setup reports a disabled or conflicting task, leave the existing task intact. Confirm its owner and target with the suite administrator before retrying. Avoid running a second copy against the same records.

## Start with Node

With Git and Node.js 24 installed, open a terminal in a local, unsynced parent directory.

```sh
git clone https://github.com/bartytime4life/purchasing-manager.git
cd purchasing-manager
node --version
node server.mjs
```

The server uses built-in Node modules and bundled assets. No package installation is required to run it. On Windows, a normal start can also set up Central Storage Backup. Developers running `npm ci` should review the postinstall step in [package.json](../../package.json).

## First sign-in

- Create the initial Admin on the host using an individual login and a password of at least 12 characters. Select **Empty workspace** for live work. Select **Demo workspace** only for examples. Removing a demo plan does not convert the workspace to live use.
- **Import this browser’s records** appears during first setup when legacy data is available. Use the original browser profile and origin. Import copies the records into the shared workspace. Confirm that they belong to this team.
- Choose **A team** for separate review. In **Settings → Add member**, invite another Approver or Admin by creating their account. Give each person their own credentials. Separate browser profiles keep simultaneous logins independent.
- Choose **Just me** for one responsible Admin. Review the [approval implications](Orders.md) before adding staff.

## Acceptance check

1. Confirm company and currency in **Settings**. Verify backup status and, for connected sites, **Other apps**.
2. Sign out and back in. Stop with Ctrl+C, then start again with the same configuration. Verify the same company appears. Unexpected setup means the server may be pointing at a different database. Stop and [check the path](Recovery.md).
3. For team use, set up the HTTPS origin, certificate and host address using the [team configuration](../../REFERENCE.md#access-from-other-devices). Test from a second device. Its own `127.0.0.1` points back to that device.
4. Test the review policy on a practice site. Confirm the buyer cannot approve their own submission in team mode. Verify an Admin can see a recent snapshot before loading live records.

[Import suppliers and inventory](Orders.md) · [Solve startup problems](Help.md) · [Remove the software](Uninstall.md)
