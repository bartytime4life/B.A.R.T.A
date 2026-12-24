// Offline review for an existing synthetic Northline run. Leave originals intact.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { reviewCompany } from '../src/source-audit.mjs';
import { offlineReview } from './offline-review.mjs';

const company = process.argv[2];
if (!company || !isAbsolute(company) || process.argv.length !== 3) {
  throw Error('Pass the absolute path to a Northline test company.');
}
const report = reviewCompany(join(company, 'site'), join(company, 'export'));
if (report.site.site !== 'northline-test') throw Error('Expected an isolated Northline exercise.');
const output = mkdtempSync(join(company, 'Source-review-' + report.today + '-'));
const save = (name, data) => writeFileSync(join(output, name), data, { flag: 'wx', mode: 0o600 });
const csv = [['Date', 'Rule', 'Check', 'Coverage', 'Evidence', 'Findings', 'Owner']];
for (const check of report.checks) {
  csv.push([
    report.today,
    check.code,
    check.title,
    check.state,
    check.note,
    report.findings.filter((f) => f.code === check.code).length,
    check.resolver,
  ]);
}
save(
  'reconciliation.csv',
  csv.map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(',')).join('\r\n') +
    '\r\n',
);
save('review.json', JSON.stringify(report, null, 2));
save('Northline.html', offlineReview({ ...report, demo: true }));
console.log(output);
for (const state of ['checked', 'partial', 'unavailable'])
  console.log(state, report.checks.filter((c) => c.state === state).length);
console.log('findings', report.findings.length);
if (report.checks.some((c) => c.state !== 'checked')) process.exitCode = 2;
