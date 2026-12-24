import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { sourceFor } from '../lib/source.mjs';
import { writeReplay } from '../scripts/replay.mjs';

const operations = join(import.meta.dirname, '..');
function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), 'workflow-replay-'));
  t.after(() => rmSync(root, { recursive:true, force:true, maxRetries:4 }));
  return root;
}

// These captures come from synthetic orders written by the four publishers.
// Keep the original manifests. No producer checkout or live site is needed.
async function replay(t, scenario) {
  const root = writeReplay(temporary(t), scenario);
  const read = await sourceFor({ root, operations });
  const data = read();
  for (const app of ['desk','purchasing','shipping','ledger']) {
    assert.equal(data.feeds[app].state, 'verified', app);
  }
  assert.deepEqual(data.orders, read().orders);
  assert.equal(data.salesCount, 0, 'private POS notes are not Sales references');
  assert.doesNotMatch(JSON.stringify(data),
    /Prairie Bench|Test Lane|Synthetic Test Dock|QA Freight|WEB-[78]|CUS-0001|Synthetic buyer|QA-B-001/);
  return { root, read, ...data };
}

test('0.2.2 replay preserves the cancelled dispatch and identifies its active sibling', async t => {
  const { site, tasks, orders } = await replay(t, 'prairie-test');
  assert.equal(site.spec, '0.2.2');
  const first = orders.find(o => o.id === 'DS-0001');
  assert.deepEqual([first.qty, first.shipped, first.remaining], [10, 4, 6]);
  assert.ok(first.refs.includes('SH-0002'));
  assert.ok(tasks.some(s => s.id.startsWith('finding:OPS01:') && s.app === 'ledger' && s.refs.includes('SH-0002')));
  assert.ok(tasks.some(s => s.id === 'billing:SH-0001'));
  assert.ok(!tasks.some(s => s.id === 'billing:SH-0002' || s.id === 'dispatch:DS-0001'));
  const second = orders.find(o => o.id === 'DS-0002');
  assert.equal(second.remaining, 20);
  for (const id of ['MR-0001', 'PR-1001', 'PO-1002', 'AV-0001', 'GR-1003', 'VI-0001']) {
    assert.ok(second.refs.includes(id), id);
  }
  assert.ok(!tasks.some(s => s.id === 'arrival:AV-0001' || s.id === 'inbound:PO-1002'));
});

test('0.2.3 replay keeps gross shipments, acknowledged customer returns and vendor returns distinct', async t => {
  const { site, tasks, orders } = await replay(t, 'returns');
  assert.equal(site.spec, '0.2.3');
  const first = orders.find(o => o.id === 'DS-0001');
  assert.deepEqual([first.qty, first.shipped, first.remaining], [8, 10, 0]);
  assert.ok(first.refs.includes('AV-0002'));
  assert.ok(!first.refs.includes('SH-0003'));
  assert.ok(!tasks.some(s => s.id === 'dispatch:DS-0001' || s.id.startsWith('finding:R18:')));
  assert.equal(tasks.find(s => s.id === 'return:AV-0002:1')?.app, 'sales');
  const vendor = tasks.find(s => s.id === 'return:SH-0003:1');
  assert.equal(vendor.app, 'purchasing');
  assert.equal(tasks.find(s => s.id === 'return-credit:SH-0003:1')?.app, 'ledger');
  assert.ok(vendor.refs.includes('AV-0001') && vendor.refs.includes('PO-1002'));
  assert.ok(!tasks.some(s => s.id === 'billing:SH-0003'));
});

test('replay refuses to overwrite a site and a changed batch invalidates only its own stream', async t => {
  const { root, read } = await replay(t, 'returns');
  assert.throws(() => writeReplay(root), /empty/);
  assert.throws(() => writeReplay(root, 'other'), /scenario/);
  appendFileSync(join(root, 'outbox/shipping/shipping.shipment.000001.jsonl'), '\n');
  const next = read();
  assert.equal(next.feeds.shipping.state, 'invalid');
  assert.equal(next.feeds.ledger.state, 'verified');
  assert.ok(next.orders.every(o => o.remaining === null && o.shipped === null));
  assert.ok(next.tasks.some(t => t.id === 'feed:shipping'));
});
