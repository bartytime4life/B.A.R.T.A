# The wiki pages

B.A.R.T.A publishes no wiki. Readers use the guides in [docs](../../docs/README.md). `build.mjs` still turns them into wiki pages, because that checks every link, heading and picture. Each pull request runs it.

| File | What it does |
| --- | --- |
| `build.mjs` | Turns the guides into wiki pages and reports what doesn't exist |
| `welcome.md` | The top of the home page. The rest comes from `docs/README.md` |

## Change a guide

1. Edit it in `docs`, or `CHANGELOG.md`.
2. Run `node .github/wiki/build.mjs /tmp/wiki`.

To add a guide, make a file in `docs` with one `# Heading`, and add it to the list under **All the guides** in `docs/README.md`.
