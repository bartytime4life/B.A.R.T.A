# Settings

Set these as environment variables for the account that runs the app, then restart it. On Windows, search Start for **Edit environment variables for your account**. The sample uses only the port.

| Setting | Default | What it does |
| --- | --- | --- |
| `SAFETY_HOME` | `Business Suite Data/Safety` in the user folder | The data folder. Use a full path on a local disk, outside the program, shared and synced folders |
| `SAFETY_PORT` | `4410`, or `4411` for the sample | The local port |
| `WF_URL`, `WF_SITE`, `WF_LOGIN`, `WF_PASSWORD` | None | [The connection to Workflow](suite.md#connect-workflow). All four are needed |
| `SAFETY_TRAINING_URL`, `SAFETY_TRAINING_LOGIN`, `SAFETY_TRAINING_PASSWORD` | None | [Shows training from the Training app](suite.md#show-training-from-the-training-app). All three are needed |
| `CENTRAL_BACKUP_ON_START` | On | `0` stops the backup request at each start, and backup setup. The daily backup continues. It applies to every suite app under the account |

The app always listens on `127.0.0.1`. There is no setting to open it to other computers.

## Move the data folder

Central Storage Backup remembers a data folder that you set yourself, in `Central Storage Backups\safety.json` in your user folder. The app refuses to start if `SAFETY_HOME` says something else, so that you can't open an empty register by accident.

1. Choose **Back up now** in Central Storage Backup and wait for **Local backup verified**.
2. Stop the app and move the folder.
3. Set `SAFETY_HOME` to its new full path.
4. If `safety.json` exists, rename it to `safety-old.json`.
5. Sign out of Windows and in again, then start the app and check that your records are there.
6. Choose **Back up now** again and look for **Local backup verified**.
