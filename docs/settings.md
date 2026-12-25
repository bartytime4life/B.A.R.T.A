# Settings and people

Everything you can set, on the **Settings** page in the app and in Windows.

- [People](#people)
- [Your password](#your-password)
- [Carrier software](#carrier-software)
- [Backup and changes](#backup-and-changes)
- [Settings in Windows](#settings-in-windows)

## People

Only an Admin sees this part. Give everyone their own login, so that each record says who made it.

| Role | Record arrivals and customer returns | Ship, and return to vendors | Close checks | People, carriers and backups |
| --- | --- | --- | --- | --- |
| **Admin** | Yes | Yes | All | Yes |
| **Receiver and shipper** | Yes | Yes | All | |
| **Receiver** | Yes | | R15 and R16 | |
| **Shipper** | | Yes | R18 | |
| **Viewer** | | | | |

Everyone who can sign in can see every order, arrival and shipment. A Viewer only looks.

**Add someone.** Open **Settings → People → Add a person**. Enter their name, a login and a password of at least 12 characters, and choose a role.

**Change a role, or reset a password.** Open the person's name, change what's needed and choose **Save**. They're signed out and sign in again.

**Someone leaves.** Open their name and clear **Can sign in**. They're signed out at once. Their name stays on what they recorded, so people aren't deleted.

> [!TIP]
> **Make a recovery code before you need one.** Open **Settings → Your recovery code** and enter your password. If you forget it one day, choose **Forgot your password?** on the sign-in page and enter the code. It works once. Write the code down with your login and lock it away, not on this computer. Anyone who has both can sign in as you. A second Admin can help too. Without either, nobody can let the only Admin back in.

These logins are for this app only. The other apps have their own.

## Your password

Everyone can change their own under **Settings → Your password**. It takes 12 to 256 characters, and a short sentence is easier to remember than a jumble. Changing it signs you out everywhere else.

After eight wrong tries in a minute, that login waits for a minute.

## Carrier software

Turn on UPS WorldShip or FedEx Ship Manager if you use one on this PC. Both are off at first. [How to connect them](carriers.md)

![Carrier software in Settings, with UPS WorldShip ticked and its folder shown.](images/screen-carriers.png)

## Backup and changes

**Backup** says when the last copy was made and where. If one failed, it says why. [Backup and restore](backup-and-restore.md)

**Changes** lists the last 200 things people did: who recorded, shipped, cancelled or closed what, and when. Older ones stay in the database.

## Settings in Windows

The app reads these when it starts. To set one, press the Windows key, type **environment**, choose **Edit environment variables for your account**, then **New**. Close the app and start it again.

| Name | What it's for | If it isn't set |
| --- | --- | --- |
| `SHIPPING_DATA_ROOT` | The shared folder. [Connect the apps](install.md#2-connect-the-apps) sets it | You can look around, but not save arrivals or shipments |
| `PORT` | Another port, if 4340 is taken. Links from Purchasing Manager, Sales and Workflow keep pointing to 4340 | `4340` |
| `PUBLIC_ORIGIN` | The `https` address [phones and other computers](suite.md#phones-and-other-computers) use | Only this PC can open the app |
| `SHIPPING_DB` | The full path of the database file, to keep it somewhere else | `shipping\shipping.sqlite` in the shared folder |
| `SHIPPING_BACKUPS` | The folder for daily backups | `snapshots\shipping` in the shared folder |
| `CENTRAL_BACKUP_ON_START` | `0` turns off the full backup that runs when the app starts | The backup runs |
| `SUITE_QWEN_MODEL` | The model for [Ask Qwen](ask-qwen.md): `qwen4:latest`, `qwen2.5-coder:latest`, or `off` | `qwen4:latest` |

> [!WARNING]
> `PORT` and `PUBLIC_ORIGIN` are also read by other apps in the suite. Set them for one app at a time, in its own window, and not for your whole account. The [suite guide](suite.md#phones-and-other-computers) shows how.
>
> `CENTRAL_BACKUP_ON_START` and `SUITE_QWEN_MODEL` are read by the other apps as well, and mean the same there.

### site.json

One small file in the shared folder tells all the apps which business this is. Every app reads the same one.

```json
{
  "site": "smoky-hill",
  "name": "Smoky Hill Cycles",
  "time_zone": "America/Chicago",
  "spec": "0.2.3",
  "currency": "USD",
  "level": 1,
  "suite": null,
  "dropbox": { "intake": false, "exports": false, "backup": false, "bridge": false }
}
```

| Line | Rules |
| --- | --- |
| `site` | A short name for the business: small letters, digits and hyphens. **Don't change it once you've started.** It's written into every shared file, and the apps stop sharing if it no longer matches |
| `name` | What people see at the top of the page. Change it whenever you like |
| `time_zone` | Decides which day it is, for dates and for how old a delivery is. For example `America/New_York`, `America/Chicago`, `America/Denver`, `America/Phoenix` or `America/Los_Angeles` |
| The rest | Leave these lines as they are. The apps need them, and US dollars are the only currency so far |

Close the apps and start them again after a change.

---

Next: [Security and privacy](security.md) · [Backup and restore](backup-and-restore.md) · [Receive goods](receiving.md)
