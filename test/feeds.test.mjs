import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFeeds, readSite } from '../lib/feeds.mjs';

const metadata = { site: 'test-office', spec: '0.2.3', currency: 'USD', name: 'Test Office', time_zone: 'UTC',
  level: 1, suite: null, dropbox: { backup: false, intake: false, exports: false, bridge: false } };
const person = { id: 'CUS-0020', name: 'Example Co', address: 'Test Dock', terms_days: 0, status: 'active' };
const product = { id: 'KIT', name: 'Kit', base_unit: 'ea', currency: 'USD', standard_cost: 800,
  default_vendor: null, tracking: 'quantity', status: 'active' };
const sale = { id: 'DS-2000', status: 'confirmed', kind: 'sale', order_reference: 'SO-0011', item: 'KIT',
  description: 'Build kit', qty: 6, price: 1234, customer: person.id, currency: 'USD', due_date: '2027-04-02',
  fulfilled_qty: 2, shipments: ['SH-2001'] };
const shipment = { id: 'SH-2001', status: 'shipped', kind: 'sale', customer: person.id, vendor: null,
  ship_to: 'Test Dock', shipped_date: '2027-04-02', carrier: 'Example', tracking: 'Test-15',
  lines: [{ line: 1, item: 'KIT', demand_signal: sale.id, qty: 2, stock_module: 'desk' }] };
function balance(bin, available) {
  return { id: 'KIT@A/' + bin, status: 'active', item: 'KIT', warehouse: 'A', bin, qty: 12, available };
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'sales-read-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'site.json'), JSON.stringify({ ...metadata, private: 'hide-me' }));
  return root;
}

