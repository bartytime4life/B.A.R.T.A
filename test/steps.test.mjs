import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { demoSnapshot } from '../lib/demo.mjs';
import { readSnapshot } from '../lib/reader.mjs';
import { readWork } from '../lib/steps.mjs';
import { writeReplay } from '../scripts/replay.mjs';

const report = JSON.parse(readFileSync(new URL('../lib/demo-report.json', import.meta.url)));
const when = { today:'2026-12-22', since:'2026-11-22' };
const read = (snapshot = demoSnapshot(), found = report, at = when) => readWork(snapshot, found, at);
const keys = work => work.steps.map(s => s.key).sort();
const find = (work, key) => work.steps.find(s => s.key === key);
// Publish one more revision of a record, as its owner would.
function revise(snapshot, id, fields) {
  const last = snapshot.events.filter(e => e.id === id).at(-1);
  snapshot.events.push({ ...last, rev:last.rev + 1, record:{ ...last.record, ...fields } });
  return snapshot;
}
function replay(t, scenario) {
  const root = mkdtempSync(join(tmpdir(), 'workflow-replay-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  return readSnapshot(writeReplay(join(root, 'site'), scenario));
}

test('the sample site gives each waiting record one step, with the right duty and date', () => {
  const work = read();
  assert.deepEqual(keys(work), ['bill:GR-6005','chase:PO-4002','credit:AV-5010','credit:AV-5011',
    'finding:OPS01:DS-2003,SH-8004','finding:R03:MR-1002,PO-4002','finding:R07:PO-4002,VI-7002',
    'invoice:SH-8001','invoice:SH-8002','invoice:SH-8005','pay:VI-7006','receive:AV-5003','request:MR-1004',
    'returned:AV-5011','review:PR-3007','send:SH-8003','ship:DS-2002','ship:DS-2003','ship:DS-2004']);
  const brief = key => { const s = find(work, key); return [s.duty, s.app, s.due]; };
  assert.deepEqual(brief('request:MR-1004'), ['buyer','purchasing','2026-12-14']);
  assert.deepEqual(brief('receive:AV-5003'), ['receiver','purchasing','2026-12-20']);
  assert.deepEqual(brief('bill:GR-6005'), ['payables_clerk','ledger','2026-12-19']);
  assert.deepEqual(brief('invoice:SH-8005'), ['payables_clerk','ledger','2026-12-23']);
  assert.match(find(work, 'chase:PO-4002').detail, /^12 × WHEEL-29 still to come/);
  assert.match(find(work, 'ship:DS-2002').detail, /^18 × TRAIL-29 of 30/);
  assert.deepEqual(find(work, 'ship:DS-2002').waits, ['MR-1002']);
});

test('steps lead back to the sale through the shared record numbers', () => {
  const work = read();
  assert.deepEqual(find(work, 'chase:PO-4002').sales, ['DS-2002']);
  assert.deepEqual(find(work, 'finding:R07:PO-4002,VI-7002').sales, ['DS-2002']);
  assert.deepEqual(find(work, 'receive:AV-5003').sales, ['DS-2003']);
  assert.deepEqual(find(work, 'bill:GR-6005').sales, []);
  const sale = work.sales.find(s => s.id === 'DS-2003');
  assert.deepEqual(sale.stages, { requested:{ done:2, total:2 }, ordered:{ done:2, total:2 }, received:{ done:1, total:2 }, shipped:{ done:0, total:8 } });
  assert.ok(['MR-1003','PO-4003','AV-5003','VI-7006'].every(id => sale.documents.some(d => d.id === id)));
});

test('goods waiting at the dock are posted, not chased', () => {
  const work = read();
  assert.equal(find(work, 'chase:PO-4003'), undefined);
  assert.ok(find(work, 'receive:AV-5003'));
  const cancelled = read(revise(demoSnapshot(), 'AV-5003', { status:'cancelled' }));
  assert.equal(find(cancelled, 'receive:AV-5003'), undefined);
  assert.match(find(cancelled, 'chase:PO-4003').detail, /^8 × FRAME-27/);
});

test('a purchase moves from request to order to approval', () => {
  const snapshot = demoSnapshot();
  revise(snapshot, 'PR-3007', { status:'approved' });
  assert.ok(find(read(snapshot), 'order:PR-3007') && !find(read(snapshot), 'review:PR-3007'));
  revise(snapshot, 'PR-3007', { status:'converted' });
  assert.equal(find(read(snapshot), 'order:PR-3007'), undefined);
  revise(snapshot, 'PO-4008', { status:'pending_approval', approvers:[] });
  assert.equal(find(read(snapshot), 'approve:PO-4008').duty, 'purchase_approver');
  revise(snapshot, 'PO-4008', { approvers:['u-4'] });
  assert.equal(find(read(snapshot), 'issue:PO-4008').duty, 'buyer');
  assert.equal(find(read(snapshot), 'approve:PO-4008'), undefined);
  revise(snapshot, 'PO-4008', { status:'draft' });
  assert.equal(find(read(snapshot), 'submit:PO-4008').duty, 'buyer');
});

test('a missing or damaged feed never counts as finished work', () => {
  const work = read();
  const step = key => ({ ...find(work, key), seen:find(work, key).seen ?? null });
  for (const state of ['missing','invalid']) {
    const snapshot = demoSnapshot();
    Object.assign(snapshot.feeds.purchasing, { state });
    const next = read(snapshot);
    assert.equal(find(next, 'review:PR-3007'), undefined);
    for (const key of ['review:PR-3007','request:MR-1004','receive:AV-5003','bill:GR-6005','chase:PO-4002']) assert.equal(next.settled(step(key)), false, key);
    assert.equal(next.settled(step('send:SH-8003')), true);
    assert.equal(next.sales[0].stages.ordered, null);
  }
  // Without Shipping, purchase orders alone still show a delivery is late.
  const snapshot = demoSnapshot();
  snapshot.feeds.shipping.state = 'missing';
  assert.ok(find(read(snapshot), 'chase:PO-4003'));
  assert.equal(read(snapshot).settled(step('chase:PO-4002')), true);
  snapshot.feeds.shipping.state = 'invalid';
  assert.equal(find(read(snapshot), 'chase:PO-4003'), undefined);
  assert.equal(read(snapshot).settled(step('chase:PO-4002')), false);
});

test('records that disagree do not finish a shipment', () => {
  const step = find(read(), 'ship:DS-2002');
  const next = read(revise(demoSnapshot(), 'DS-2002', { fulfilled_qty:0 }));
  assert.equal(find(next, 'ship:DS-2002'), undefined);
  assert.equal(next.settled(step), false);
});

test('findings finish only when a check that could see them no longer reports them', () => {
  const key = 'finding:R07:PO-4002,VI-7002', step = find(read(), key);
  const without = { ...report, findings:report.findings.filter(f => f.code !== 'R07') };
  assert.equal(read(demoSnapshot(), without).settled(step), true);
  assert.equal(read(demoSnapshot(), null).settled(step), false);
  assert.equal(read(demoSnapshot(), { ...without, today:'2026-12-21' }).settled(step), false);
  assert.equal(read(demoSnapshot(), { ...without, checks:report.checks.map(c => c.code === 'R07' ? { ...c, state:'unavailable' } : c) }).settled(step), false);
  assert.equal(read(demoSnapshot(), { ...without, feeds:{ ...report.feeds, ledger:{ ...report.feeds.ledger, state:'invalid' } } }).settled(step), false);
});

test('older shipments from before Workflow was used are left alone', () => {
  const work = read(demoSnapshot(), report, { ...when, since:'2026-12-20' });
  assert.equal(find(work, 'invoice:SH-8005'), undefined);
  assert.ok(find(work, 'invoice:SH-8001'));
});

test('files published by the four real apps produce the expected steps', t => {
  const at = { today:'2026-12-22', since:'2026-11-22' };
  const first = readWork(replay(t, 'prairie-test'), null, at);
  assert.deepEqual(keys(first), ['invoice:SH-0001','ship:DS-0001','ship:DS-0002']);
  assert.match(find(first, 'ship:DS-0001').detail, /^6 × .* of 10 left to pack for Prairie Bench/);
  assert.deepEqual(first.sales.find(s => s.id === 'DS-0002').stages.received, { done:1, total:1 });
  const second = readWork(replay(t, 'returns'), null, at);
  t.diagnostic(keys(second).join(' '));
  assert.ok(find(second, 'invoice:SH-0001'));
  assert.ok(second.steps.some(s => s.kind === 'credit'));
});

test('an exported Sales order is a task until an export shows it was sent', () => {
  const order = extra => new Map([['SO-1006-5e1f0a06', { id:'SO-1006', ref:'SO-1006-5e1f0a06', stage:'confirmed', due:'2027-01-08', review:false, started:false, ...extra }]]);
  const work = orders => read(demoSnapshot(), report, { ...when, orders });
  const task = find(work(order()), 'handoff:SO-1006-5e1f0a06');
  assert.deepEqual([task.app, task.duty, task.due, task.severity, task.refs], ['sales', 'planner', '2027-01-08', 'medium', ['SO-1006-5e1f0a06']]);
  assert.equal(find(work(order({ stage:'retry', started:true })), task.key).severity, 'high');
  for (const stage of ['sent','cancelled','quote']) {
    const done = work(order({ stage }));
    assert.equal(find(done, task.key), undefined);
    assert.equal(done.settled(task), true, stage);
  }
  // No export, an unreadable one or a filtered one proves nothing.
  assert.equal(work(null).settled(task), false);
  assert.equal(work(new Map()).settled(task), false);
});

test('a Sales order that Demand Desk already knows links to its sales and warns against booking twice', () => {
  const ref = 'SO-1002-5e1f0a02';
  const work = read(demoSnapshot(), report, { ...when, orders:new Map([[ref, { id:'SO-1002', ref, stage:'confirmed', due:'2027-01-08', review:false, started:false }]]) });
  const task = find(work, 'handoff:' + ref);
  assert.deepEqual([task.refs, task.sales, task.severity], [[ref, 'DS-2002', 'DS-2003'], ['DS-2002', 'DS-2003'], 'high']);
  assert.match(task.action, /Never book a second order/);
});
