# Contributing

Changes to every app are made here, in one repository.

## The folders

| Folder | Holds |
| --- | --- |
| [`apps/`](../apps) | One folder for each app, with its code, tests and guides. The names are the apps' older repository names. The backup and the tests look for them, so don't rename them |
| [`front-door/`](../front-door) | The launcher, IT Helpdesk and Marketing & Advertising |
| [`release/`](../release) | Builds, checks and drafts a release |
| [`docs/`](README.md), [`wiki/`](../wiki/README.md) | The suite's documentation, and the source of the wiki |
| [`tools/`](../tools) | `verify-imports.mjs` checks the history that was brought in. `docs/` draws and checks the documentation |
| [`suite.json`](../suite.json) | The commit at which each app was brought in |

## Make a change

1. Make a branch, and change one app at a time where you can.
2. Read that app's development guide, and its `AGENTS.md` if it has one.
3. Run its [tests](testing.md), and try the change with sample data: `node server.mjs --demo` in most apps.
4. Update its guide in the same pull request.
5. Open a pull request. GitHub runs the app's checks. A change to an app also runs a full install, backup and recovery on Windows.
6. After the merge, a [draft release](releases.md) appears. Nothing reaches a PC until the owner publishes it.

> [!IMPORTANT]
> This repository is public. Use made-up records only, and never add a database, backup, password or private address.

## Rules that keep the apps working together

- **One owner for each record.** An app never writes another app's records or opens its database.
- **The shared contract** in `docs/alignment` has a copy in six apps. Change every copy together, and raise its version.
- **The All apps menu** is the same files in every app. Change every copy together. The launcher's tests compare them.
- **A new app, port or title** goes in [`catalog.mjs`](../front-door/lib/catalog.mjs) first.
- **Older books and records must still open.** Test an upgrade from the previous version.
- **Money and quantities** are whole numbers of cents and units. Never let a model work them out.
- **An assistant proposes, a person decides.** Its answer never becomes an approval.

## Change the documentation

Each fact has [one home](README.md#who-explains-what). Link to it instead of repeating it.

| To | Do this |
| --- | --- |
| Change a page | Edit it in `docs/` or `wiki/` |
| Check every link, picture and heading | `node tools/docs/check.mjs` |
| Change a diagram or chart | Edit `tools/docs/graphics.py` or `numbers.json`, then run `python tools/docs/graphics.py` |
| Take the screenshots again | Start the sample launcher, choose **Start all**, then run `node tools/docs/screenshots.mjs` |
| Build the wiki | `node tools/docs/wiki.mjs <folder>`. [How to publish it](../wiki/README.md) |

There is no license file in this repository yet. Ask [Barta AI Solutions](https://bartaaisolutions.com) before you reuse the code.
