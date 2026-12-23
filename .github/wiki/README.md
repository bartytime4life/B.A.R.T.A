# The wiki

The [wiki](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/wiki) is made from the guides in [docs](../../docs/README.md), so there's only one text to keep right. Don't edit the wiki itself. A change there is replaced the next time.

| File | What it does |
| --- | --- |
| `build.mjs` | Turns the guides into wiki pages, with the menu and links that work there |
| `welcome.md` | The top of the wiki's home page. The rest comes from `docs/README.md` |
| `../workflows/wiki.yml` | Publishes the pages when a change to the guides reaches `main` |

## Change a page

1. Edit the guide in `docs`, or `CHANGELOG.md`.
2. Run `node .github/wiki/build.mjs /tmp/wiki`. It names any link, heading or picture that doesn't exist. Each pull request runs it too.
3. Merge to `main`. The wiki follows within a minute or two.

To add a guide, make a file in `docs` with one `# Heading`, which becomes the page's name, and add it to the list under **All the guides** in `docs/README.md`. That list is also the wiki's menu.

Pages that someone makes in the wiki by hand are left alone.

## The first time

GitHub creates a wiki only when someone saves its first page. If the **Wiki** run says that the wiki isn't there yet:

1. Open [Settings](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/settings), and tick **Wikis** under **Features**.
2. Open [the first page](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/wiki/_new), and choose **Save page**. What it says doesn't matter.
3. Open the failed run under [Wiki](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving/actions/workflows/wiki.yml), and choose **Re-run jobs**.
