# Development

> [!WARNING]
> A change on `main` reaches users. Central Storage Backup checks `main` about every ten minutes and, once this repository's checks pass, publishes a new Windows installer and update. Work on a branch, and merge when the checks are green.

## Run it

```sh
node server.mjs --demo
npm test
```

There is nothing to install. Set `CENTRAL_BACKUP_ON_START=0` before you start the real app on a Windows development computer.

| File | What it holds |
| --- | --- |
| `server.mjs` | Startup, the data folder, and requests from the local page |
| `store.mjs` | The database, versions, records and closing |
| `accounts.mjs` | Sign-in, sessions and who may change accounts |
| `library.mjs` | Injury answers, people, courses, chemicals and hours |
| `training.mjs` | Reading the Training app |
| `workflow.mjs` | The task sent to Workflow |
| `demo.mjs` | The sample records |
| `public/rules.js` | The injury, OSHA and training rules, shared by the server and the pages |
| `public/` | The pages |

People, courses, chemicals and hours are in a second table beside the register, so an older version can open the same file without losing them.

These come from Central Storage Backup, so change them there: `suite-restart.cjs`, `restart-client.js`, `central-backup.cjs`, `install-backup.cjs`, `Install*.*`, `Ensure-*.ps1` and `CentralStorage.zip`.

`suite-drafts.cjs` and `disk-drafts.js` are different. Only [Training](https://github.com/bartytime4life/Continuing-Education-Training) has the same copies. Central's files with those names take other arguments, so don't copy them here.

To move this app into one repository with the others, follow [the merge notes](../.github/suite-merge.md).

## What the checks cover

[GitHub runs them](https://github.com/bartytime4life/compliance-safety/actions/workflows/check.yml) on Windows and Linux for every change.

| Check | Covers |
| --- | --- |
| `npm test` | Storage, upgrades from older files, injury rules, checklists, training, repeats, conflicting saves, sign-in, who sees injuries, local requests, and pretend Workflow and Training servers |
| The same, with `TEST_CENTRAL=1` | A real backup and restore with Central's bundled code. Needs Python |
| `node --check public/app.js` | Browser code syntax |
| `node .github/wiki/build.mjs` | Every link, heading and picture in the guides |

Run `node scripts/layouts.mjs` yourself to walk every page in a browser at three widths. It needs [Playwright](https://playwright.dev/).

Not covered: the Windows installer from start to finish, a real Workflow server, and whether the injury rules fit your state. Try those yourself before going live.

## The guides, pictures and wiki

The guides in `docs` are the only copy. The wiki is built from them, so never edit it by hand. [How the pictures are made](https://github.com/bartytime4life/compliance-safety/blob/main/.github/art/README.md).

`docs/demo.html`, `docs/brief.pdf` and `docs/workspace.png` go into the suite's demo kit. If you move one, change `suite/demo_kit.py` in Central Storage Backup too.

GitHub creates a wiki only when a person saves its first page. Until then the publishing job says so and stops. Open the [Wiki tab](https://github.com/bartytime4life/compliance-safety/wiki), save any page, then run **Publish wiki** again under **Actions**.
