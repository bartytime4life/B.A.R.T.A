# Development

> [!WARNING]
> A push to `main` goes into the next release once the tests pass, and enrolled PCs install that release soon after someone [publishes it](../suite/README.md#publish-a-release). This is true of Central and of all thirteen apps, for guides as well as code. Work on a branch.

Read [AGENTS.md](../AGENTS.md) and [BUSINESS-SUITE.md](../BUSINESS-SUITE.md) before a change that crosses repositories.

## Where things are

| Files | What they do |
| --- | --- |
| `live.py`, `central_state.py` | The daily backup, its checks and recovery |
| `Central.pyw` | The panel |
| `suite_drafts.py`, `draft_verify.py`, `draft_history.py` | Drafts and their sync |
| `Schedule.ps1`, `Central-Tasks.ps1`, `Ensure-*.ps1` | Windows tasks and runtimes |
| `companion/`, `bundle.py` | The files that every app carries |
| `suite/` | [The installer, updater, release and demo kit](../suite/README.md) |
| `backup.py` | Shared rules, and the [offline sets](offline-sets.md) |

`README.md` is part of every backup and of the copy inside each app, so that recovery steps are at hand offline. Keep them there.

## What the tests cover

```sh
python -m unittest
python suite/test_updater.py
python suite/test_demo_kit.py
python suite/test_publish.py
node .github/wiki/build.mjs
```

They use temporary folders and made-up data. The last one checks every link, heading and picture in the guides. Some tests need Windows and are skipped elsewhere, and `test_updater.py` runs only on Windows.

GitHub runs all of them on each pull request, and again before a release. Each app's new version also has to pass that app's own tests on `main`, or it is held back. [How releases are checked](../suite/README.md). The [installer and restart tests](../suite/README.md#build-and-test) need a Windows PC, and full recovery has [its own checklist](suite-recovery-acceptance.md).

## The Windows walkthrough

`suite/walkthrough` follows the published install, backup, update and uninstall steps on a clean GitHub Windows machine, signed in as an ordinary user, and fails where Windows does something else. **Never run it on your own PC**: it creates a user and removes Node.js and Python. It refuses to start outside GitHub.

Start it with **Actions > Install and uninstall walkthrough > Run workflow** after a release that changed the installer, the backup or how an app starts. It takes about 20 minutes. It installs the published release, so a fix counts only once that is released. The pictures it takes are in the run's artifacts.

It can't show Windows 10 or 11 themselves, how antivirus or SmartScreen react, a real cloud sign-in or a printer.

## The demo kit

`suite/demo_kit.py` collects an example, a brief and a screenshot from each repository except Product Support, which has no customer brief yet. If one of those files moves, change the path there first, or no new release can be built.

## The guides, pictures and wiki

The guides in `docs` are the only copy. [How the pictures are made](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/.github/art/README.md).

B.A.R.T.A publishes no wiki. `node .github/wiki/build.mjs` builds the pages in `dist/wiki` and checks every link in the guides on the way.

### Startup coverage from the suite checkout

Run `python -m unittest -v test_startup`. The smoke tests now look for Purchasing, Shipping and Demand Desk in their source directories first, falling back to the installed names. Check skipped cases on every platform. The default test substitutes callbacks in disposable folders. Keep real scheduled tasks disabled during synthetic tests.
