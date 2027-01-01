import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import {
  mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSnapshot, readSite } from '../src/reader.mjs';
import cases from '../docs/alignment/data-root.cases.json' with { type: 'json' };
import site from '../docs/alignment/site.example.json' with { type: 'json' };

const json = (path, data) => writeFileSync(path, JSON.stringify(data));
function folder(t) {
  const root = mkdtempSync(join(tmpdir(), 'operations-reader-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  json(join(root, 'site.json'), site);
  return root;
}

function event(module, type, id, data, rev = 1) {
  const at = '2026-12-21T12:34:56.123456Z';
  const by = 'u-1';
  return { module, type, id, site: site.site, spec: '0.2.0', at, by, rev,
    record: { id, updated_at: at, updated_by: by, ...data } };
}
const need = () => event('desk', 'material_requirement', 'MR-0001', {
  status: 'open', item: 'WHEEL-26', qty: 42, sources: ['DS-1001'],
  need_date: '2027-01-22', release_date: '2027-01-08', stock_from: 'purchasing',
});
const vendor = () => event('purchasing', 'vendor', 'VEN-0100',
  { status: 'active', name: 'Vélo', terms_days: null });

function publish(root, module, groups) {
  const dir = join(root, 'outbox', module);
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  const seq = {};
  const files = groups.map(group => {
    const type = group[0].type;
    seq[type] = (seq[type] || 0) + 1;
    const name = module + '.' + type + '.' + String(seq[type]).padStart(6, '0') + '.jsonl';
    const body = Buffer.from(group.map(row => JSON.stringify(row)).join('\n') + '\n');
    writeFileSync(join(dir, name), body);
    return { name, bytes: body.length, sha256: hash('sha256', body), records: group.length };
  });
  const manifest = { module, spec: site.spec, site: site.site, files };
  const save = () => json(manifestPath, manifest);
  save();
  return { dir, manifest, manifestPath, save };
}

test('all shared site and path cases and a local site are enforced', t => {
  const root = folder(t);
  for (const { site: candidate, valid, why } of cases.sites) {
    json(join(root, 'site.json'), candidate);
    if (valid) assert.deepEqual(readSite(root), candidate, why);
    else assert.throws(() => readSite(root), /site.json/, why);
  }
  for (const candidate of [...cases.not_an_object, { ...site, time_zone: 'America/Imaginary' }]) {
    json(join(root, 'site.json'), candidate);
    assert.throws(() => readSite(root), /site.json/);
  }
  for (const { path, synced } of cases.paths) {
    const dir = join(root, ...path.replace(/^[A-Z]:/, '').split(/[\\/]+/));
    mkdirSync(dir, { recursive: true });
    json(join(dir, 'site.json'), site);
    if (synced) assert.throws(() => readSite(dir), /synced/);
    else assert.deepEqual(readSite(dir), site);
  }
  assert.throws(() => readSite('relative'), /absolute/);
  rmSync(join(root, 'site.json'));
  assert.throws(() => readSnapshot(root), /site.json/);
});

test('distinguish unavailable outboxes from empty manifests without creating anything', t => {
  const root = folder(t);
  assert.deepEqual(Object.values(readSnapshot(root).feeds).map(f => f.state), Array(4).fill('missing'));
  assert.deepEqual(readdirSync(root), ['site.json']);
  const { dir } = publish(root, 'ledger', []);
  writeFileSync(join(dir, 'ledger.vendor_invoice.000001.jsonl.partial'), 'still writing');
  const { feeds, events } = readSnapshot(root);
  assert.equal(feeds.ledger.state, 'verified');
  assert.equal(feeds.ledger.records, 0);
  assert.deepEqual(events, []);
});

test('replay every revision in per-type sequence and verify bytes without modifying the site', t => {
  const root = folder(t);
  const change = { ...need(), rev: 2 };
  change.record.qty = 0;
  change.record.status = 'covered';
  const final = { ...change, rev: 3, record: { ...change.record, status: 'cancelled' } };
  const batch = publish(root, 'desk', [[need()], [change, final]]);
  batch.manifest.files.reverse();
  batch.save();
  publish(root, 'purchasing', [[vendor()]]);
  const before = () => readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => hash('sha256', readFileSync(join(entry.parentPath, entry.name))));
  const files = before();
  const { feeds, events } = readSnapshot(root);
  assert.deepEqual(before(), files);
  assert.equal(feeds.purchasing.state, 'verified');
  assert.deepEqual(feeds.desk, { state: 'verified', records: 1, latestAt: need().at,
    batches: 2, types: ['material_requirement'], issues: [] });
  assert.deepEqual(events.filter(e => e.module === 'desk').map(e => e.rev), [1, 2, 3]);
  assert.equal(events[0].batch, 'desk.material_requirement.000001.jsonl');
});

test('reject the entire faulty feed and keep independent feeds', t => {
  const root = folder(t);
  publish(root, 'purchasing', [[vendor()]]);
  const { dir, manifest } = publish(root, 'desk', [[need()], [{ ...need(), rev: 2 }]]);
  const path = join(dir, manifest.files[1].name);
  writeFileSync(path, readFileSync(path, 'utf8').replace('42', '41'));
  const { feeds, events } = readSnapshot(root);
  assert.equal(feeds.desk.state, 'invalid');
  assert.match(feeds.desk.issues[0], /000002.*SHA-256/);
  assert.deepEqual(events.map(e => e.id), ['VEN-0100']);
});

test('missing, extra, duplicated, misassigned or malformed batches are refused', t => {
  const root = folder(t);
  for (const mutate of [
    (m, f) => { f.name = '../' + f.name; },
    (m, f) => { f.name = 'desk.vendor.000001.jsonl'; },
    (m, f) => { f.name = 'desk.material_requirement.000002.jsonl'; },
    (m, f) => { f.bytes++; },
    (m, f) => { f.records++; },
    (m, f) => { m.files.push(f); },
    m => { m.spec = '0.3.0'; },
    m => { m.site = 'another-site'; },
    m => { m.module = 'shipping'; },
    m => { m.files = []; },
  ]) {
    const { manifest, save } = publish(root, 'desk', [[need()]]);
    mutate(manifest, manifest.files[0]);
    save();
    assert.equal(readSnapshot(root).feeds.desk.state, 'invalid');
  }
  const { manifestPath, dir, manifest } = publish(root, 'desk', [[need()]]);
  const batchPath = join(dir, manifest.files[0].name);
  rmSync(batchPath);
  assert.equal(readSnapshot(root).feeds.desk.state, 'invalid');
  writeFileSync(batchPath, 'still here');
  rmSync(manifestPath);
  assert.equal(readSnapshot(root).feeds.desk.state, 'invalid');
});

test('even checksum-valid batches must meet record, envelope and revision rules', t => {
  const root = folder(t);
  for (const mutate of [
    e => { e.site = 'another-site'; },
    e => { e.spec = '0.3.0'; },
    e => { e.module = 'purchasing'; },
    e => { e.id = 'MR-0009'; },
    e => { e.rev = 2; },
    e => { e.by = 'another-actor'; },
    e => { e.at = e.record.updated_at = '2027-02-30T12:00:00Z'; },
    e => { e.record.status = 'invented'; },
    e => { e.record.qty = 0.75; },
    e => { e.record.qty = -1; },
    e => { e.record.need_date = '2027-02-29'; },
    e => { e.record.sources = ['PO-1001']; },
    e => { delete e.record.sources; },
  ]) {
    const e = need();
    mutate(e);
    publish(root, 'desk', [[e]]);
    assert.equal(readSnapshot(root).feeds.desk.state, 'invalid', String(mutate));
  }
  publish(root, 'desk', [[need(), need()]]);
  assert.match(readSnapshot(root).feeds.desk.issues[0], /revision/);
});

test('the parts of a build and their issue from stock are read', t => {
  const root = folder(t);
  const lines = [{ item: 'WHEEL-26', qty: 2 }];
  publish(root, 'desk', [[event('desk', 'stock_use', 'SU-0001',
    { status: 'posted', reason: 'Built 1 Bike', used_date: '2027-01-04', lines })]]);
  publish(root, 'purchasing', [[event('purchasing', 'stock_movement', 'SU-0001',
    { status: 'posted', kind: 'issue', reference: 'SU-0001', moved_date: '2027-01-05', lines })]]);
  const { feeds } = readSnapshot(root);
  assert.deepEqual([feeds.desk.state, feeds.desk.types], ['verified', ['stock_use']]);
  assert.deepEqual([feeds.purchasing.state, feeds.purchasing.types], ['verified', ['stock_movement']]);
});

test('honor null non-stock lines and validate money, currency, receipt and damage fields', t => {
  const root = folder(t);
  const po = event('purchasing', 'purchase_order', 'PO-0012', {
    vendor: 'VEN-0001', requisition: null, author: 'u-1', approvers: [], status: 'issued',
    due_date: '2027-01-01', lines: [{ line: 1, item: null, mr: null, qty: 4, price: 125, currency: 'USD', received_qty: 1 }],
  });
  const receipt = event('purchasing', 'receipt', 'GR-0001', {
    status: 'posted', purchase_order: po.id, received_date: '2026-12-20', received_by: 'u-1', arrival: 'AV-0001',
    lines: [{ po_line: 1, item: null, qty: 1, bin: null }],
  });
  const arrival = event('shipping', 'arrival', 'AV-0001', {
    kind: 'purchase', status: 'recorded', purchase_order: po.id, shipment: null,
    arrived_date: '2026-12-20', carrier: null, tracking: null,
    lines: [{ line: 1, po_line: 1, item: null, qty: 1, damaged_qty: 0, lot: null, serials: [] }],
  });
  publish(root, 'purchasing', [[po], [receipt]]);
  publish(root, 'shipping', [[arrival]]);
  assert.equal(readSnapshot(root).events.length, 3);
  for (const change of [{ price: 1.5 }, { currency: 'EUR' }, { received_qty: '1' }, { line: 0 }]) {
    const bad = structuredClone(po);
    Object.assign(bad.record.lines[0], change);
    publish(root, 'purchasing', [[bad], [receipt]]);
    assert.equal(readSnapshot(root).feeds.purchasing.state, 'invalid');
  }
  arrival.record.lines[0].damaged_qty = 2;
  publish(root, 'shipping', [[arrival]]);
  assert.equal(readSnapshot(root).feeds.shipping.state, 'invalid');
});

test('refuse links at file and directory boundaries', { skip: process.platform === 'win32' }, t => {
  const root = folder(t);
  const { manifest, dir } = publish(root, 'desk', [[need()]]);
  const batch = join(dir, manifest.files[0].name);
  for (const path of [batch, dir, join(root, 'outbox'), join(root, 'site.json')]) {
    const target = path + '.saved';
    renameSync(path, target);
    symlinkSync(target, path);
    if (path.endsWith('site.json')) assert.throws(() => readSnapshot(root), /site.json/);
    else assert.equal(readSnapshot(root).feeds.desk.state, 'invalid');
    rmSync(path);
    renameSync(target, path);
  }
});

test('refuse invalid bytes and broken JSON without returning source data in issues', t => {
  const root = folder(t);
  const batch = publish(root, 'purchasing', [[vendor()]]);
  const file = batch.manifest.files[0];
  for (const bytes of [
    Buffer.from('{"private-customer-name":BAD}'),
    Buffer.from([123, 34, 0xff, 34, 58, 48, 125]),
    Buffer.from(JSON.stringify(vendor()) + '\r\n'),
  ]) {
    Object.assign(file, { bytes: bytes.length, sha256: hash('sha256', bytes) });
    writeFileSync(join(batch.dir, file.name), bytes);
    batch.save();
    const feed = readSnapshot(root).feeds.purchasing;
    assert.equal(feed.state, 'invalid');
    assert.equal(feed.issues[0].includes(root), false);
    assert.doesNotMatch(feed.issues[0], /private-customer-name/);
  }
});

test('accept Ledger freight without a PO and preserve microsecond timestamps', t => {
  const root = folder(t);
  const invoice = event('ledger', 'vendor_invoice', 'VI-0010', {
    status: 'partially_paid', vendor: 'VEN-0010', vendor_number: 'R-12',
    invoice_date: '2026-12-01', due_date: '2026-12-31', currency: 'USD',
    total: 1200, paid: 400, credited: 0, tax: 0, lines: [
      { line: 1, description: 'Wheel', qty: 2, price: 500, account: '5000', purchase_order: 'PO-1001', po_line: 1, mr: null },
      { line: 2, description: 'Freight', qty: 1, price: 200, account: '5000', purchase_order: null, po_line: null, mr: null },
    ],
  });
  const earlier = structuredClone(invoice);
  earlier.id = earlier.record.id = 'VI-0009';
  earlier.at = earlier.record.updated_at = '2026-12-21T12:34:56.123455Z';
  publish(root, 'ledger', [[invoice, earlier]]);
  const { feeds, events } = readSnapshot(root);
  assert.equal(feeds.ledger.latestAt, invoice.at);
  assert.equal(events.length, 2);
  invoice.record.paid = -1;
  publish(root, 'ledger', [[invoice]]);
  assert.equal(readSnapshot(root).feeds.ledger.state, 'invalid');
});

test('invalid return IDs or line references reject the source without rejecting its peers',t=>{
  for (const returns of [['AV-0001','AV-0001'],['SH-0001'],false]) {
    const root=folder(t);
    publish(root,'desk',[[event('desk','demand_signal','DS-0001',{
      status:'confirmed',kind:'sale',qty:4,item:'BIKE',due_date:'2026-12-23',returns
    })]]);
    publish(root,'purchasing',[[vendor()]]);
    const snapshot=readSnapshot(root);
    assert.equal(snapshot.feeds.desk.state,'invalid');
    assert.equal(snapshot.feeds.purchasing.state,'verified');
  }
  const root=folder(t);
  publish(root,'shipping',[[event('shipping','arrival','AV-0001',{
    status:'recorded',kind:'customer_return',shipment:null,purchase_order:null,
    arrived_date:'2026-12-22',carrier:null,tracking:null,
    lines:[{line:1,po_line:1,item:'BIKE',qty:1,damaged_qty:0,lot:null,serials:[]}]
  })]]);
  assert.equal(readSnapshot(root).feeds.shipping.state,'invalid');
});

test('sale quantities and vendor serial lists must be usable by the receiving apps',t=>{
  const ship = event('shipping','shipment','SH-0001',{
    status:'shipped',kind:'sale',customer:null,vendor:null,ship_to:'Test',
    shipped_date:'2026-12-20',carrier:null,tracking:null,
    lines:[{line:1,demand_signal:'DS-0001',item:'BIKE',qty:1,stock_module:'desk'}]
  });
  const checkLine=(base,changes,expected)=>{
    const root=folder(t), row=structuredClone(base);
    Object.assign(row.record.lines[0],changes);
    publish(root,'shipping',[[row]]);
    publish(root,'desk',[[need()]]);
    const {feeds,events}=readSnapshot(root);
    assert.equal(feeds.shipping.state,expected,JSON.stringify(changes));
    assert.equal(feeds.desk.state,'verified');
    if (expected==='invalid') assert.deepEqual(events.map(e=>e.id),['MR-0001']);
  };
  checkLine(ship,{},'verified');
  for(const change of [{qty:0},{item:null},{demand_signal:null}]) checkLine(ship,change,'invalid');
  Object.assign(ship.record,{kind:'vendor_return',arrival:'AV-0001'});
  Object.assign(ship.record.lines[0],{demand_signal:null,purchase_order:'PO-0001',po_line:1,stock_module:'purchasing'});
  for(const serials of ['ABC',[3],['A','B'],['X'.repeat(201)]]) checkLine(ship,{serials},'invalid');
  for(const serials of [undefined,[],['XYZ']]) checkLine(ship,{serials},'verified');
});
