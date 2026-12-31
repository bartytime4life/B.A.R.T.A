# Update the suite

You don't have to do anything. Windows looks for a new version when you sign in and every 15 minutes. It makes a backup first, and changes nothing if that fails.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/images/graphics/release-pipeline-dark.svg">
  <img alt="From a change to your PC. A merged change is tested, built into a draft release, published by the owner, and then installed by each PC after a fresh backup." src="../docs/images/graphics/release-pipeline-light.svg" width="100%">
</picture>

## Get the new version sooner

1. Save your work in every app.
2. Close the B.A.R.T.A page and open it again. Apps restart by themselves when nobody has a page open.

## Check that it worked

Open `Updates\status.txt` in `%LOCALAPPDATA%\Programs\Business Suite`.

**Which build is it?** The file names it, such as `suite-212-1-b41357e175`. The first number is the build.

| It says | It means |
| --- | --- |
| **current** | The app has the newest version |
| **deferred** | Someone changed a program file, or the folder moved. The app keeps its version |
| **No changes made because backup did not complete** | [Fix the backup](Back-Up-and-Recover.md). Updates then carry on |

Your records are never replaced by an update. There is no button to go back to an older version. [More about updates](../docs/install-and-update.md#how-updates-arrive).
