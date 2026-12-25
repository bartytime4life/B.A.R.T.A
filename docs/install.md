# Install

You need [Node.js 24](https://nodejs.org/) or newer. On Windows, **Launch.cmd** finds it, or downloads it for your account and checks it.

1. Get [the ZIP](https://github.com/bartytime4life/employee-portal/archive/refs/heads/main.zip) and extract it to a permanent folder.
2. Run **Launch.cmd**, or `node server.mjs`.
3. Open <http://127.0.0.1:4430>. Enter the company, your name and a password, and choose a template.
4. Make a second administrator under **Setup, People**. Only an administrator can help somebody who forgot a password, so one is not enough.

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

On Windows, **Install.cmd** also adds the portal to [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup), which copies all the apps of the suite together, every day and to Google Drive if you connect it. The B.A.R.T.A installer does this by itself. Central's copies hold everything in the portal, including requests and reports, so protect them like the portal.

To go back to a copy:

1. Stop the portal. Rename the data folder, and keep it.
2. Make a new data folder with the same name. Copy `portal.sqlite` and `files` from the backup into it.
3. Start the portal and check recent entries.

## Update and remove

The B.A.R.T.A installer updates the portal with the other apps and restarts it once nobody has a form open. People sign in again afterwards.

To update a copy you installed yourself, back up, stop the portal, and replace the program folder. Records are elsewhere and stay. To remove it, delete the program folder. Delete the data folder only when nobody needs the records.
