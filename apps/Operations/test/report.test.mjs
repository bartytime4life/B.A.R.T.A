import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { demoSnapshot, writeDemo } from '../src/demo.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport, siteDate } from '../src/report.mjs';

const review = snapshot => buildReport(snapshot, { demo: true });
const wheels = report => report.orders.find(o => o.po === 'PO-4002');
const bill = snapshot => snapshot.events.find(e => e.id === 'VI-7002').record;

test('site day follows the business zone across winter and summer midnight', () => {
  const winter = new Date('2026-12-23T05:59:59Z');
  assert.equal(siteDate('UTC', winter), '2026-12-23');
  assert.equal(siteDate('America/Chicago', winter), '2026-12-22');
  assert.equal(siteDate('America/Chicago', new Date('2026-07-01T05:00:00Z')), '2026-07-01');
  const now = new Date('2026-12-23T06:00:00Z');
  assert.equal(buildReport(demoSnapshot(), { now }).today, '2026-12-23');
  assert.equal(buildReport(demoSnapshot(), { now, demo: true }).today, '2026-12-22');
});

test('the December report counts current records once and follows the wheel order across all four sources', () => {
  const report = review(demoSnapshot());
  assert.equal(report.metrics.needs.length, 5);
  assert.deepEqual(report.metrics.orders, ['PO-4002', 'PO-4003', 'PO-4008']);
  assert.deepEqual(report.metrics.dock, ['AV-5003']);
  assert.equal(report.metrics.balance, 42 * 9800 + 8 * 3900 - 15000);
  const row = wheels(report);
  assert.deepEqual([row.qty, row.dock, row.received, row.receipts, row.billed], [48, 36, 36, 36, 42]);
  assert.equal(row.vendor, 'Flint Hills Wheel Works');
  for (const id of ['DS-2002', 'MR-1002', 'PR-3002', 'AV-5002', 'GR-6002', 'VI-7002']) {
    assert.ok(row.refs.includes(id), id);
  }
  const history = report.records.find(r => r.id === 'MR-1002').versions;
  assert.deepEqual(history.map(v => [v.rev, v.values.qty]), [[2, 60], [1, 48]]);
  assert.deepEqual(report.findings.map(f => f.code).sort(), ['OPS01', 'R02', 'R03', 'R05', 'R07', 'R15']);
  assert.ok(report.findings.every(f => f.resolver && f.action && f.refs.length));
  assert.equal(new Set(report.findings.map(f => f.key)).size, report.findings.length);
});

