# Bundled Operations checks

When Operations saves a Drive-backed report, Workflow compares its optional `sourceDigest` with the four local outboxes. The full `digest` still identifies the saved file and includes any additional evidence. Older reports continue to use `digest` for both purposes. Changed source files or expired dated controls cause Workflow to recalculate from local records. Workflow does not fetch private financial evidence from Drive.

Workflow notices when two apps disagree because it carries the same checks as [Operations](https://github.com/bartytime4life/Operations). You do not need Operations for that. [What creates a task](tasks.md) explains the tasks they lead to. This page is for developers who refresh the copy.

The files come from [bartytime4life/Operations at 29af8058266793918bf54cf5b066cef7a583e257](https://github.com/bartytime4life/Operations/tree/29af8058266793918bf54cf5b066cef7a583e257). Workflow includes the six unchanged modules needed to read and reconcile published outboxes and the complete [0.2.3 alignment contract](alignment/README.md).

- `reader.mjs` verifies the site and its published batches.
- `report.mjs` builds the report using `reconcile.mjs`, `returns.mjs`, `dispatch.mjs` and `sales.mjs`.

The Operations server, user interface, demo and scheduled report writer remain upstream. Workflow builds reports in memory. Its own task rules live in [lib/integration.mjs](../lib/integration.mjs).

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
