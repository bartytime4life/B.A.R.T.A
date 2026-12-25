# Working on Product Support

- Node.js 24, ES modules, no packages, no semicolons. Browser code is plain HTML, CSS and JavaScript.
- `public/domain.js` is shared by the server and the page. Keep the database and hidden clocks out of it.
- All rules live in `lib/store.mjs`. The page may hide a button, but the server decides.
- The store's time comes from `store.clock`, so tests and the sample can move it.
- Forms send the `rev` they were opened with. Every update has to check it. Private notes and “I told them” are the exceptions.
- Costs are whole cents. The last covered day is saved on the serial number.
- Never put customer names or contact details in the activity log. `erase` can't reach it.
- When a new field can identify a customer, add it to `erase` and its test.
- Escape everything that goes into HTML with `esc`, and use the `csv` helper for downloads.
- Nothing is sent to a customer without a person sending it.
- Use made-up people, `example.com` addresses and 555-01xx numbers. This repository is public.
- Other apps' files are read in `lib/feeds.mjs` only. The contract is in Operations' `docs/alignment`. Never write to the shared folder, and leave out prices and addresses.
- `assistant.cjs`, `assistant.test.cjs`, `public/assistant.js` and `public/assistant.css` are the same in every app that has them. A test compares them. What the model may read is decided in `public/facts.js`.
- `CentralStorage.zip`, `Install.cmd`, `Install-Backup.ps1`, `Ensure-*.ps1`, `install-backup.cjs`, `central-backup.cjs`, `suite-restart.cjs` and `restart-client.js` are copies from Business-Central-storage-Backup. Change them there.
- Keep `docs/limits.md` true. Say what was not tested.

Run `node --test` with `WORKFLOW_SOURCE` and `SHIPPING_SOURCE` set to checkouts of those apps, then `node scripts/browser.mjs` (needs Playwright). Add `--pictures` to redraw the pictures.
