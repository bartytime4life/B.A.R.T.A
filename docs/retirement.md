# Standalone repository retirement review

## Second review, December 27, 2026

Every branch, tag, pull request, issue, wiki and release of the 14 app repositories and of Maintenance- was compared with `apps/` here.

- **Main branches.** All 14 are unchanged since the first review below, and their whole history is in this repository.
- **Other branches and closed pull requests.** Everything not merged was replaced by later work that is here. The backup changes in Purchasing's `claude/daily-backups` went into its pull request 9. Training passes in Compliance & Safety's pull request 13 came in through 12 and 14.
- **Maintenance-.** Its app is an older version of Maintenance. Only its facilities walkthrough was missing. It is now in [Maintenance](../apps/Maintenance/docs/facilities-demo.md).
- **Issues and wikis.** No repository had an issue. Seven had a wiki, all built from guides that are here.
- **Private data.** A pattern search of every file in every commit found no passwords, keys or databases. The only database addresses are made-up ones for tests.
- **Links.** The guides, in-app help and printable briefs now lead here. Links to old pull requests lead to the commit that brought the change in.
- **Copies.** The Git history of every repository and wiki, and its discussions, were saved outside GitHub and restored as a test. Build 71's files are saved too. The files of the 39 earlier releases, Actions logs, secrets and variables are not.

Two leftovers do no harm. The README inside each app's `CentralStorage.zip` still has old links, and five printable briefs still show an old address in print, although the link behind it works.

Still to confirm outside this repository: unpushed work on the owner's PC, any PC that hasn't updated since December 25, and any Ledger server or hosted Maintenance that still updates from an old repository.

## First review, December 25, 2026

Reviewed 25 December 2026 against B.A.R.T.A `549099fec23e0ee937ee9aa3aacccb23fbdd2d72`. The production source is this repository. All 14 main tips matched suite.json and GitHub compared each as an ancestor of the reviewed suite revision. All 356 listed pull requests were closed. The source review found no open issues. This is a point-in-time inventory, not a backup.

