# Settings

Set these as environment variables for the account that runs the app, then restart it. On Windows, search Start for **Edit environment variables for your account**. The sample ignores them, except the time zone and the local AI model.

| Setting | Default | What it does |
| --- | --- | --- |
| `CMMS_USERS` | None. The first person to open the app creates the owner account | Names and first passwords, as JSON: `{"morgan":"a long password"}`. Needed once on a web host or with `CMMS_ORIGIN`, and to get back in after a forgotten password. [How it works with the accounts in the app](install.md#if-you-already-use-cmms_users) |
| `CMMS_HOME` | `.maintenance-desk` in the user folder | The data folder. Use a full path on a local disk, outside the program, shared and synced folders |
| `CMMS_PORT` | `4388` | The local port |
| `CMMS_ZONE` | `America/Chicago` | The time zone that decides what day it is |
| `CMMS_ORIGIN` | None | The exact HTTPS address people use, without a slash at the end. [Set it up](install.md#use-it-from-phones-and-other-computers) |
| `CMMS_MODEL` | None, so off | The name of an Ollama model already on this computer, such as `qwen3:8b`. [What it sends](security.md#local-ai) |
| `SUITE_QWEN_MODEL` | `qwen4:latest` | The installed Ollama model behind **Ask Qwen**. `qwen2.5-coder:latest` also works, and `off` turns it off. [What it sends](security.md#local-ai) |
| `WF_URL`, `WF_SITE`, `WF_LOGIN`, `WF_PASSWORD` | None | [The connection to Workflow](suite.md#connect-workflow) |
| `CMMS_TRAINING_URL`, `CMMS_TRAINING_LOGIN`, `CMMS_TRAINING_PASSWORD` | None, so off | [The training check](suite.md#check-training). Set all three |
| `CENTRAL_BACKUP_ON_START` | On | `0` stops the backup request at each start, and backup setup. The daily backup continues. It applies to every suite app under the account |

A web host also sets `PORT` and the `DB_` values. See [Put it on GoDaddy](godaddy.md).

## Move the data folder

Central Storage Backup remembers where your records are, so tell it when they move.

1. Stop Maintenance and make a backup.
2. Move the folder and set `CMMS_HOME` to its new full path.
3. Sign out of Windows and in again, then start Maintenance. Starting it tells the backup about the new place.
4. Choose **Back up now** in Central Storage Backup and look for **Local backup verified**.
