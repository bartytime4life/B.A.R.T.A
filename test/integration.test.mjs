import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeReplay } from '../scripts/replay.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

function replay(t, scenario) {
  const root = mkdtempSync(join(tmpdir(), 'operations-replay-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeReplay(root, scenario);
  return { root, snapshot: readSnapshot(root) };
}

const review = snapshot => buildReport(snapshot, { now: new Date('2026-12-23T01:21:00Z') });

// Cut the verified capture at an actual producer revision. Rebuild feed
// coverage too, so the report cannot observe later batches or record types.
function through(snapshot, id, rev) {
  const marker = snapshot.events.find(e => e.id === id && e.rev === rev);
  assert.ok(marker, id + ' revision ' + rev);
  const events = snapshot.events.filter(e => Date.parse(e.at) <= Date.parse(marker.at));
  const feeds = structuredClone(snapshot.feeds);
  for (const [module, feed] of Object.entries(feeds)) {
    const rows = events.filter(e => e.module === module);
    feed.types = [...new Set(rows.map(e => e.type))].sort();
    feed.batches = new Set(rows.map(e => e.batch)).size;
    feed.records = new Set(rows.map(e => e.type + ':' + e.id)).size;
    feed.latestAt = rows.map(e => e.at).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
    if (!rows.length) feed.state = 'missing';
  }
  return review({ ...snapshot, events, feeds });
}

test('four synthetic outboxes reproduce all 26 source batches and 27 revisions', t => {
  const { root, snapshot } = replay(t);
  assert.deepEqual(readdirSync(root).sort(), ['outbox', 'site.json']);
  assert.throws(() => writeReplay(root), /empty temporary directory/);
  assert.equal(snapshot.site.site, 'prairie-test');
  assert.deepEqual(Object.fromEntries(Object.entries(snapshot.feeds)
    .map(([name, f]) => [name, [f.state, f.batches, f.records]])), {
    desk: ['verified', 6, 3], purchasing: ['verified', 13, 6],
    shipping: ['verified', 4, 3], ledger: ['verified', 3, 2],
  });
  assert.equal(snapshot.events.length, 27);
  assert.ok(snapshot.events.every(e => e.spec === '0.2.2'));
  assert.doesNotMatch(JSON.stringify(snapshot), /"(password|secret|token|login|email|session)":/i);
  const report = review(snapshot);
  assert.equal(report.today, '2026-12-22');
  assert.equal(report.records.length, 14);
  assert.deepEqual(review(readSnapshot(root)), report);
});

test('the wheel requirement traces to one order, one posted delivery and one paid bill', t => {
  const { snapshot } = replay(t);
  const atDock = through(snapshot, 'AV-0001', 1);
  assert.deepEqual(atDock.metrics.orders, ['PO-1002']);
  assert.equal(atDock.orders[0].dock, 40);
  assert.equal(atDock.orders[0].received, 0);
  assert.equal(atDock.orders[0].receipts, null);
  assert.equal(atDock.metrics.balance, null);
  const billed = through(snapshot, 'VI-0001', 1);
  assert.equal(billed.metrics.balance, 100000);
  assert.deepEqual(billed.metrics.dock, []);
  const report = review(snapshot);
  assert.equal(report.orders.length, 1);
  const [line] = report.orders;
  assert.deepEqual([line.po, line.line, line.item, line.price], ['PO-1002', 1, 'WHEEL-29', 2500]);
  assert.deepEqual([line.qty, line.dock, line.receipts, line.received, line.billed], [40, 40, 40, 40, 40]);
  for (const id of ['DS-0002', 'MR-0001', 'PR-1001', 'PO-1002', 'AV-0001', 'GR-1003', 'VI-0001']) {
    assert.ok(line.refs.includes(id), id);
  }
  const history = id => report.records.find(r => r.id === id).versions.map(v => v.values);
  assert.deepEqual(history('WHEEL-29@MAIN/GENERAL').map(v => v.available), [40, 0]);
  assert.deepEqual(history('VI-0001').map(v => [v.status, v.paid]), [['paid', 100000], ['approved', 0]]);
  assert.deepEqual(line.ledgerRefs, ['VI-0001']);
  assert.equal(report.checks.find(c => c.code === 'R08').state, 'unavailable');
  assert.deepEqual(report.metrics, { needs: [], orders: [], dock: [], balance: 0 });
});

test('producer replay keeps payment and bill reversals traceable through replacement and partial payments', t => {
  const { snapshot } = replay(t, 'payments');
  assert.ok(Object.values(snapshot.feeds).every(f => f.state === 'verified'));
  assert.equal(snapshot.events.length, 37);
  for (const payment of snapshot.events.filter(e => e.type === 'payment')) {
    assert.ok(snapshot.events.some(b => b.id === payment.record.vendor_invoice && b.at === payment.at));
  }
  const stage = (id, rev) => through(snapshot, id, rev);
  for (const [id, rev, balance, billed] of [
    ['VI-0001',1,100000,40], ['PAY-0001',1,0,40], ['PAY-0001',2,100000,40],
    ['VI-0001',4,0,0], ['VI-0002',1,100000,40], ['VI-0002',2,87500,40],
    ['PAY-0002',1,27500,40], ['PAY-0003',1,0,40]
  ]) {
    const r = stage(id,rev);
    assert.deepEqual([r.metrics.balance, r.orders[0].billed], [balance,billed], id + ' rev ' + rev);
    assert.ok(!r.findings.some(f => f.code === 'R08'));
  }
  const report = review(snapshot);
  assert.deepEqual(report.orders[0].ledgerRefs, ['VI-0002','PAY-0002','PAY-0003']);
  assert.deepEqual(report.orders[0].ledgerHistory, ['VI-0001','PAY-0001']);
  assert.deepEqual(report.records.find(r => r.id === 'PAY-0001').versions.map(v => v.values.status), ['void','recorded']);
  assert.equal(report.checks.find(c => c.code === 'R14').state, 'unavailable');
  assert.doesNotMatch(JSON.stringify(report), /"account"|"approved_by"|"proposed_by"|"vendor_number"|Synthetic Test Dock/);
  for (const { record } of snapshot.events.filter(e => e.type === 'payment')) {
    assert.ok(!JSON.stringify(report).includes(record.key));
  }
});

test('legacy separate publications can leave payment history behind in either direction', t => {
  const { snapshot } = replay(t, 'payments');
  // Model pre-#50 updates using the bill revision without its simultaneous payment change.
  const notice = (id, rev, lag = false) => {
    const at = snapshot.events.find(e => e.id === id && e.rev === rev).at;
    const events = snapshot.events.filter(e => !lag || e.type !== 'payment' || e.at !== at);
    return through({ ...snapshot, events }, id, rev).findings.find(f => f.code === 'R08');
  };
  const reversing = notice('VI-0001',3,true), settling = notice('VI-0002',4,true);
  assert.equal(reversing.severity,'medium');
  assert.match(reversing.detail,/\$1,000\.00.*\$0\.00 paid/);
  assert.match(settling.detail,/\$600\.00.*\$875\.00 paid/);
  assert.equal(notice('PAY-0001',2),undefined);
  assert.equal(notice('PAY-0003',1),undefined);
});

test('pending, acknowledged and cancelled dispatches account for the same units exactly once', t => {
  const { snapshot } = replay(t);
  // The two apps publish independently, including a window after cancellation
  // when Desk still records the second shipment as fulfilled.
  for (const [id, rev, shipped, fulfilled, remaining, cancelled] of [
    ['SH-0001', 1, 4, 0, 6, false],
    ['DS-0001', 2, 4, 4, 6, false],
    ['SH-0002', 1, 10, 4, 0, false],
    ['DS-0001', 3, 10, 10, 0, false],
    ['SH-0002', 2, 4, 10, null, true],
    ['DS-0001', 4, 4, 4, 6, true],
  ]) {
    const stage = through(snapshot, id, rev);
    const sale = stage.dispatch.find(s => s.id === 'DS-0001');
    assert.deepEqual([sale.shipped, sale.fulfilled, sale.remaining], [shipped, fulfilled, remaining], id + '/' + rev);
    assert.equal(stage.findings.some(f => f.code === 'OPS01'), cancelled);
  }
  const report = review(snapshot);
  assert.equal(report.checks.find(c => c.code === 'R17').state, 'unavailable');
  assert.deepEqual(report.findings.map(f => [f.code, f.severity, f.refs]),
    [['OPS01', 'high', ['SH-0002', 'DS-0001']]]);
  assert.ok(report.dispatch.find(s => s.id === 'DS-0001').refs.includes('SH-0002'));
  assert.equal(report.dispatch.find(s => s.id === 'DS-0002').remaining, 20);
});

test('reports omit contact details, addresses, carrier tracking and internal keys', t => {
  const { snapshot } = replay(t);
  const report = JSON.stringify(review(snapshot));
  const key = snapshot.events.find(e => e.id === 'VI-0001').record.key;
  for (const marker of ['Prairie Bench', 'Synthetic Test Dock', '1 Test Lane', 'Synthetic buyer',
    'QA Freight', 'QA4', 'QA6', 'WEB-7', 'WEB-8', key]) {
    assert.ok(JSON.stringify(snapshot).includes(marker), 'missing synthetic marker');
    assert.ok(!report.includes(marker), 'private marker appeared in report');
  }
});
