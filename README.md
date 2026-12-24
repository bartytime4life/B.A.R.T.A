# Mainspring

The Business Suite in one repository. The eleven apps still live in their own repositories. This branch holds what's needed to bring them together here.

- [MERGE.md](MERGE.md): the plan, what was tested and what has to happen before the switch
- `suite.json`: the apps to include
- `tools/import_suite.py`: brings the apps into `apps/` with their full history, and refreshes them later
- `.github/workflows/`: each app's tests, plus one run of all the apps together

Until the switch described in MERGE.md, keep making changes in the separate app repositories. Installed PCs still update from those.
