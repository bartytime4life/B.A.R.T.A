> **Full suite on Windows** · [Get BusinessSuiteSetup.ps1 from B.A.R.T.A](https://github.com/bartytime4life/B.A.R.T.A/releases/latest). For a source installation, the [source ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) contains the whole suite. Extract it to a new folder, then open `apps/compliance-safety` before running any app-specific commands. Keep existing business records separate.

# Install Compliance & Safety

| Your situation | Go to |
| --- | --- |
| Windows, with the other business apps | [The whole suite](#windows-the-whole-suite) |
| Windows, only this app | [Only Compliance & Safety](#windows-only-compliance--safety) |
| Linux or macOS | [Linux and macOS](#linux-and-macos) |
| Just looking | [The sample](../README.md#try-it) |

Choose the computer first. The app has its own sign-in, but works only on the computer it runs on, and its file can be copied by anyone who can open the Windows account. Use a computer that only trusted people can open, with its own Windows account if you can.

It needs Node.js 24 or newer. On Windows, setup downloads a private copy if there isn't one.

## Windows, the whole suite

1. Sign in to Windows with the account that will run the apps.
2. Download the [setup script](https://github.com/bartytime4life/B.A.R.T.A/releases/latest/download/BusinessSuiteSetup.ps1), right-click it and choose **Run with PowerShell**. On Windows 11 it may be under **Show more options**. It isn't signed, so Windows may ask before running it. The [release page](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) lists its SHA-256 checksum.
3. Wait for **All suite apps are ready**.
4. Open **Start > Business Suite > Compliance & Safety**. Your browser asks you to create the owner account. Then [make a recovery code](security.md#forgotten-passwords), in case you forget the password.

**Already have the suite without it?** Let Central Storage Backup update first, then run the setup script again. It leaves the folders of apps you already have as they are.

## Windows, only Compliance & Safety

1. Download [the ZIP](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip) and extract it to a permanent folder, such as `C:\Apps\Compliance & Safety`.
2. Run **Install.cmd**. It sets up [Central Storage Backup](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Business-Central-storage-Backup) in a folder beside this one and schedules a daily backup. If you already have it, setup uses the one you have.
3. Run **Launch.cmd**.

This copy doesn't update itself. To update, stop the app, replace the program files with a newer ZIP and start it again. Your records are in another folder and stay put.

## Linux and macOS

```sh
git clone https://github.com/bartytime4life/B.A.R.T.A.git suite
cd suite/apps/compliance-safety
node server.mjs
```

Open [http://127.0.0.1:4410/](http://127.0.0.1:4410/). There is no automatic backup outside Windows, so [make copies yourself](backup.md#make-an-extra-copy).

## Set up your register

1. **Create the owner account** when the page asks. Then choose your username at the top right, make a second owner, and add the others. [Who sees what](security.md#accounts).
2. **Training > Add person.** Give each employee a name, job title and department. The injury log needs them too.
3. **Training > Add course.** Say how many months it lasts and which departments need it. Then **Record training** for what people already have.
4. **Chemicals > Add chemical.** List each hazardous product and where its safety data sheet is.
5. **Register > New record.** Add the inspections and obligations you already have, with a repeat if they come back. Due dates may be in the past, so you can enter a backlog as it is.
6. **Injury log > Hours worked.** Enter the year's hours and average number of employees to see rates.

Keep the black window open while you work. Closing it stops the app.

## Move to another computer

1. On the old computer, stop the app and copy the whole `Business Suite Data\Safety` folder.
2. Install the app on the new one, but don't start it.
3. Put the folder in the same place under the user folder of the account that will run it.
4. Start the app. Compare the number of records and one closed record with the old computer.
5. Keep the old copy until you are sure, but never use both. Two registers can't be merged.

**Next:** [the user guide](user-guide.md), or [check your first backup](backup.md#check-that-backups-work).
