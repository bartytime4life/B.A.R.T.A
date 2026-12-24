# Settings

Set these as environment variables for the account that runs the app, then restart it. On Windows, search Start for **Edit environment variables for your account**. The sample uses only the port.

| Setting | Default | What it does |
| --- | --- | --- |
| `TRAINING_HOME` | `Business Suite Data/Training` in the user folder | The data folder. Use a full path on a local disk, outside the program, shared and synced folders |
| `TRAINING_PORT` | `4400`, or `4401` for the sample | The local port |
| `TRAINING_ORIGIN` | None | The exact HTTPS address people use, without a slash at the end. [Set it up](install.md#use-it-from-phones-and-other-computers) |
| `TRAINING_SALES_URL` and others | This computer | [Where the links to the other apps go](suite.md) |
| `WF_URL`, `WF_SITE`, `WF_LOGIN`, `WF_PASSWORD` | None | [The connection to Workflow](suite.md#automatic-workflow-handoffs). Set all four or none |
| `WF_DUTY` | `site_admin` | The Workflow role that gets the tasks |
| `CENTRAL_BACKUP_ON_START` | On | `0` stops the backup request at each start, and backup setup. The daily backup continues. It applies to every suite app under the account |

## Move the data folder

Central Storage Backup remembers where your records are, in `Central Storage Backups\training-home.json` in your user folder. It stops when `TRAINING_HOME` says something else.

1. Choose **Back up now** in Central Storage Backup and wait for **Local backup verified**.
2. Stop Training and move the folder.
3. Set `TRAINING_HOME` to its new full path.
4. Rename `training-home.json` to `training-home-old.json`.
5. Sign out of Windows and in again, then start Training and check that your records are there.
6. Choose **Back up now** again and look for **Local backup verified**.
