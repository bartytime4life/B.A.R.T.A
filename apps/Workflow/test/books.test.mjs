// Ledger's own summary: which shipments still need an invoice, and whether its
// totals agree with the records. Workflow reads it through the bundled checks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoSnapshot } from '../lib/demo.mjs';
import { readWork } from '../lib/steps.mjs';
import { buildReport } from '../src/report.mjs';

const now = new Date('2026-12-28T18:00:00Z'), as_of = '2026-12-28';
function read(books, { since = '2026-11-22', change = () => {} } = {}) {
  const snapshot = { ...demoSnapshot(), ...(books && { books }) };
  change(snapshot);
  const report = buildReport(snapshot, { now });
  return readWork(snapshot, report, { today:report.today, since });
}
const shipped = settled => ({ shipments:{ settled, as_of } });
const task = (work, id) => work.steps.find(s => s.key === 'invoice:' + id);

test('Ledger settles or explains the billing of a shipment', () => {
  const asked = read();
  assert.deepEqual([task(asked, 'SH-8001').title, task(asked, 'SH-8001').confirm], ['Verify customer billing', true]);

  const work = read(shipped({ 'SH-8001':true, 'SH-8005':false }));
  assert.equal(task(work, 'SH-8001'), undefined);
  assert.equal(work.settled(task(asked, 'SH-8001')), true);
  const open = task(work, 'SH-8005');
  assert.deepEqual([open.title, open.confirm, open.severity, open.due], ['Invoice the shipment', false, 'high', '2026-12-23']);
  assert.equal(work.steps.filter(s => s.refs.includes('SH-8005') && ['invoice','R17'].includes(s.kind)).length, 1);
  assert.equal(task(work, 'SH-8002').confirm, true); // No answer for this one.
});

test('a new shipment can wait five days, and a decision stands until then', () => {
  const asked = task(read(), 'SH-8002');
  const late = task(read(shipped({ 'SH-8002':false })), 'SH-8002');
  assert.equal(late.severity, 'high');
  assert.notEqual(late.basis, asked.basis);
  const recent = task(read(shipped({ 'SH-8002':false }), { change:s => {
    s.events.find(e => e.id === 'SH-8002').record.shipped_date = '2026-12-26';
  } }), 'SH-8002');
  assert.deepEqual([recent.severity, recent.confirm, recent.basis], ['medium', false, asked.basis]);
});

test('an old or missing answer never settles anything', () => {
  const settled = { 'SH-8001':true, 'SH-8002':true, 'SH-8005':true };
  for (const books of [{ shipments:{ settled, as_of:'2026-12-01' } }, { issue:'Damaged.' }])
    assert.equal(task(read(books), 'SH-8001').confirm, true);
  // From before Workflow began, so it is the finding that shows.
  const before = { since:'2026-12-25' }, work = read(shipped({ 'SH-8001':true, 'SH-8005':false }), before);
  const finding = work.steps.find(s => s.key === 'finding:R17:SH-8005');
  assert.equal(finding.severity, 'high');
  assert.equal(read(shipped({ 'SH-8001':true }), before).settled(finding), false);
  assert.equal(read(shipped({ 'SH-8001':true, 'SH-8005':true }), before).settled(finding), true);
});

test('a changed total updates one task instead of adding another', () => {
  const key = (difference, balance) => read({ payables:{ difference, as_of }, inventory:{ account:'1200', balance, as_of } })
    .steps.filter(s => ['R12','R13'].includes(s.kind)).map(s => s.key);
  const first = key(100, 1);
  assert.equal(first.length, 2);
  assert.deepEqual(key(-250, 999), first);
});
