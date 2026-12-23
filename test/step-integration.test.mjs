import assert from 'node:assert/strict';
import test from 'node:test';
import { demoSnapshot } from '../lib/demo.mjs';
import { duties, readWork } from '../lib/steps.mjs';
import { buildReport } from '../src/report.mjs';

const when = { today:'2026-12-22', since:'2026-11-22' };
const report = snapshot => buildReport(snapshot, {demo:true});
const read = (snapshot, saved = report(snapshot)) => readWork(snapshot, saved, {...when, live:report(snapshot)});
const find = (work, key) => work.steps.find(step => step.key === key);
const current = (snapshot, id) => snapshot.events.findLast(event => event.id === id);
function revise(snapshot, id, fields) {
  const e = current(snapshot, id);
  snapshot.events.push({...e, rev:e.rev + 1, record:{...e.record,...fields}});
}
function line(snapshot, id, fields) {
  revise(snapshot, id, {lines:[{...current(snapshot,id).record.lines[0],...fields}]});
}

test('a recorded review routes a follow-up without claiming approval or authority to issue', () => {
  const s = demoSnapshot();
  assert.equal(duties.requester, 'Sales / requester');
  for (const approvers of [[], ['u-1'], ['u-1','u-2']]) {
    revise(s,'PO-4008',{status:'pending_approval',approvers});
    const work = read(s);
    const step = find(work, (approvers.length ? 'issue:' : 'approve:') + 'PO-4008');
    assert.match(step.detail, /Final approval is unconfirmed/);
    assert.doesNotMatch(JSON.stringify(step), /approved order|issue the order|u-1|u-2/i);
  }
});

test('several partial deliveries offset only their own order line and product', () => {
  const s = demoSnapshot();
  line(s, 'AV-5003', {qty:3});
  const a = current(s,'AV-5003');
  for (const [id,qty,item] of [['AV-5020',2,'FRAME-27'],['AV-5021',3,'OTHER']]) {
    s.events.push({...a,id,record:{...a.record,id,lines:[{...a.record.lines[0],qty,item}]}});
  }
  const work = read(s);
  assert.match(find(work,'chase:PO-4003').detail, /^3 × FRAME-27/);
  assert.ok(find(work,'receive:AV-5003'));
  assert.ok(find(work,'receive:AV-5020'));
  assert.match(find(work,'chase:PO-4002').detail, /^12 × WHEEL-29/);
  line(s, 'GR-6002', {qty:20});
  const conflict = read(s);
  assert.ok(conflict.steps.some(t => t.kind === 'R16'));
  assert.equal(find(conflict,'chase:PO-4002'), undefined);
  assert.equal(conflict.settled(find(work,'chase:PO-4002')), false);
});

test('OPS05 holds both packing and pickup, even with an older summary', () => {
  const s = demoSnapshot(), original = read(s), old = report(s);
  old.checks = old.checks.filter(c => c.code !== 'OPS05');
  revise(s, 'DS-2002', {qty:11}); // ten left the dock and two are packed
  for (const work of [read(s), read(s,old)]) {
    assert.equal(work.steps.filter(t => t.kind === 'OPS05').length, 1);
    for (const key of ['ship:DS-2002','send:SH-8003']) {
      assert.equal(find(work,key), undefined);
      assert.equal(work.settled(find(original,key)), false);
    }
  }
  revise(s, 'DS-2002', {qty:30, customer:'CUS-2001'});
  const conflict = read(s);
  assert.equal(find(conflict,'send:SH-8003'), undefined);
  assert.equal(find(conflict,'ship:DS-2002'), undefined);
  assert.match(conflict.steps.find(t => t.kind === 'OPS05').detail, /customer differs/);
  revise(s,'SH-8003',{customer:'CUS-2001'});
  assert.ok(find(read(s),'send:SH-8003'));
  assert.equal(read(s,old).settled(conflict.steps.find(t => t.kind === 'OPS05')), true);
  revise(s,'DS-2002',{status:'cancelled'});
  assert.equal(read(s).settled(find(original,'ship:DS-2002')), false);
});

test('a conflicting return holds the credit review until counts agree', () => {
  const s = demoSnapshot(), original = read(s);
  line(s,'AV-5011',{qty:9});
  const work = read(s);
  assert.ok(work.steps.some(t => t.kind === 'OPS02'));
  for (const key of ['ship:DS-2004','returned:AV-5011','credit:AV-5011','credit:AV-5010']) {
    assert.equal(find(work,key), undefined);
    assert.equal(work.settled(find(original,key)), false);
  }
  revise(s,'AV-5011',{status:'cancelled'});
  const cancelled = read(s);
  assert.ok(cancelled.steps.some(t => t.kind === 'OPS03'));
  assert.ok(find(cancelled,'credit:AV-5010'));
  assert.equal(find(cancelled,'credit:AV-5011'),undefined);
});

test('unpublished record types cannot finish work while other types remain verified', () => {
  for (const [app,type,key] of [
    ['ledger','vendor_invoice','pay:VI-7006'], ['purchasing','receipt','receive:AV-5003'],
    ['shipping','shipment','ship:DS-2002'], ['desk','demand_signal','send:SH-8003'],
    ['shipping','arrival','credit:AV-5010'], ['shipping','shipment','invoice:SH-8001']
  ]) {
    const s = demoSnapshot(), initial = find(read(s),key);
    s.feeds[app].types = s.feeds[app].types.filter(t => t !== type);
    s.events = s.events.filter(e => e.type !== type);
    const next = read(s);
    assert.equal(find(next,key), undefined,key);
    assert.equal(next.settled(initial), false,key);
  }
});

test('vendor bill exceptions replace the ordinary balance review, including a new live hold', () => {
  const s = demoSnapshot(), before = report(s);
  const key = 'pay:VI-7006';
  const step = find(read(s),key);
  assert.match(step.action,/cannot authorize/);
  assert.doesNotMatch(JSON.stringify(step),/DEC-926|15000|31200|PAY THE BILL/i);
  line(s,'VI-7006',{qty:9});
  assert.equal(find(read(s),key),undefined);
  assert.equal(find(read(s,before),key),undefined);
  line(s,'VI-7006',{qty:8});
  const e = current(s,'VI-7006');
  s.feeds.ledger.types.push('payment');
  s.events.push({...e,id:'PAY-9001',rev:1,type:'payment',record:{id:'PAY-9001',vendor_invoice:e.id,
    currency:'USD', amount:90000, status:'recorded', account:'private account'}});
  const overpaid = read(s);
  assert.equal(find(overpaid,key), undefined);
  assert.ok(overpaid.steps.some(t => t.kind === 'R08'));
  revise(s,'PAY-9001',{amount:14000});
  const inconsistent = read(s);
  assert.equal(find(inconsistent,key), undefined);
  assert.match(find(inconsistent,'bill_hold:VI-7006').title,/Reconcile/);
  revise(s,'PAY-9001',{amount:15000});
  const matched = find(read(s),key);
  assert.ok(matched.refs.includes('PAY-9001'));
  assert.doesNotMatch(JSON.stringify(matched),/private account/);
});
