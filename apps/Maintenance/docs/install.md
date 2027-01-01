> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Maintenance` before running any app-specific commands. Keep existing business records separate.

# Install Maintenance

| Your situation | Go to |
| --- | --- |
| Windows, with the other business apps | [The whole suite](#windows-the-whole-suite) |
| Windows, only Maintenance | [Only Maintenance](#windows-only-maintenance) |
| Linux or macOS | [Linux and macOS](#linux-and-macos) |
| Just looking | [The sample](../README.md#try-a-shift) |

You need one computer that stays on while people use the app. It needs Node.js 24 or newer. On Windows, setup downloads a private copy if there isn't one.

## Windows, the whole suite

1. Sign in to Windows with the account that will run the apps.
2. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), then right-click it and choose **Run with PowerShell**. It isn't signed, so Windows may ask first. The [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) lists its SHA-256 checksum.
3. Wait for **All suite apps are ready**.
4. Open **Start > Business Suite > Maintenance** and [sign in for the first time](#the-first-sign-in).

**Already have the suite without Maintenance?** Let Central Storage Backup update first, then run the installer again. It leaves the folders of apps you already have as they are.

## Windows, only Maintenance

1. Download [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a permanent folder, such as `C:\Apps\Maintenance`.
2. Run **Install.cmd**. It sets up [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) in a folder beside Maintenance and schedules a daily backup. If you already have it, setup uses the one you have.
3. Run **Launch.cmd** and [sign in](#the-first-sign-in).

This copy doesn't update itself. To update, stop the app, replace the program files with a newer ZIP and start it again. Your records are in another folder and stay put.

## The first sign-in

1. Open [http://127.0.0.1:4388/](http://127.0.0.1:4388/). The first time, it asks you to create an account.
2. Choose a user name of 2 to 36 letters, digits, dots, hyphens or underscores, and a password of at least 14 characters. Do this straight away, because the first person becomes the **owner**.
3. Open **People** to add everyone else. Give each person their first password privately, and ask them to change it there.

Keep the black window open. Closing it stops the app.

Did you use Maintenance before accounts were kept in the app? Use the same user name as before, because unsaved drafts belong to that name.

### If you already use `CMMS_USERS`

Older versions read names and passwords from the `CMMS_USERS` setting at every start. Everyone in it keeps their name and password. The next start copies them into the app as scrambled hashes, and the first name becomes the owner. After everyone has signed in once, remove the setting, because other programs under the same account can read it.

While the setting is there:

- A password that you change in the setting replaces the one in the app. One changed under **People** otherwise stays.
- A name that you take out of it can no longer sign in, at the next start.

### A forgotten password

An owner sets a new one under **People**. If the only owner forgets theirs, stop the app and start it once with a new password for that name. In PowerShell, from the Maintenance folder:

```powershell
$name = Read-Host 'User name'
$password = Read-Host 'New password, 14 characters or more' -AsSecureString
$env:CMMS_USERS = @{ $name = [Net.NetworkCredential]::new('', $password).Password } | ConvertTo-Json -Compress
node server.mjs
```

The setting ends with that window. Sign in and look at **People**, because anyone else who came from an older setting is turned off by this and can be turned on again there.

## Linux and macOS

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
cd suite/apps/Maintenance
node server.mjs
```

Open [http://127.0.0.1:4388/](http://127.0.0.1:4388/). There is no automatic backup outside Windows, so schedule [`npm run backup`](backup.md#make-an-extra-copy).

## Set up your plant

1. **Equipment > Register equipment.** Give each machine a tag, a name, an area, a position on the map from 3 to 97, a service task, how often it repeats and the next date. If the machine has a vibration limit, enter it as a whole number in mm/s, from the manufacturer or a qualified person. Otherwise leave it empty.
2. **Parts > Add stock item.** Enter what is on the shelf, the minimum and the unit cost in dollars, such as `18.50`.
3. **Work orders > New order.** Add the work already waiting.
4. Check the time zone if you aren't on US Central time. [Settings](settings.md) has it.

## Use it from phones and other computers

The app answers only on its own computer. To let others in, put a private HTTPS web server such as [Caddy](https://caddyserver.com/) in front of it, on the same computer:

1. Give the plant computer a private name, such as `maintenance.example.internal`, that phones on your network can reach and trust over HTTPS.
2. Send that name to `127.0.0.1:4388`, passing the Host header through unchanged.
3. Set `CMMS_ORIGIN` to the exact address, such as `https://maintenance.example.internal`, with no slash at the end. Create the owner account first, then restart the app.
4. Sign in from a phone, then open a machine and scan its QR label.

Print labels only after this works, because each one contains the address. Don't put the app on the public internet.

## Move to another computer

1. On the old computer, stop Maintenance and copy the whole `.maintenance-desk` folder.
2. Install Maintenance on the new one, but don't start it.
3. Put the folder in the user folder of the account that will run it.
4. Start the app. Compare the number of machines and one finished order with the old computer.
5. Keep the old copy until you are sure, but never use both. Two databases can't be merged.

If you use Workflow, bring the same `WF_SITE` and `WF_LOGIN` along. The database remembers them.

**Next:** [the user guide](user-guide.md), or [check your first backup](backup.md#check-that-backups-work).