test('the same verified batches yield the same report and digest in memory and on disk', t => {
  const root = mkdtempSync(join(tmpdir(), 'operations-report-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDemo(root);
  const actual = review(readSnapshot(root));
  assert.match(actual.digest, /^[0-9a-f]{64}$/);
  assert.deepEqual(actual, review(demoSnapshot()));
  assert.deepEqual(actual, review(readSnapshot(root)));
});

test('absent sources leave evidence unknown, while verified zero deliveries stay zero', t => {
  const root = mkdtempSync(join(tmpdir(), 'operations-partial-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDemo(root);
  const pending = review(readSnapshot(root)).orders.find(o => o.po === 'PO-4008');
  assert.deepEqual([pending.dock, pending.receipts, pending.billed], [0, 0, 0]);
  for (const module of ['shipping', 'ledger']) rmSync(join(root, 'outbox', module), { recursive: true });
  const report = review(readSnapshot(root));
  assert.equal(report.metrics.dock, null);
  assert.equal(report.metrics.balance, null);
  assert.deepEqual([wheels(report).dock, wheels(report).receipts, wheels(report).billed], [null, 36, null]);
  assert.ok(!report.findings.some(f => ['R05', 'R07', 'R15'].includes(f.code)));
  rmSync(join(root, 'outbox'), { recursive: true });
  const empty = review(readSnapshot(root));
  assert.deepEqual(empty.metrics, { needs: null, orders: null, dock: null, balance: null });
  assert.deepEqual(empty.findings, []);
});

test('unknown payments, impossible balances and unsafe sums never become dollar amounts', () => {
  for (const change of [
    { paid: null }, { credited: undefined }, { paid: 411601 }, { status: 'paid', paid: 0 },
    { total: Number.MAX_SAFE_INTEGER }, { currency: 'CAD' },
  ]) {
    const snapshot = demoSnapshot();
    Object.assign(bill(snapshot), change);
    assert.equal(review(snapshot).metrics.balance, null, JSON.stringify(change));
  }
  const snapshot = demoSnapshot();
  bill(snapshot).credited = 7800;
  assert.equal(review(snapshot).metrics.balance, 420000);
});

test('a later void removes an invoice from quantities and balances while preserving its evidence', () => {
  const snapshot = demoSnapshot();
  const before = review(snapshot);
  const correction = structuredClone(snapshot.events.find(e => e.id === 'VI-7002'));
  correction.rev++;
  correction.at = correction.record.updated_at = '2026-12-22T20:00:00Z';
  correction.batch = 'ledger.vendor_invoice.000005.jsonl';
  correction.record.status = 'void';
  snapshot.events.unshift(correction); // The highest revision wins even when enumerated first.
  const after = review(snapshot);
  assert.equal(wheels(after).billed, 0);
  assert.equal(after.metrics.balance, 16200);
  assert.ok(!after.findings.some(f => f.code === 'R07'));
  const history = after.records.find(r => r.id === 'VI-7002').versions;
  assert.deepEqual(history.map(v => v.values.status), ['void', 'awaiting_delivery']);
  assert.notEqual(after.digest, before.digest);
});

test('record history, line details and report exports omit private extensions and actor information', () => {
  const snapshot = demoSnapshot();
  const before = review(snapshot);
  const marker = 'private-example-should-not-appear';
  snapshot.site.internal = marker;
  for (const event of snapshot.events) {
    event.by = event.record.updated_by = marker;
    event.record.notes = marker;
    if (event.type === 'arrival') event.record.tracking = marker;
    if (event.type === 'requisition') event.record.requester_name = marker;
    for (const line of event.record.lines ?? []) line.internal = { notes: marker };
  }
  const report = review(snapshot);
  assert.ok(!JSON.stringify(report).includes(marker));
  assert.notEqual(report.digest, before.digest);
  assert.deepEqual(report.findings, before.findings);
});

test('alignment files and the complete set match the shared LF-normalized checksums', () => {
  const dir = new URL('../docs/alignment/', import.meta.url);
  const read = name => readFileSync(new URL(name, dir), 'utf8').replaceAll('\r\n', '\n');
  const manifest = JSON.parse(read('CHECKSUMS.json'));
  const names = readdirSync(dir).filter(name => name !== 'CHECKSUMS.json').sort();
  assert.deepEqual(names, Object.keys(manifest.files).sort());
  const set = names.map(name => {
    const digest = hash('sha256', read(name));
    assert.equal(digest, manifest.files[name], name);
    return name + ' ' + digest + '\n';
  }).join('');
  assert.equal(hash('sha256', set), manifest.set);
});

test('recorded payments follow their bill into the order and Sales trace, and void payments do not', () => {
  const snapshot = demoSnapshot();
  const refs = report => [report.orders.find(o => o.po === 'PO-4001').refs, report.sales.find(o => o.id === 'SO-1001').refs];
  for (const list of refs(review(snapshot))) assert.ok(list.includes('PAY-0001') && !list.includes('PAY-0002'));
  snapshot.events.find(e => e.id === 'PAY-0001').record.status = 'void';
  for (const list of refs(review(snapshot))) assert.ok(!list.includes('PAY-0001'));
});

test('a payment links once per line across a shared bill and never moves its balance onto a sale', () => {
  const snapshot = demoSnapshot();
  const baseline = review(snapshot);
  const invoice = snapshot.events.findLast(e => e.id === 'VI-7006').record;
  const [first] = invoice.lines;
  first.qty = 4;
  invoice.lines.push({...first,line:2,qty:2}, {...first,line:3,qty:2,purchase_order:'PO-4001',mr:'MR-1001'});
  const r = review(snapshot);
  assert.equal(r.metrics.balance, baseline.metrics.balance);
  for (const po of ['PO-4001','PO-4006']) {
    const line = r.orders.find(l => l.po===po);
    assert.equal(line.refs.filter(id => id==='PAY-0002').length, 1);
    assert.equal(line.ledgerRefs.filter(id => id==='PAY-0002').length, 1);
  }
  for (const order of r.sales.filter(o => ['SO-1001','SO-1002'].includes(o.id))) {
    assert.equal(order.refs.filter(id => id==='PAY-0002').length, 1);
    assert.equal(order.amount,undefined);
  }
  assert.ok(!r.sales.find(o=>o.id==='SO-1003').refs.includes('PAY-0002'));
});

test('an item code shaped like a payment ID never creates a vendor payment link', () => {
  const snapshot = demoSnapshot();
  snapshot.events.findLast(e => e.id==='PO-4002').record.lines[0].item='PAY-0001';
  const report = review(snapshot);
  assert.deepEqual(wheels(report).ledgerRefs,['VI-7002']);
  assert.ok(!report.sales.find(o=>o.id==='SO-1002').refs.includes('PAY-0001'));
});

test('bill review separates damage, gross price variance, credits and missing feeds',()=>{
  const s=demoSnapshot()
  const arrival=s.events.find(e=>e.id==='AV-5002').record.lines[0]
  arrival.damaged_qty=3
  bill(s).credited=5000
  const r=wheels(review(s)).review
  assert.equal(r.usable,33)
  assert.equal(r.variance,46200)
  assert.ok(r.reasons.includes('Billed above posted receipts'))
  assert.ok(r.reasons.some(x=>x.includes('credits')))
  bill(s).status='void'
  assert.equal(wheels(review(s)).review.variance,null)
  s.feeds.shipping.state='missing'
  assert.equal(wheels(review(s)).review.usable,null)
})

test('standard stock estimates reconcile and one missing cost withholds total',()=>{
  const s=demoSnapshot()
  assert.equal(review(s).stockBreakdown.total,454400)
  for(const e of s.events.filter(e=>e.type==='item' && e.id==='GEAR-8')) e.record.standard_cost=0
  const stock=review(s).stockBreakdown
  assert.equal(stock.total,null)
  assert.equal(stock.rows.find(r=>r.item==='GEAR-8').value,null)
  s.feeds.purchasing.state='missing'
  assert.equal(review(s).stockBreakdown,null)
})
