// Time one refresh as a site grows. Run it with: node scripts/size.mjs
// It copies the sample's documents under new numbers into a temporary site.
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { demoSnapshot } from '../src/demo.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

const copies = process.argv.slice(2).map(Number);
if (!copies.length) copies.push(1, 60, 300, 600);
if (copies.some(n => !Number.isInteger(n) || n < 1 || n > 9999)) throw Error('Use whole numbers from 1 to 9999.');

const { site, events } = demoSnapshot();
const catalog = new Set(['item', 'vendor', 'stock_balance']);
const number = /\b(DS|MR|PR|PO|AV|GR|SH|VI|PAY)-(\d{4})\b/g;

function grow(root, times) {
  writeFileSync(join(root, 'site.json'), JSON.stringify(site));
  const manifests = new Map(), last = new Map();
  let changes = 0;
  for (let n = 0; n < times; n++) {
    const rows = events.filter(e => n === 0 || !catalog.has(e.type));
    for (const batch of Map.groupBy(rows, e => e.batch).values()) {
      const { module, type } = batch[0];
      const sequence = (last.get(type) ?? 0) + 1;
      last.set(type, sequence);
      if (!manifests.has(module)) {
        mkdirSync(join(root, 'outbox', module), { recursive: true });
        manifests.set(module, []);
      }
      const name = [module, type, String(sequence).padStart(6, '0'), 'jsonl'].join('.');
      const body = batch.map(({ batch: _, ...event }) => JSON.stringify(event) + '\n').join('')
        .replace(number, (_, prefix, id) => prefix + '-' + String(Number(id) + n * 10000).padStart(4, '0'));
      writeFileSync(join(root, 'outbox', module, name), body);
      manifests.get(module).push({ name, bytes: Buffer.byteLength(body), sha256: hash('sha256', body), records: batch.length });
      changes += batch.length;
    }
  }
  for (const [module, files] of manifests) {
    writeFileSync(join(root, 'outbox', module, 'manifest.json'), JSON.stringify({ spec: site.spec, site: site.site, module, files }));
  }
  return { files: [...manifests.values()].flat().length, changes };
}

for (const times of copies) {
  const root = mkdtempSync(join(tmpdir(), 'operations-size-'));
  try {
    const size = grow(root, times);
    const runs = [];
    let report;
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      report = buildReport(readSnapshot(root), { now: new Date('2026-12-22T18:00:00Z') });
      runs.push(performance.now() - start);
    }
    if (Object.values(report.feeds).some(f => f.state !== 'verified')) throw Error('The copied site did not verify.');
    const seconds = (runs.sort((a, b) => a - b)[1] / 1000).toFixed(2);
    console.log(`${size.changes} record changes in ${size.files} files: ${seconds} s`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
