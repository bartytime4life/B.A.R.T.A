# Technical documentation

These pages explain how B.A.R.T.A is built, run, tested and released. They are for the person who looks after the computer it runs on, and for anyone who changes the code.

**Using the apps?** The [wiki pages](../wiki/Home.md) have a page for every app, step-by-step guides and a glossary.

| Understand it | Run it | Change it |
| --- | --- | --- |
| [Architecture](architecture.md) | [Install and update](install-and-update.md) | [Contributing](contributing.md) |
| [How the apps share data](data-sharing.md) | [Backup and recovery](backup-and-recovery.md) | [Testing](testing.md) |
| [AI features](ai.md) | [Security and sign-in](security.md) | [Releases](releases.md) |
| [Timeline](timeline.md) | [Troubleshooting](troubleshooting.md) | [What is proven, and what isn't](status.md) |
| [Goal and roadmap](roadmap.md) | [Local addresses and ports](network-setup.md) | |

## Also here

| Page | Read it when |
| --- | --- |
| [Move a Ledger server](move-ledger-server.md) | You run Accounting on its own Linux or Windows server from before December 25, 2026 |
| [The move to this repository](switch-over.md) | You want to know what happened to the older, separate repositories |
| [Recovery planning research](recovery-research.md) | You work on Workflow's planning tools |

## Who explains what

Each fact has one home, so that it can't go out of date in three places.

| Place | Its job |
| --- | --- |
| [The README](../README.md) | The front page: what this is, how it looks and where to go |
| `docs/`, this folder | The suite as a whole, for whoever runs or changes it |
| `wiki/` | The source of the wiki: every app and every task, for the people who use it |
| `apps/<name>/docs` | One app in full depth, kept beside its code and shipped with it |
