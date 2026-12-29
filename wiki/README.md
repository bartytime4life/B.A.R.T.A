# The wiki's source

These pages become the [GitHub wiki](https://github.com/bartytime4life/B.A.R.T.A/wiki). Edit them here, in a pull request, not in the wiki itself. The next publish replaces whatever is there.

## Build it

```sh
node tools/docs/check.mjs
node tools/docs/wiki.mjs /tmp/barta-wiki
```

The first command checks every link, picture and heading. The second writes the finished pages, with the pictures they use.

## Publish it

GitHub makes a wiki's storage only after someone saves its first page in the browser.

1. **Once:** open the [wiki](https://github.com/bartytime4life/B.A.R.T.A/wiki), choose **Create the first page**, and **Save page**. Its text doesn't matter.
2. Get the wiki, beside this repository and not inside it: `git clone https://github.com/bartytime4life/B.A.R.T.A.wiki.git ../B.A.R.T.A.wiki`
3. Build into that folder: `node tools/docs/wiki.mjs ../B.A.R.T.A.wiki`
4. In that folder: `git add -A`, `git commit -m "Update the wiki"` and `git push`.

Publish only from `main`, because the pages link to files there.

## Add a page

Make `New-Page.md` here with one `# Heading`, and add it to [`_Sidebar.md`](_Sidebar.md). The file name becomes the address.
