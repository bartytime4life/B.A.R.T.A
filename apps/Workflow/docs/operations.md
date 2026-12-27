# Bundled Operations checks

Workflow notices when two apps disagree because it carries the same checks as [Operations](https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations). You do not need Operations for that. [What creates a task](tasks.md) explains the tasks they lead to. This page is for developers who refresh the copy.

The files come from [bartytime4life/Operations at 712726c83595e48f722140fa4480e01bf3dbe464](https://github.com/bartytime4life/B.A.R.T.A/tree/712726c83595e48f722140fa4480e01bf3dbe464). Workflow includes the six unchanged modules needed to read and reconcile published outboxes and the complete [0.2.3 alignment contract](alignment/README.md).

- `reader.mjs` verifies the site and its published batches.
- `report.mjs` builds the report using `reconcile.mjs`, `returns.mjs`, `dispatch.mjs` and `sales.mjs`.

The Operations server, user interface, demo and scheduled report writer remain upstream. Workflow builds reports in memory. Its own task rules live in [lib/integration.mjs](../lib/integration.mjs).

## Reports that Operations saved

Operations can save a report together with a Drive review or extra financial evidence. To see whether such a report is still current, Workflow compares its `sourceDigest` with the four outboxes, and its `booksDigest` with [Ledger’s summary of its books](tasks.md#payables-clerk), the file `outbox/ledger/books.json`. The full `digest` also covers the extra evidence. Older reports have only the `digest`, which then serves both purposes.

If the shared files have changed, or dated evidence has expired, Workflow runs the checks itself on the local records. It never fetches anything from Drive.

## Update the bundled files

1. Check out the desired Operations commit in a separate trusted folder. Review its reader, report, imports and contract changes.
2. From that checkout, replace the modules above under `src/` and the entire `docs/alignment/` directory, including the upstream checksum file. Keep their original contents. If dependencies change, update this list and the file list in [the comparison script](../scripts/operations-smoke.mjs).
3. Update the full commit in this document and the Operations checkout in [Workflow checks](../.github/workflows/checks.yml).
4. Run the following commands from the Workflow root with all six pinned companion checkouts in `companions/`.

```sh
npm run check
npm run test:operations -- companions/Operations
npm run test:dock -- companions
npm run test:purchasing -- companions
npm run test:purchase-cycle -- companions
npm run test:suite -- companions
```

The Operations test compares each file with the supplied checkout, ignoring CRLF versus LF line endings. It then uses the upstream demo writer and the bundled reader on a temporary site. The offline tests also check the contract hashes, task routing and producer fixtures.

**Next:** [development](development.md), or [the shared file contract](alignment/README.md).
