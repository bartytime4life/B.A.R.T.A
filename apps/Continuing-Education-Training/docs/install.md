> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/Continuing-Education-Training` before running any app-specific commands. Keep existing business records separate.

# Install Training

| Your situation | Go to |
| --- | --- |
| Windows, with the other business apps | [The whole suite](#windows-the-whole-suite) |
| Windows, only Training | [Only Training](#windows-only-training) |
| Linux or macOS | [Linux and macOS](#linux-and-macos) |
| Just looking | [The sample](../README.md#try-the-sample) |

You need one computer that stays on while people use the app. It needs Node.js 24 or newer. On Windows, setup downloads a private copy if there isn't one.

## Windows, the whole suite

1. Sign in to Windows with the account that will run the apps.
2. Download [BusinessSuiteSetup.ps1](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), then right-click it and choose **Run with PowerShell**. It isn't signed, so Windows may ask first. The [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) lists its SHA-256 checksum.
3. Wait for **All suite apps are ready**.
4. Open **Start > Business Suite > Continuing Education & Training** and [create the first manager](#create-the-first-manager).

**Already have the suite without Training?** Let Central Storage Backup update first, then run the installer again. It leaves the folders of apps you already have as they are.

## Windows, only Training

1. Download [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a permanent folder, such as `C:\Apps\Training`.
2. Run **Install.cmd**. It sets up [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) in a folder beside Training and schedules a daily backup. If you already have it, setup uses the one you have.
3. Run **Launch.cmd** and [create the first manager](#create-the-first-manager).

This copy doesn't update itself. To update, stop the app, replace the program files with a newer ZIP and start it again. Your records are in another folder and stay put.

## Linux and macOS

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
cd suite/apps/Continuing-Education-Training
node server.mjs
```

Open [http://127.0.0.1:4400/](http://127.0.0.1:4400/). There is no automatic backup outside Windows, so [make copies yourself](backup.md#make-an-extra-copy).

## Create the first manager

The first visit asks for a user name and password. Do this right away, because whoever gets there first becomes the manager.

- The name has 2 to 48 letters, digits, dots, hyphens or underscores.
- The password has 12 to 256 characters.

> [!IMPORTANT]
> Then open **Account > Add account** and make a **second manager**. Only a manager can reset a forgotten password in the app or add accounts.

![Viewers read everything, members do the daily work, and managers also correct, import, archive and run accounts. Learners see only their own record](images/roles.png)

Keep the black window open. Closing it stops the app.

## Set up your team

1. **People > Import CSV.** Bring in your staff list. It needs the headings **Name** and **Role**. **Company** and **Goal** are optional. Up to 500 people at a time.
2. **Library > Add to Courses.** Start from [ready-made programs](user-guide.md#start-from-the-library) for your type of business. For your own courses, use **Courses > Add course** and enter the hours, and after how many days it has to be renewed. `0` means once is enough.
3. **Courses > Add requirement.** Say which role needs which course, and how many days people have to finish. Everyone with that role gets it at once, and so does each new hire.
4. **Courses > Record class.** Enter training people already have, with the real date, oldest first.
5. Look at **Matrix**. Is anyone missing?

If you use Workflow, [connect it](suite.md#automatic-workflow-handoffs) after this step, because it opens a task for each open assignment.

## Use it from phones and other computers

The app answers only on its own computer. To let others in, put a private HTTPS web server such as [Caddy](https://caddyserver.com/) in front of it, on the same computer:

1. Create the first manager locally. The app won't start with an address before that.
2. Give the computer a private name, such as `training.example.internal`, that phones on your network can reach and trust over HTTPS.
3. Send that name to `127.0.0.1:4400`, passing the Host and Origin headers through unchanged.
4. Set `TRAINING_ORIGIN` to the exact address, such as `https://training.example.internal`, with no slash at the end. Restart the app.
5. Sign in from a phone.

From then on, use only that address, also on the server computer. Don't put the app on the public internet.

## Move to another computer

1. On the old computer, stop Training and copy the whole `Business Suite Data\Training` folder.
2. Install Training on the new one, but don't start it.
3. Put the folder in the same place under the user folder of the account that will run it.
4. Start the app and sign in with the same accounts. Compare one transcript and one renewal date with the old computer.
5. Keep the old copy until you are sure, but never use both. Two registers can't be merged.

If you use Workflow, bring the same `WF_URL`, `WF_SITE` and `WF_LOGIN` along. The database remembers them.

**Next:** [the user guide](user-guide.md), or [check your first backup](backup.md#check-that-backups-work).
