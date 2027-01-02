# Releases

One release holds the whole suite. A program builds and tests it, and the owner decides when it goes out.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/release-pipeline-dark.svg">
  <img alt="From a change to your PC. A merged change is tested, built into a draft release, published by the owner, and then installed by each PC after a fresh backup." src="images/graphics/release-pipeline-light.svg" width="100%">
</picture>

## From merge to PC

```mermaid
flowchart TD
    A[Change merged to main] --> B{Did the app's own checks<br>pass on this exact version?}
    B -->|Yes| C[Use the new version]
    B -->|No, or not within 20 minutes| D[Keep the app's<br>published version]
    C --> E{Did Central's checks pass?}
    D --> E
    E -->|No| F[No release]
    E -->|Yes| G[Draft release]
    G --> H{Owner publishes it?}
    H -->|Not yet| I[PCs see nothing.<br>A newer draft replaces it]
    H -->|Yes| J[PCs find it within<br>15 minutes, back up<br>and update]
```

- The **Suite release** job runs after each merge and once an hour. The hourly run picks up apps whose tests took longer.
- An app's version is the last commit that changed its folder. A change outside `apps/` and `front-door/`, such as to these pages, makes no new app version.
- **Only one draft exists.** A newer one replaces it, so check the number before you publish.
- PCs accept only releases that GitHub's own release job made.

## What is in a release

| File | For |
| --- | --- |
| `BusinessSuiteSetup.ps1` | Installing on a new PC |
| `BusinessSuiteUpdate.zip` | Setup and the updater download it. About 45 MB |
| `BusinessSuiteDemoKit.zip` | Thirteen offline demos, pictures and printable briefs. About 5 MB |
| `SHA256SUMS.txt` | Fingerprints to compare |
| `versions.json` | The exact version of every app |

## Published so far

| Build | Published, Chicago time | |
| --- | --- | --- |
| [65](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-65-1-0d95bd1c33) | December 25, 2026, 12:24 PM | The first from this repository |
| [76](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-76-1-6cd0ed50c4) | December 25, 2026, 1:24 PM | The first that existing PCs took from here |
| [91](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-91-1-cdb18397cc) | December 25, 2026, 4:31 PM | |
| [199](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-199-1-1fb44a856c) | December 28, 2026, 12:46 PM | |
| [212](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-212-1-b41357e175) | December 28, 2026, 5:11 PM | |
| [401](https://github.com/bartytime4life/B.A.R.T.A/releases/tag/suite-401-1-79d8d2926c) | January 2, 2027, 12:18 AM | Switch to B.A.R.T.A, Make payday and [the rest of this list](roadmap.md#added-in-build-401) |

The [release page](https://github.com/bartytime4life/B.A.R.T.A/releases) always has the newest list. Build numbers count every run of the job, so most numbers were never published.

## Publish a draft

1. Open [Releases](https://github.com/bartytime4life/B.A.R.T.A/releases) and read the draft. It lists each app that changed.
2. Look at the pull requests behind it. Their **install** job should be green. A green run on `main` doesn't include that job.
3. For a careful check, run **Suite release** by hand from the Actions tab. That installs, backs up and recovers on a clean Windows machine.
4. Choose **Edit**, keep **Set as the latest release** ticked, and publish.
5. On a PC, wait up to 15 minutes, then read `Updates\status.txt`.

## Settings

The repository variable `SUITE_RELEASES` has to be `on`, or no draft is made. Build the package without publishing with `python release/publish.py`, which writes to `dist/`.
