import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFeeds, readSite } from '../lib/feeds.mjs';
import { tracked } from '../lib/orders.mjs';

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

const shippedSale = { ...sale, ship_to: person.address, qty: 2, status: 'fulfilled', returns: [] };
const sentOrder = { stage: 'sent', reference: sale.order_reference, customerId: person.id,
  dueDate: sale.due_date, shipTo: person.address, lines: [{ item: sale.description, price: sale.price, qty: 2 }] };
const returnLine = { line: 1, po_line: 1, demand_signal: sale.id, item: sale.item, qty: 1, damaged_qty: 1 };
const arrival = { id: 'AV-0012', kind: 'customer_return', status: 'recorded', shipment: shipment.id,
  arrived_date: '2027-04-03', lines: [returnLine] };
const reopened = { ...shippedSale, status: 'confirmed', fulfilled_qty: 1, returns: [arrival.id] };

function tracking(root) {
  const feed = readFeeds(root);
  assert.equal(feed.feeds.desk.state, 'verified');
  assert.equal(feed.feeds.shipping.state, 'verified');
  return tracked(sentOrder, feed);
}

test('only Desk acknowledgement reopens demand, and a replacement counts once through packing and dispatch', t => {
  const root = fixture(t);
  const desk = [['demand_signal', 1, shippedSale]];
  const dock = [['shipment', 1, shipment], ['arrival', 1, arrival]];
  publish(root, 'desk', desk);
  publish(root, 'shipping', dock);
  const pending = tracking(root);
  assert.deepEqual(pending.returns.map(r => [r.id, r.state, r.qty, r.damaged]), [[arrival.id, 'pending', 1, 1]]);
  assert.doesNotMatch(JSON.stringify(pending), /hide-me/);
  assert.equal(pending.review, true);
  assert.equal(pending.filled, false);
  assert.equal(pending.signals[0].balance, null);
  assert.equal(pending.signals[0].fulfilledQty, 2);

  desk.push(['demand_signal', 2, reopened]);
  publish(root, 'desk', desk);
  const applied = tracking(root);
  assert.equal(applied.returns[0].state, 'applied');
  assert.equal(applied.review, false);
  assert.equal(applied.filled, false);
  const net = { dispatched: 2, counted: 2, packed: 0, applied: 1, unconfirmed: 0, remaining: 1 };
  assert.deepEqual(applied.signals[0].balance, net);

  const replacement = { ...shipment, id: 'SH-2002', status: 'packed', shipped_date: null,
    lines: [{ ...shipment.lines[0], qty: 1 }] };
  dock.push(['shipment', 1, replacement]);
  publish(root, 'shipping', dock);
  assert.deepEqual(tracking(root).signals[0].balance, { ...net, packed: 1, remaining: 0 });
  dock.push(['shipment', 2, { ...replacement, status: 'shipped', shipped_date: '2027-04-04' }]);
  publish(root, 'shipping', dock);
  assert.deepEqual(tracking(root).signals[0].balance, { ...net, dispatched: 3, unconfirmed: 1, remaining: 0 });

  desk.push(['demand_signal', 3, { ...shippedSale, returns: [arrival.id], shipments: [shipment.id, replacement.id] }]);
  publish(root, 'desk', desk);
  const done = tracking(root);
  assert.deepEqual(done.signals[0].balance, { ...net, dispatched: 3, counted: 3, remaining: 0 });
  assert.equal(done.filled, true);
  assert.equal(done.review, false);
});

test('a cancelled arrival disappears, but a stale acknowledgement blocks the balance', t => {
  const root = fixture(t);
  publish(root, 'shipping', [['shipment', 1, shipment], ['arrival', 1, arrival],
    ['arrival', 2, { ...arrival, status: 'cancelled' }]]);
  publish(root, 'desk', [['demand_signal', 1, shippedSale]]);
  const cancelled = tracking(root);
  assert.deepEqual(cancelled.returns, []);
  assert.equal(cancelled.filled, true);
  publish(root, 'desk', [['demand_signal', 1, shippedSale], ['demand_signal', 2, reopened]]);
  const stale = tracking(root);
  assert.equal(stale.review, true);
  assert.equal(stale.signals[0].balance, null);
});

