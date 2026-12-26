> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Employee-portal` before running any app-specific commands. Keep existing business records separate.

# Install

## With the Business Suite

Run the current [Business Suite setup](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/install.md) once. If you have the suite already, let it update first. Setup adds **Start > Business Suite > Employee Portal**, the daily backup and automatic updates. If you used a copy of your own before, close it first. The new one opens the same records.

Then open it and go on with step 3 below.

## On its own

You need [Node.js 24](https://nodejs.org/) or newer. On Windows, **Launch.cmd** finds it, or downloads it for your account and checks it.

1. Get [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a permanent folder.
2. Run **Launch.cmd**, or `node server.mjs`.
3. Open <http://127.0.0.1:4430>. Enter the company, your name and a password, and choose a template.
4. Make a second administrator under **Setup, People**. Only an administrator can help somebody who forgot a password.
5. Make a recovery code under your name, **Make a recovery code**. If you forget your password, choose **I have a start code** on the sign-in page and enter it there. It works once. Write the code down with your username and lock it away, not on this computer. Anyone who has both can sign in as you.

The portal runs as long as its window is open. To start it with Windows, put a shortcut to Launch.cmd in the Startup folder (`shell:startup`).

## Phones and other computers

The portal answers only on its own computer. To let others in, put a private HTTPS server such as [Caddy](https://caddyserver.com/) in front of it, on the same computer:

```text
portal.example.internal {
    tls internal
    reverse_proxy 127.0.0.1:4430
}
```

1. Finish the first setup locally.
2. Give the computer a private name that phones on your network or VPN can reach. With `tls internal`, each device must trust Caddy's certificate.
3. Set `PORTAL_ORIGIN` to the exact address, such as `https://portal.example.internal`, without a slash at the end. Restart.

From then on use only that address, also on the computer itself. Don't put the portal on the public internet.

## The TV in the break room

**Setup, Break-room screen, Make a link for the TV.** Open the link in the TV's browser in full screen. It needs no account and picks up changes every minute.

## Settings

Environment variables for the account that runs the portal. Restart after a change.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORTAL_HOME` | `Business Suite Data/Portal` in your user folder | Where records live. A full path on a local disk, not in Dropbox, OneDrive or Google Drive |
| `PORTAL_PORT` | `4430`, sample `4431` | The local port |
| `PORTAL_ORIGIN` | None | The HTTPS address people use |
| `WF_URL`, `WF_LOGIN`, `WF_PASSWORD`, `WF_SITE`, `WF_DUTY` | None | [Workflow tasks](setup.md#workflow) |
| `PORTAL_SMTP_URL`, `PORTAL_MAIL_FROM` | None | [E-mail](setup.md#e-mail) |
| `PORTAL_WORKFLOW_URL`, `PORTAL_SALES_URL` and so on | The app's own local address | [Addresses of the other apps](setup.md#tiles-for-the-other-apps) |

## Backups

The portal copies its database and uploads to `backups` inside the data folder once a day, opens each copy to check it, and keeps the last 14. **Setup, Backup and transfer, Back up now** makes one at once. These copies are on the same disk, so copy that folder to another one regularly.

With the Business Suite, an up-to-date [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) also puts the database and uploads into its daily ZIP. Open Central, choose **Back up now**, and check that **Databases in last verified set** lists `portal.sqlite` before you rely on it. Those ZIPs are **not encrypted**, and neither is a second copy in a cloud folder, so check who can open them. If you set `PORTAL_HOME`, make it a Windows user variable, or the daily backup won't see it. `Install.cmd` sets up this backup for a copy of your own.

To go back to a copy:

1. Stop the portal. Rename the data folder, and keep it.
2. Make a new data folder with the same name. Copy `portal.sqlite` and `files` from the backup into it.
3. Start the portal and check recent entries.

## Update and remove

**With the Business Suite,** updates arrive by themselves after a good backup. If the portal is open, it restarts once every open window and form in it is saved or closed, and everyone signs in again. Until then it runs the earlier version. A phone that is asleep with the portal open can hold this up. The break-room screen reloads by itself. To remove the portal, follow [the suite's steps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/docs/uninstall.md), or the daily backup fails for every app.

**On its own:** to update, back up, stop the portal, and replace the program folder. Records are elsewhere and stay. To remove it, delete the program folder. Delete the data folder only when nobody needs the records.
