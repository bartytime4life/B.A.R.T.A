# Maintain the field guide

[Field guide](guide/Home.md) · [Repository](../README.md) · [History and test evidence](guide/Project-history.md)

## Refresh demo material

Use an isolated development checkout, Node 24+, npm and local Google Chrome. No live site, real accounts or customer screenshots are needed.

```sh
npm ci --ignore-scripts
npm test
npm run guide
npm run wiki
```

1. [The layout suite](../scripts/layouts.mjs) exercises fictional records and saves PNGs at five viewport sizes. Check any failure before refreshing the public gallery.
2. [Figure generation](../scripts/guide-art.mjs) reads the sample report directly. Check sample IDs, quantities, price arithmetic and descriptions against `node server.mjs --demo --report` if the fixture changes.
3. [The print script](../scripts/guide-pdf.mjs) copies selected demo images, checks image loading and footer clearance, and prints [the editable brief](brief.html) with Chrome. Review both pages of the [PDF](Operations-brief.pdf) at actual size. Keep the fictional-data label and verify hyperlinks. Browser builds may change PDF metadata.
4. Source pages live in [docs/guide](guide/Home.md). Use relative Markdown links within the repo. Add new page names to the ordered list in [the wiki builder](../scripts/wiki.mjs). It checks local inline Markdown file targets and produces `dist/wiki`, with GitHub links, images, sidebar and footer. It does not validate remote URLs or anchors. Review them separately.

## Publish without overwriting other work

The main repository and GitHub wiki have separate histories. Submit source changes through a PR. For wiki publishing, clone the initialized wiki separately into an empty location. Fetch and review changes in existing clones before copying any files. Inspect the diff against the latest wiki and bring independent edits back to the guide first.

```sh
git clone https://github.com/bartytime4life/Operations.wiki.git dist/wiki-publish
```

Copy only the reviewed pages, sidebar, footer, images and PDF from `dist/wiki` to the wiki clone. Keep any unrelated pages. Check for stale renamed files, business data, local paths and unrelated edits. Commit the reviewed files in the clone and push without force. Open Home, test navigation and inspect the figures as a signed-out reader. Never commit the clone to Operations.

If check definitions or exchange formats change, also update the [operating guide](operating-guide.md) and [verification notes](verification.md). Preserve the versions used for earlier exercises. Do not rewrite historical outcomes to match a newer release.
