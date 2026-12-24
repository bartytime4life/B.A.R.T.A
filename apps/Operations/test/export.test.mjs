import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeReplay } from '../scripts/replay.mjs';
import { readExport, readProduction, readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';
import { demoSnapshot } from '../src/demo.mjs';

test('all 23 rules run with complete sample evidence without exposing approval identities', () => {
  const data = demoSnapshot();
  const controls = { asOf: '2026-12-22', payables: { source: 11, ledger: 11 },
    inventory: { source: 22, ledger: 22 }, invoiced: {}, approvers: {} };
  for (const event of data.events) {
    if (event.type === 'shipment') controls.invoiced[event.id] = true;
    if (event.type === 'payment') controls.approvers[event.id] = 'test-reviewer';
  }
  const r = buildReport({ ...data, controls }, { demo: true });
  assert.equal(new Set(r.checks.map(c => c.code)).size, 23);
  assert.deepEqual(r.checks.filter(c => c.state === 'unavailable'), []);
  assert.ok(!JSON.stringify(r).includes('test-reviewer'));
});

test('exports use the local site and never fill gaps from local feeds', t => {
  const base = mkdtempSync(join(tmpdir(), 'operations-export-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = writeReplay(join(base, 'local'));
  const folder = writeReplay(join(base, 'My Drive'));
  assert.throws(() => readSnapshot(folder), /outside synced folders/);
  const local = readSnapshot(root);
  const { exportId, ...exported } = readExport(root, folder);
  assert.deepEqual(exported, local);
  assert.equal(readProduction(root, folder).drive.active, true);
  assert.equal(buildReport(readExport(root, folder)).checks.length, 23);
  const desk = join(folder, 'outbox', 'desk');
  renameSync(desk, join(base, 'original'));
  mkdirSync(desk);
  const manifest = join(desk, 'manifest.json');
  const data = { spec: local.site.spec, module: 'desk', site: local.site.site, files: [] };
  writeFileSync(manifest, JSON.stringify(data));
  assert.throws(() => readExport(root, folder), /desk \(empty\)/);
  writeFileSync(manifest, JSON.stringify({ ...data, site: 'other' }));
  assert.throws(() => readExport(root, folder), /desk \(invalid\)/);
  assert.throws(() => readExport(root, base), /desk \(missing\)/);
  assert.deepEqual(readSnapshot(root), local);
  assert.equal(readProduction(root, folder).drive.active, false);
});

test('automatic intake rechecks the export, rejects mismatched controls and never merges histories', t => {
  const base = mkdtempSync(join(tmpdir(), 'operations-intake-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = writeReplay(join(base, 'site'));
  const folder = join(base, 'My Drive');
  assert.equal(readProduction(root, folder).drive.active, false);
  writeReplay(folder);
  const initial = readProduction(root, folder);
  assert.ok(initial.drive.active);
  const path = join(folder, 'controls.json');
  const controls = { exportId: initial.exportId, site: initial.site.site, currency: initial.site.currency,
    asOf: '2026-12-22', payables: { ledger: 130, source: 120 } };
  const now = new Date('2026-12-22T17:00:00Z');
  writeFileSync(path, JSON.stringify(controls));
  const report = buildReport(readProduction(root, folder), { now });
  assert.equal(report.sourceDigest, buildReport(readSnapshot(root), { now }).digest);
  assert.equal(report.sourceDigest, buildReport(initial, { now }).sourceDigest);
  assert.ok(report.findings.some(f => f.code === 'R12'));
  assert.notEqual(report.digest, buildReport(initial, { now }).digest);
  for (const bad of [{ exportId: 'old' }, { currency: 'EUR' }, { invoiced: { unknown: false } },
    { approvers: { unknown: 'a' } }, { inventory: { ledger: 1.1, source: 1 } }]) {
    writeFileSync(path, JSON.stringify({ ...controls, ...bad }));
    assert.equal(readProduction(root, folder).drive.active, false);
  }
  const other = writeReplay(join(base, 'other'), 'returns');
  assert.match(readProduction(root, other).drive.message, /conflicts/);
});
