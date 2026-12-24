import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { demoSnapshot, writeDemo } from '../src/demo.mjs';
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };
import fields from '../docs/alignment/records.json' with { type: 'json' };

test('the December example preserves revisions and separates ordered, received and billed quantities', () => {
  const { events } = demoSnapshot();
  const history = id => events.filter(e => e.id === id);
  const current = id => history(id).at(-1).record;
  const need = history('MR-1002');
  assert.deepEqual(need.map(e => e.record.qty), [48, 60]);
  assert.ok(need[0].at < history('PO-4002')[0].at && history('PO-4002')[0].at < need[1].at);
  const line = current('PO-4002').lines[0];
  assert.deepEqual([line.mr, line.qty, line.received_qty], ['MR-1002', 48, 36]);
  assert.equal(current('GR-6002').arrival, 'AV-5002');
  assert.equal(current('VI-7002').lines[0].qty, 42);
  assert.ok(current('VI-7002').lines[0].price > line.price);
  assert.equal(current('VI-7001').paid, current('VI-7001').total);
  assert.ok(!events.some(e => e.record.arrival === 'AV-5003'));
  assert.ok(!events.some(e => e.type === 'requisition' && e.record.lines.some(l => l.mr === 'MR-1004')));
});

test('demo outboxes use the shared contract and reproduce the built-in example byte for byte', t => {
  const dir = mkdtempSync(join(tmpdir(), 'operations-demo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'site');
  const { site, events, feeds } = demoSnapshot();
  writeDemo(root);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'site.json'))), site);
  assert.throws(() => writeDemo(root), /empty demo directory/);
  const rows = [];
  for (const module of ownership.modules) {
    const folder = join(root, 'outbox', module);
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json')));
    assert.equal(manifest.site, site.site);
    assert.equal(manifest.module, module);
    assert.equal(manifest.files.length, feeds[module].batches);
    const sequence = new Map();
    const revisions = new Map();
    for (const entry of manifest.files) {
      const bytes = readFileSync(join(folder, entry.name));
      assert.equal(bytes.length, entry.bytes);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256);
      const text = bytes.toString('utf8');
      assert.ok(text.endsWith('\n') && !text.includes('\r'));
      const lines = text.slice(0, -1).split('\n').map(line => JSON.parse(line));
      assert.equal(lines.length, entry.records);
      const type = lines[0].type;
      sequence.set(type, (sequence.get(type) ?? 0) + 1);
      assert.equal(entry.name, [module, type, String(sequence.get(type)).padStart(6, '0'), 'jsonl'].join('.'));
      for (const row of lines) {
        assert.equal(row.type, type);
        assert.equal(ownership.records[type].owner, module);
        assert.equal(row.site, site.site);
        assert.equal(row.module, module);
        assert.equal(row.rev, (revisions.get(row.id) ?? 0) + 1);
        revisions.set(row.id, row.rev);
        const r = row.record;
        assert.equal(r.id, row.id);
        assert.equal(r.updated_at, row.at);
        assert.equal(r.updated_by, row.by);
        for (const key of [...fields.common, ...fields.records[type]]) assert.ok(Object.hasOwn(r, key), key);
        for (const line of r.lines ?? []) {
          for (const key of fields.records[type + '_line']) assert.ok(Object.hasOwn(line, key), key);
        }
        rows.push({ ...row, batch: entry.name });
      }
    }
    assert.equal(revisions.size, feeds[module].records);
  }
  assert.equal(JSON.stringify(rows), JSON.stringify(events));
});