test('returns require a dispatched source, a matching signal and line, and sufficient units across arrivals', t => {
  const root = fixture(t);
  const packed = { ...shipment, status: 'packed', shipped_date: null };
  const open = { ...shippedSale, status: 'confirmed', shipments: [], fulfilled_qty: 0 };
  for (const [name, signal, source, ...records] of [
    ['packed', open, packed, arrival],
    ['early', shippedSale, shipment, { ...arrival, arrived_date: '2027-04-01' }],
    ['signal', shippedSale, shipment, { ...arrival, lines: [{ ...returnLine, demand_signal: 'DS-9999' }] }],
    ['no explicit signal', reopened, shipment, { ...arrival, lines: [{ ...returnLine, demand_signal: null }] }],
    ['uncounted shipment', { ...reopened, shipments: [] }, shipment, arrival],
    ['line', shippedSale, shipment, { ...arrival, lines: [{ ...returnLine, po_line: 2 }] }],
    ['item', shippedSale, shipment, { ...arrival, lines: [{ ...returnLine, item: 'OTHER' }] }],
    ['excess', reopened, shipment, arrival, { ...arrival, id: 'AV-0013', lines: [{ ...returnLine, qty: 2 }] }]
  ]) {
    publish(root, 'desk', [['demand_signal', 1, signal]]);
    publish(root, 'shipping', [['shipment', 1, source], ['arrival', 1, ...records]]);
    const view = tracking(root);
    assert.equal(view.review, true, name);
    assert.equal(view.filled, false, name);
    assert.equal(view.signals[0].balance, null, name);
    assert.deepEqual(view.returns.map(r => r.state), records.map(() => 'review'), name);
  }
});

test('a shared shipment and SKU do not expose another order’s return', t => {
  const root = fixture(t);
  const other = { ...shippedSale, id: 'DS-2005', order_reference: 'SO-0099' };
  publish(root, 'desk', [['demand_signal', 1, shippedSale, other]]);
  publish(root, 'shipping', [['shipment', 1, { ...shipment, lines: [
    shipment.lines[0], { ...shipment.lines[0], line: 2, demand_signal: other.id }
  ] }], ['arrival', 1, { ...arrival, lines: [{ ...returnLine, po_line: 2, demand_signal: other.id }] }]]);
  const view = tracking(root);
  assert.deepEqual(view.returns, []);
  assert.doesNotMatch(JSON.stringify(view), /DS-2005|AV-0012|SO-0099/);
  assert.equal(view.filled, true);
  assert.equal(view.review, false);
});

test('invalid damaged quantities discard Shipping without suppressing Desk', t => {
  const root = fixture(t);
  publish(root, 'desk', [['demand_signal', 1, shippedSale]]);
  for (const damaged_qty of [-1, 2, 0.5, '1', null]) {
    publish(root, 'shipping', [['shipment', 1, shipment],
      ['arrival', 1, { ...arrival, lines: [{ ...returnLine, damaged_qty }] }]]);
    const feed = readFeeds(root);
    assert.equal(feed.feeds.shipping.state, 'invalid');
    assert.deepEqual(feed.shipments, []);
    assert.deepEqual(feed.customerReturns, []);
    assert.equal(feed.sales[0].id, sale.id);
  }
});

test('a different delivery address on an otherwise fulfilled signal requires review', t => {
  const root = fixture(t);
  publish(root, 'desk', [['demand_signal', 1, { ...shippedSale, ship_to: 'Other Dock' }]]);
  publish(root, 'shipping', [['shipment', 1, shipment]]);
  const view = tracking(root);
  assert.equal(view.review, true);
  assert.equal(view.filled, false);
  assert.equal(view.signals[0].balance, null);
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

test('material trace links an order only by signal, requirement and SKU, without sharing costs', t => {
  const root=fixture(t);
  const need={id:'MR-0001',item:'TUBE',qty:5,status:'open',sources:[sale.id,'DS-2005'],need_date:'2027-03-29'};
  const line={item:need.item,mr:need.id,price:8900,qty:5,currency:'USD',line:1};
  const request={id:'PR-1001',status:'requested',requester:'hide-me',lines:[line]};
  const po={id:'PO-1002',status:'issued',lines:[line,{ ...line, line:2 }]};
  publish(root,'desk',[['demand_signal',1,sale],['material_requirement',1,need,{...need,id:'MR-0002',sources:['DS-2005']}]]);
  publish(root,'purchasing',[['requisition',1,request],['requisition',2,{...request,status:'converted'}],
    ['purchase_order',1,po,{...po,id:'PO-1003',lines:[{...line,item:'OTHER'}]}]]);
  const feed=readFeeds(root);
  const order={stage:'sent',reference:sale.order_reference,customerId:sale.customer,dueDate:sale.due_date,
    lines:[{item:sale.description,price:sale.price,qty:sale.qty}]};
  const { materials }=tracked(order,feed);
  assert.deepEqual(materials,[{id:'MR-0001',item:'TUBE',status:'open',qty:5,needDate:need.need_date,shared:true,
    documents:[{id:'PR-1001',status:'converted'},{id:'PO-1002',status:'issued'}]}]);
  assert.doesNotMatch(JSON.stringify(feed),/8900|hide-me|requester/);
  assert.deepEqual(tracked({...order,reference:'unrelated'},feed).materials,[]);
});
