# Development

No build step is needed to run the portal, and there are no packages to install.

| File | Holds |
| --- | --- |
| `public/catalog.js` | Every kind of section, template, color set. **Start here to add a kind** |
| `public/engine.js` | The rules: visibility, permissions, validation, every action |
| `public/views.js`, `setup.js`, `screen.js`, `app.js` | What employees see, setup, the TV, and events |
| `server.mjs`, `accounts.mjs`, `store.mjs`, `backup.mjs` | HTTP, sign-in, SQLite, copies |
| `workflow.mjs`, `mail.mjs`, `suite.mjs` | Tasks in Workflow, e-mail, the other apps |
| `public/sample.js` | The made-up company |
| `scripts/build.mjs` | Writes `docs/demo.html` and `docs/content.md` |
| `suite-restart.cjs`, `restart-client.js`, `central-backup.cjs`, `CentralStorage.zip`, `Install*`, `Ensure-*` | Copies from [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup). Change them there |
| `disk-drafts.js` | Empty on purpose. The suite's copy stores unsaved forms, and those can hold reports without a name |

The server and the offline demo run the same engine. The demo joins all browser files into one script, so top-level names must be unique across them.

The setup files come from `python bundle.py "Employee Portal" <folder>` in Central Storage Backup, without `install-backup.cjs`. The two restart files are in its `companion` folder.

## Add a kind of section

Add an entry to `types` in `catalog.js` with its fields, abilities and advice. Forms, pages, search, setup and the content guide pick it up. Existing portals don't get new built-in sections by themselves yet. Their administrators can choose **Add a section**.

## Check a change

```text
npm run build         # after a change in public/
npm test              # rules, server, sign-in, files, backups, Workflow, e-mail, restarts
npm run test:browser  # needs Playwright, see the top of scripts/browser.mjs
node scripts/pictures.mjs  # new pictures for the guides, also with Playwright
```

One test uses the real Workflow app. It finds a checkout next to this folder, or where `WORKFLOW_SOURCE` points, and is skipped without one.
