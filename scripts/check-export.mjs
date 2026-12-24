import { selectRoot } from '../server.mjs';
import { readExport } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

try {
  const root = selectRoot({}, process.env, new URL('../operations-root.txt', import.meta.url));
  if (!root || process.argv.length !== 3) throw Error('Configure a local site and pass one absolute export folder.');
  const report = buildReport(readExport(root, process.argv[2]), { demo: false });
  // Print coverage without business records or individual finding details.
  console.log(JSON.stringify({
    source: 'Read-only export', site: report.site.site, exportId: report.exportId, controlsAsOf: report.controlsAsOf,
    feeds: report.feeds,
    checks: report.checks, findings: report.findings.length,
  }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