// Simulate immutable batches. Each tuple contains a type, revision and one or more records.
function publish(root, module, batches, change = () => {}) {
  const dir = join(root, 'outbox', module);
  mkdirSync(dir, { recursive: true });
  const { spec, site } = metadata;
  const files = [], counters = {};
  const at = '2027-04-02T12:13:14.123456Z', by = 'hide-me';
  for (const [type, rev, ...records] of batches) {
    const sequence = counters[type] = (counters[type] ?? 0) + 1;
    const name = module + '.' + type + '.' + String(sequence).padStart(6, '0') + '.jsonl';
    const body = records.map(r => JSON.stringify({ spec, site, module, type, rev, at, by, id: r.id,
      record: { ...r, updated_at: at, updated_by: by, private: 'hide-me' } }) + '\n').join('');
    writeFileSync(join(dir, name), body);
    files.push({ name, bytes: Buffer.byteLength(body), records: records.length, sha256: hash('sha256', body) });
  }
  const manifest = { spec, site, module, files: files.reverse() };
  change(manifest);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

test('unconfigured and missing are distinct, bad roots fail without exposing paths', t => {
  const root = fixture(t);
  assert.equal(readFeeds().feeds.ledger.state, 'unconfigured');
  assert.equal(readFeeds(root).feeds.ledger.state, 'missing');
  assert.deepEqual(readdirSync(root), ['site.json']);
  assert.throws(() => readSite('relative'));
  const synced = join(root, 'OneDrive - Test');
  mkdirSync(synced);
  writeFileSync(join(synced, 'site.json'), JSON.stringify(metadata));
  assert.throws(() => readSite(synced), /synced/);
  for (const change of [{ currency: 'EUR' }, { spec: '1.0.0' }, { time_zone: 'Not/AZone' },
    { site: 'bad--site' }, { level: 3 }, { dropbox: {} }]) {
    writeFileSync(join(root, 'site.json'), JSON.stringify({ ...metadata, ...change }));
    assert.throws(() => readFeeds(root), error => !error.message.includes(root));
  }
});

test('select latest revisions, active customers, exact IDs and available stock with distinct zero and unknown', t => {
  const root = fixture(t);
  publish(root, 'ledger', [['customer', 1, person, { ...person, id: 'CUS-0021' }],
    ['customer', 2, { ...person, id: 'CUS-0021', status: 'inactive' }]]);
  publish(root, 'purchasing', [['item', 1, product, { ...product, id: 'OTHER' }],
    ['stock_balance', 1, balance('X', 12), balance('Y', 0)], ['stock_balance', 2, balance('X', 0)]]);
  const dir = publish(root, 'desk', [['demand_signal', 1, sale, { ...sale, id: 'DS-2001', kind: 'forecast' }],
    ['demand_signal', 2, { ...sale, qty: 7 }]]);
  writeFileSync(join(dir, 'desk.demand_signal.000003.jsonl.partial'), 'unfinished');
  publish(root, 'shipping', [['shipment', 1, shipment, { ...shipment, id: 'SH-2002' }],
    ['shipment', 2, { ...shipment, id: 'SH-2002', status: 'cancelled' }]]);
  const result = readFeeds(root);
  for (const module of ['purchasing','desk','ledger','shipping']) assert.equal(result.feeds[module].state, 'verified');
  assert.deepEqual(result.customers, [{ id: person.id, name: person.name, address: person.address, termsDays: 0 }]);
  assert.deepEqual(result.items.map(x => x.available), [0, null]);
  assert.deepEqual(result.sales, [{ id: sale.id, status: sale.status, item: 'KIT', qty: 7, customer: person.id,
    price: 1234, currency: 'USD', description: 'Build kit', orderReference: 'SO-0011', dueDate: sale.due_date,
    fulfilledQty: 2, shipments: [shipment.id], shipmentsKnown: true, returns: null }]);
  assert.deepEqual(result.shipments.map(s => s.status), ['shipped', 'cancelled']);
  assert.equal(result.shipments[0].lines[0].demandSignal, sale.id);
  assert.equal(result.shipments[0].lines[0].stockModule, 'desk');
  assert.doesNotMatch(JSON.stringify(result), /hide-me|standard_cost|updated_by/);
});

test('active bins add availability only and Desk can publish counted customer returns', t => {
  const root = fixture(t);
  publish(root, 'purchasing', [['item', 1, product],
    ['stock_balance', 1, balance('A', 2), balance('B', 3), balance('C', 5)],
    ['stock_balance', 2, { ...balance('C', 0), status: 'inactive' }]]);
  publish(root, 'desk', [['demand_signal', 1, { ...sale, returns: ['AV-0012'], fulfilled_qty: 1 }]]);
  const result = readFeeds(root);
  assert.equal(result.items[0].available, 5);
  assert.deepEqual(result.sales[0].returns, ['AV-0012']);
  assert.equal(result.sales[0].fulfilledQty, 1);
});

test('reject the entire affected source on invalid metadata, sequence, checksum, schema or revision', t => {
  const root = fixture(t);
  publish(root, 'ledger', [['customer', 1, person]]);
  const batches = [['demand_signal', 1, sale], ['demand_signal', 2, sale]];
  const rejected = () => {
    const result = readFeeds(root);
    assert.equal(result.feeds.desk.state, 'invalid');
    assert.deepEqual(result.sales, []);
    assert.equal(result.customers.length, 1);
    assert.doesNotMatch(result.feeds.desk.issue, /hide-me/);
  };
  for (const mutate of [
    m => m.site = 'other-site', m => m.files[0].sha256 = '0'.repeat(64), m => m.files.pop(),
    m => m.files[0].bytes++, m => m.files[0].records++, m => m.files[0].name = '../site.json'
  ]) {
    publish(root, 'desk', batches, mutate);
    rejected();
  }
  for (const [revision, fields] of [[1, {}], [3, {}], [2, { qty: -1 }], [2, { currency: 'EUR' }],
    [2, { customer: 'not-an-id' }], [2, { shipments: ['SH-0001', 'SH-0001'] }]]) {
    publish(root, 'desk', [batches[0], ['demand_signal', revision, { ...sale, ...fields }]]);
    rejected();
  }
  const dir = publish(root, 'desk', batches);
  writeFileSync(join(dir, 'desk.demand_signal.000003.jsonl'), 'hide-me');
  rejected();
  rmSync(join(dir, 'desk.demand_signal.000003.jsonl'));
  rmSync(join(dir, 'desk.demand_signal.000001.jsonl'));
  rejected();
});

test('links cannot substitute for the expected outbox directory', t => {
  const root = fixture(t);
  const original = fixture(t);
  publish(original, 'ledger', [['customer', 1, person]]);
  symlinkSync(join(original, 'outbox'), join(root, 'outbox'), 'junction');
  const result = readFeeds(root);
  assert.equal(result.feeds.ledger.state, 'invalid');
  assert.deepEqual(result.customers, []);
});

test('Operations selects the latest dated local report, disallows demo or foreign reports, exposes counts only', t => {
  const root = fixture(t);
  const dir = join(root, 'reconcile');
  mkdirSync(dir);
  const digest = 'a'.repeat(64);
  function save(today, fields = {}) {
    const data = { schema: 'operations.report/1', demo: false, site: metadata, digest, today,
      findings: [{ severity: 'high', detail: 'hide-me' }, { severity: 'medium' }], ...fields };
    writeFileSync(join(dir, 'operations-' + today + '-' + digest + '.json'), JSON.stringify(data));
  }
  save('2027-01-02');
  save('2027-01-01', { findings: [] });
  assert.deepEqual(readFeeds(root).operations, { today: '2027-01-02', findings: 2, high: 1 });
  for (const change of [{ demo: true }, { site: { ...metadata, site: 'foreign' } }, { digest: 'b'.repeat(64) }]) {
    save('2027-01-03', change);
    assert.equal(readFeeds(root).operations, null);
    assert.equal(readFeeds(root).feeds.operations.state, 'invalid');
  }
});
