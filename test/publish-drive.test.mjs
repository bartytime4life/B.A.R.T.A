import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync,
  symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeReplay } from '../scripts/replay.mjs';
import { publishDrive } from '../scripts/publish-drive.mjs';
import { readProduction, readSnapshot } from '../src/reader.mjs';

function setup(t) {
  const base = mkdtempSync(join(tmpdir(), 'operations-publish-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = writeReplay(join(base, 'source')), folder = join(base, 'My Drive');
  mkdirSync(folder);
  return { base, root, folder, run: () => publishDrive(root, folder, 'prairie-test') };
}

test('four empty feeds can grow into a complete export without a database copy or repeat writes', t => {
  const { base, root, folder, run } = setup(t);
  const original = readSnapshot(root);
  const out = join(root, 'outbox');
  renameSync(out, join(base, 'full'));
  mkdirSync(out);
  for (const module of Object.keys(original.feeds)) {
    mkdirSync(join(out, module));
    writeFileSync(join(out, module, 'manifest.json'), JSON.stringify({
      site: original.site.site, spec: original.site.spec, module, files: [],
    }));
  }
  assert.ok(Object.values(run()).every(x => x.written === 1 && x.records === 0));
  const empty = readProduction(root, folder);
  assert.ok(empty.drive.active);
  assert.match(empty.drive.message, /No records/);
  renameSync(out, join(base, 'empty'));
  renameSync(join(base, 'full'), out);
  writeFileSync(join(out, 'desk', 'private.sqlite'), 'never copy');
  assert.equal(readProduction(root, folder).drive.active, false);
  assert.ok(Object.values(run()).every(x => x.written === x.batches + 1));
  assert.deepEqual(readdirSync(folder), ['outbox']);
  assert.ok(!readdirSync(join(folder, 'outbox', 'desk')).includes('private.sqlite'));
  const live = readProduction(root, folder);
  assert.ok(live.drive.active);
  assert.deepEqual(live.events, original.events);
  assert.ok(Object.values(run()).every(x => x.written === 0));
  renameSync(out, join(base, 'full'));
  renameSync(join(base, 'empty'), out);
  assert.ok(Object.values(run()).every(x => x.state === 'blocked'));
});

test('corrupt sources and conflicting targets are isolated and never overwritten', t => {
  const { root, folder, run } = setup(t);
  assert.throws(() => publishDrive(root, root, 'prairie-test'));
  assert.ok(Object.values(publishDrive(root, folder, 'other')).every(x => x.state === 'blocked'));
  const dst = join(folder, 'outbox', 'desk');
  mkdirSync(dst);
  const batch = 'desk.demand_signal.000001.jsonl';
  writeFileSync(join(dst, batch), 'conflict');
  writeFileSync(join(root, 'outbox', 'ledger', 'manifest.json'), 'broken');
  const result = run();
  assert.equal(result.desk.state, 'blocked');
  assert.equal(result.ledger.state, 'blocked');
  assert.equal(result.shipping.state, 'mirrored');
  assert.equal(result.purchasing.state, 'mirrored');
  assert.deepEqual(readdirSync(dst), [batch]);
  assert.equal(readFileSync(join(dst, batch), 'utf8'), 'conflict');
  writeFileSync(join(dst, batch), readFileSync(join(root, 'outbox', 'desk', batch)));
  assert.equal(run().desk.state, 'mirrored');
});

test('never follow a linked destination', t => {
  const { root, folder, run } = setup(t);
  symlinkSync(root, join(folder, 'outbox'), 'junction');
  assert.throws(run, /directory/);
});