| App | Imported main | Branches | Divergent tips | Closed PRs |
| --- | --- | ---: | ---: | ---: |
| [Sales](../apps/Sales/) | [`6847f0e9ee`](https://github.com/bartytime4life/B.A.R.T.A/commit/6847f0e9ee237e97f0a6f4fc4981c914d4e2780c) | 1 | 0 | 20 |
| [production-demand-desk](../apps/production-demand-desk/) | [`8700ed8791`](https://github.com/bartytime4life/B.A.R.T.A/commit/8700ed87917117347b8670ab7600a44c0489d659) | 1 | 0 | 44 |
| [purchasing-manager](../apps/purchasing-manager/) | [`bdd3b25889`](https://github.com/bartytime4life/B.A.R.T.A/commit/bdd3b258893d460a4fcafbfcd376fefbeb3118d1) | 2 | 1 | 47 |
| [bartytime4life-Shipping---Receiving](../apps/bartytime4life-Shipping---Receiving/) | [`3c837aedc6`](https://github.com/bartytime4life/B.A.R.T.A/commit/3c837aedc6d873da8c9d977b300d286dd4fcef00) | 1 | 0 | 26 |
| [Accounting](../apps/Accounting/) | [`3c121393b8`](https://github.com/bartytime4life/B.A.R.T.A/commit/3c121393b860ffa63886979d6821d621e5815471) | 2 | 0 | 83 |
| [Operations](../apps/Operations/) | [`2df72f85cd`](https://github.com/bartytime4life/B.A.R.T.A/commit/2df72f85cda204631847c96049fbe2bd091fd514) | 1 | 0 | 20 |
| [Workflow](../apps/Workflow/) | [`e8d77bc01c`](https://github.com/bartytime4life/B.A.R.T.A/commit/e8d77bc01c5f7ab9a6e300fd6630b32262657b9e) | 1 | 0 | 23 |
| [Employee-portal](../apps/Employee-portal/) | [`0f4cee5e38`](https://github.com/bartytime4life/B.A.R.T.A/commit/0f4cee5e38641008dba0017b524682f11a4751cd) | 8 | 0 | 9 |
| [Maintenance](../apps/Maintenance/) | [`7d4f30ee0e`](https://github.com/bartytime4life/B.A.R.T.A/commit/7d4f30ee0ea3751e412c7af494d5cb2631074208) | 10 | 9 | 10 |
| [compliance-safety](../apps/compliance-safety/) | [`5033a86027`](https://github.com/bartytime4life/B.A.R.T.A/commit/5033a8602743421886397d53034d3beca425b162) | 15 | 14 | 16 |
| [Continuing-Education-Training](../apps/Continuing-Education-Training/) | [`06b5e9a9fe`](https://github.com/bartytime4life/B.A.R.T.A/commit/06b5e9a9fec0e706abaa940e2d664f8612acedf7) | 9 | 8 | 11 |
| [Business-Central-storage-Backup](../apps/Business-Central-storage-Backup/) | [`88fa7395d3`](https://github.com/bartytime4life/B.A.R.T.A/commit/88fa7395d3f482b8441275f7b994576539ddf0f7) | 6 | 4 | 36 |
| [Payroll](../apps/Payroll/) | [`e642fc0483`](https://github.com/bartytime4life/B.A.R.T.A/commit/e642fc0483b05e4822dcf5da17f3b69086600b4c) | 6 | 0 | 8 |
| [product-line-customer-support-](../apps/product-line-customer-support-/) | [`e6246885e9`](https://github.com/bartytime4life/B.A.R.T.A/commit/e6246885e975255d9e7fa39da3d91d4dbc6d63dc) | 3 | 0 | 3 |

## Branch decisions

Of 52 non-default branches, 16 were ancestors of their respective main. The 36 divergent tips below include squash merges and work delivered through alternate PRs. A merged PR can target another branch. Preserve these references before retirement. Do not merge a stale branch over newer code just to make the graph linear.

- Purchasing #9 carried the follow-up backup fixes from #7.
- Compliance #8 carried the earlier wiki and guides. #14 brought #12 to main with inspections and training integration. Check the closed #13 alternative against the current training interface before discarding its history.
- Central #8 implemented release checks. B.A.R.T.A now evaluates app checks in release/publish.py. Central #26 and #31 delivered Portal and launcher changes from the #27 and #29 work. Preserve older alternatives for reference.
- The separate Maintenance- project is outside suite.json. Its facilities walkthrough and old project history are not proven to be preserved in the production Maintenance app. Keep it separate pending review.

| Repository | Branch | Tip | Exact head PR |
| --- | --- | --- | --- |
| purchasing-manager | `claude/daily-backups` | `dac6eb5b48c810a1491beebdfe859f5a41ab613c` | Alternate history |
| Maintenance | `claude/ios-date-fields` | `6e58f97dec9d6e2d321992f24ddc600ed98e9b6b` | [10](https://github.com/bartytime4life/Maintenance/pull/10) merged |
| Maintenance | `claude/project-thread-3j1rvq` | `a2393355a0ce3b6cd8eae38676a01676e0cdd72f` | [9](https://github.com/bartytime4life/Maintenance/pull/9) merged |
| Maintenance | `claude/project-thread-72dl5f` | `77814cb848f160c86602f0bded1feec385388836` | [3](https://github.com/bartytime4life/Maintenance/pull/3) merged |
| Maintenance | `claude/project-thread-f7tf19` | `a53c43a47d98a68b1fffca0d466c1f412196147f` | [4](https://github.com/bartytime4life/Maintenance/pull/4) merged |
| Maintenance | `claude/project-thread-ipjthv` | `4338821f79ba5a4cb9c02a2850ce75a97944e3f7` | [5](https://github.com/bartytime4life/Maintenance/pull/5) merged |
| Maintenance | `claude/project-thread-kv0mof` | `3fa3184cd20780ff4210ad223d9ed37858038015` | [7](https://github.com/bartytime4life/Maintenance/pull/7) merged |
| Maintenance | `claude/project-thread-o2tmhl` | `f192e2b0fa763e1ff728dbffc398447060b226df` | [8](https://github.com/bartytime4life/Maintenance/pull/8) merged |
| Maintenance | `docs/demo-kit-download` | `7f534930e3e75f3e969152238d7d5ec0da61c09d` | [2](https://github.com/bartytime4life/Maintenance/pull/2) merged |
| Maintenance | `docs/eleven-customer-showcase` | `f02e8690ac503e6c63b7f26e3e2f349770f766a4` | [1](https://github.com/bartytime4life/Maintenance/pull/1) merged |
| compliance-safety | `claude/ios-date-fields` | `a7fceab73586a773b64066fa7ce99703da82b896` | [10](https://github.com/bartytime4life/compliance-safety/pull/10) merged |
| compliance-safety | `claude/project-thread-6ovedd` | `44850d4ad28ec2d9a703f06adcfcfc6a5f266aae` | Alternate history |
| compliance-safety | `claude/project-thread-72dl5f` | `1c45b69fc16a05992beeefc39a810e5ffe71955c` | [5](https://github.com/bartytime4life/compliance-safety/pull/5) merged |
| compliance-safety | `claude/project-thread-7sbvh5` | `6c1fa80e91cd9575d6397d2942ac0b55f569113d` | [16](https://github.com/bartytime4life/compliance-safety/pull/16) merged |
| compliance-safety | `claude/project-thread-dtxm85` | `80f335710f5f28d9c29c740c028fb9678a587996` | [13](https://github.com/bartytime4life/compliance-safety/pull/13) closed |
| compliance-safety | `claude/project-thread-f7tf19` | `43a020728cdd3851bbb51a0565a94f645dd9475d` | [4](https://github.com/bartytime4life/compliance-safety/pull/4) merged |
| compliance-safety | `claude/project-thread-ipjthv` | `e238593990254c15ef09d75f82dc73533d563908` | [6](https://github.com/bartytime4life/compliance-safety/pull/6) merged |
| compliance-safety | `claude/project-thread-o2tmhl` | `ec68b6f3d943eaeb52b6e4898da0685d044b3fe5` | [8](https://github.com/bartytime4life/compliance-safety/pull/8) merged |
| compliance-safety | `claude/project-thread-q2w1an` | `8edac729f893d630ebc9a782201d77d6216bdb93` | Alternate history |
| compliance-safety | `claude/project-thread-qb7rdp` | `2e294de24b1f99e64a0114271b1f1d74fd0f73a7` | [15](https://github.com/bartytime4life/compliance-safety/pull/15) merged |
| compliance-safety | `claude/project-thread-uod5uv` | `7313fadbafddb87ccd5086a883b962f74ef25c5c` | [9](https://github.com/bartytime4life/compliance-safety/pull/9) merged |
| compliance-safety | `claude/project-thread-vhagkl` | `352ae2b8043d80c701d0f31d46b6e2412709f662` | [7](https://github.com/bartytime4life/compliance-safety/pull/7) merged |
| compliance-safety | `docs/demo-kit-download` | `6ca80339c95456ac8f60b916b644f43fef834dae` | [2](https://github.com/bartytime4life/compliance-safety/pull/2) merged |
| compliance-safety | `docs/eleven-customer-showcase` | `bcc4e7d2552ab7119b395ade6ef7ca74ae4b6481` | [1](https://github.com/bartytime4life/compliance-safety/pull/1) merged |
| Continuing-Education-Training | `claude/project-thread-3ijd8e` | `9f516f6041502492b9fce857907a8b7109fbad11` | [5](https://github.com/bartytime4life/Continuing-Education-Training/pull/5) merged |
| Continuing-Education-Training | `claude/project-thread-72dl5f` | `b1c092b9f3c04ffc0766bbd4b2a889cf51a27b91` | [7](https://github.com/bartytime4life/Continuing-Education-Training/pull/7) merged |
| Continuing-Education-Training | `claude/project-thread-dtxm85` | `314428b085244aac8d25715c56047a56887d390d` | [11](https://github.com/bartytime4life/Continuing-Education-Training/pull/11) merged |
| Continuing-Education-Training | `claude/project-thread-f7tf19` | `a66a49b5b645968c54b2e1462e37d2540b752aa4` | [4](https://github.com/bartytime4life/Continuing-Education-Training/pull/4) merged |
| Continuing-Education-Training | `claude/project-thread-ipjthv` | `3a72c1a688787be579351fd3408799791b0eb4c3` | [8](https://github.com/bartytime4life/Continuing-Education-Training/pull/8) merged |
| Continuing-Education-Training | `claude/project-thread-t25m7c` | `d915ac7efd0549ff63903f5248ab787803732f07` | [3](https://github.com/bartytime4life/Continuing-Education-Training/pull/3) merged |
| Continuing-Education-Training | `docs/demo-kit-download` | `ccf635381b83a18caf88e2f474c48a232a296d59` | [2](https://github.com/bartytime4life/Continuing-Education-Training/pull/2) merged |
| Continuing-Education-Training | `docs/eleven-customer-showcase` | `343d8bb42968656f43de4a3cbb57911802e941bf` | [1](https://github.com/bartytime4life/Continuing-Education-Training/pull/1) merged |
| Business-Central-storage-Backup | `claude/project-thread-ii850q` | `7fb77f84d044a75722653a50a7b5b26f50a4cc1c` | Alternate history |
| Business-Central-storage-Backup | `claude/project-thread-o2tmhl` | `5a0ae61451239e6b05bd07650f9a1cdd140d19df` | [27](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/27) closed |
| Business-Central-storage-Backup | `claude/tested-updates` | `895a13b50f64f438862aaf15521391714a5c622d` | [12](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/12) closed |
| Business-Central-storage-Backup | `claude/wait-for-checks` | `360a410d81f8e65986e5ad54b6b060260be7706c` | [9](https://github.com/bartytime4life/Business-Central-storage-Backup/pull/9) closed |

## Before permanent removal

1. Recheck remote heads, open work and tags. Use `node tools/verify-imports.mjs` from a full clone. The command checks committed ancestry and folder presence, not remote changes, tags, release assets or wiki history.
2. Preserve independent mirrors including all branch and tag refs, LFS objects where used, wiki repositories, review discussions, attachments and release assets. Restore into an empty location and verify contents before deleting the source. Do not put private support material in this public repository.
3. Done on December 27, 2026: the links in guides, in-app help and printable briefs.
4. Verify a clean installation and an upgrade from the last standalone installer. Check the Ledger server migration on each platform with disposable books and validate restore. Existing installations cannot be inferred from CI.
5. Keep Business-Central-storage-Backup at its existing address while old clients may still request Build 71. Removing it breaks their update path. Require evidence of migration or an independent recovery route for offline machines. See [switch-over](switch-over.md).
