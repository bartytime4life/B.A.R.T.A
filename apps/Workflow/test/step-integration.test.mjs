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
  // Operations reports the mismatch, so Workflow must not add a second bill task.
  const onlyR08 = work => {
    const steps = work.steps.filter(t => t.refs.includes('VI-7006'));
    assert.deepEqual(steps.map(t => [t.kind, t.duty]), [['R08','payment_approver']]);
    assert.match(steps[0].title,/Refresh bill and payment history/);
    assert.ok(steps[0].refs.includes('PAY-9001'));
  };
  onlyR08(inconsistent);
  revise(s,'PAY-9001',{amount:15000});
  const matched = find(read(s),key);
  assert.ok(matched.refs.includes('PAY-9001'));
  assert.doesNotMatch(JSON.stringify(matched),/private account/);
  // A voided payment leaves the bill's paid amount without a matching record.
  revise(s,'PAY-9001',{status:'void'});
  onlyR08(read(s));
});

function dropStream(s, module, type) {
  s.feeds[module].types = s.feeds[module].types.filter(t => t !== type);
  s.events = s.events.filter(e => e.type !== type);
}

test('damaged dock units require review and never count as intact supply', () => {
  const s = demoSnapshot();
  line(s,'AV-5003',{damaged_qty:3});
  const work = read(s);
  const chase = find(work,'chase:PO-4003');
  assert.match(chase.detail,/^3 × FRAME-27.*damage/);
  assert.doesNotMatch(chase.detail,/still to come/);
  assert.match(find(work,'receive:AV-5003').detail,/damage to 3 × FRAME-27/);
  line(s,'AV-5003',{damaged_qty:0});
  assert.equal(find(read(s),'chase:PO-4003'),undefined);
});

test('a missing receipt stream cannot credit arrivals twice or finish an overdue balance', () => {
  const s = demoSnapshot(), original = read(s);
  dropStream(s,'purchasing','receipt');
  const work = read(s);
  for (const [order,qty] of [['PO-4002','12 × WHEEL-29'], ['PO-4003','8 × FRAME-27']]) {
    const task = find(work,'chase:' + order);
    assert.ok(task.detail.startsWith(qty));
    assert.match(task.detail,/coverage is incomplete/);
    assert.doesNotMatch(task.detail,/still to come/);
  }
  assert.equal(work.settled(find(original,'chase:PO-4002')),false);
  assert.equal(work.settled(find(original,'receive:AV-5003')),false);
  assert.equal(work.sales.find(d => d.id === 'DS-2003').stages.received,null);
});

test('a missing receipt link cannot turn a previously counted arrival into new stock', () => {
  const s = demoSnapshot();
  s.events = s.events.filter(e => e.id !== 'GR-6002');
  const work = read(s);
  assert.match(find(work,'chase:PO-4002').detail,/^12 × WHEEL-29.*coverage is incomplete/);
  assert.equal(work.sales.find(d => d.id === 'DS-2002').stages.received,null);
});

test('payments follow the right PO line, omit account data and disappear on reversal', () => {
  const s = demoSnapshot(), e = current(s,'VI-7006');
  s.feeds.ledger.types.push('payment');
  s.events.push({...e,id:'PAY-9001',rev:1,type:'payment',record:{id:'PAY-9001',vendor_invoice:e.id,
    currency:'USD', amount:15000, status:'recorded', account:'private account'}});
  const docs = () => read(s).sales.find(d => d.id === 'DS-2003').documents;
  assert.deepEqual(docs().find(d => d.id === 'PAY-9001'),
    {id:'PAY-9001',app:'ledger',status:'recorded',what:'Vendor payment'});
  revise(s,'PAY-9001',{status:'void'});
  assert.ok(!docs().some(d => d.id === 'PAY-9001'));
  revise(s,'PAY-9001',{status:'reconciled'});
  line(s,'VI-7006',{po_line:2});
  assert.ok(!docs().some(d => ['VI-7006','PAY-9001'].includes(d.id)));
});

test('a reused requirement number with a different product cannot prove purchasing progress', () => {
  const s = demoSnapshot();
  for (const id of ['PR-3003','PO-4003']) line(s,id,{item:'OTHER'});
  revise(s,'PO-4003',{status:'received'});
  const work = read(s);
  const task = find(work,'request:MR-1003');
  assert.match(task.detail,/FRAME-27.*different item/);
  const sale = work.sales.find(d => d.id === 'DS-2003');
  for (const stage of ['requested','ordered','received']) assert.deepEqual(sale.stages[stage], {done:1,total:2});
  assert.ok(!sale.documents.some(r => ['PR-3003','PO-4003','AV-5003'].includes(r.id)));
});

test('missing publications leave stages unknown unless every request is already visible', () => {
  for (const [app,type] of [['desk','material_requirement'],['purchasing','purchase_order']]) {
    const s = demoSnapshot(), original = read(s);
    dropStream(s,app,type);
    const work = read(s);
    const {stages} = work.sales.find(d => d.id === 'DS-2003');
    assert.deepEqual(stages.requested, type === 'purchase_order' ? {done:2,total:2} : null);
    for (const stage of ['ordered','received']) assert.equal(stages[stage],null);
    assert.equal(work.sales.find(d => d.id === 'DS-2004').stages.requested,null);
    assert.equal(work.settled(find(original,'request:MR-1004')),false);
  }
});

test('a direct cancellation, coverage or new due date settles work despite incomplete related history', () => {
  for (const [app,type,key,fields] of [
    ['purchasing','purchase_order','request:MR-1004',{status:'cancelled'}],
    ['purchasing','requisition','request:MR-1004',{status:'covered'}],
    ['purchasing','receipt','chase:PO-4002',{due_date:'2027-01-02'}],
    ['shipping','arrival','chase:PO-4002',{status:'closed_short'}]
  ]) {
    const s = demoSnapshot();
    dropStream(s, app, type);
    const task = find(read(s), key);
    revise(s, task.refs[0], fields);
    const work = read(s);
    assert.equal(find(work,key),undefined);
    assert.equal(work.settled(task),true);
  }
});

test('a receipt on a conflicting order cannot settle the arrival it names', () => {
  const s = demoSnapshot(), task = find(read(s),'receive:AV-5003');
  revise(s,'GR-6002',{arrival:'AV-5003'});
  const work = read(s);
  assert.ok(work.steps.some(t => t.kind === 'R16' && t.refs.includes('AV-5003')));
  assert.equal(work.settled(task),false);
});

test('closing an order short does not count its missing units as received', () => {
  const s = demoSnapshot();
  revise(s,'PO-4002',{status:'closed_short'});
  const sale = read(s).sales.find(d => d.id === 'DS-2002');
  assert.deepEqual(sale.stages.ordered,{done:1,total:1});
  assert.deepEqual(sale.stages.received,{done:0,total:1});
});

test('rolling back a single record cannot close work while other records remain verified', () => {
  for (const key of ['invoice:SH-8002','credit:AV-5011','review:PR-3007']) {
    const s = demoSnapshot(), task = find(read(s),key);
    const {id,module,type} = current(s,task.refs[0]);
    s.events = s.events.filter(e => e.id !== id);
    assert.ok(s.events.some(e => e.type === type));
    assert.equal(s.feeds[module].state,'verified');
    const work = read(s);
    assert.equal(find(work,key),undefined);
    assert.equal(work.settled(task),false);
    assert.equal(work.settled({...task,refs:[]}),false);
  }
});

test('damaged goods stay with the buyer until they go back, whatever the receipt says', () => {
  const s = demoSnapshot(), key = 'damaged:AV-5005';
  assert.equal(find(read(s),key),undefined);
  line(s,'AV-5005',{damaged_qty:3}); // already posted to stock
  const first = read(s), task = find(first,key);
  assert.deepEqual([task.duty,task.confirm,task.due],['buyer',true,null]);
  assert.match(task.detail,/^3 × GEAR-8 arrived damaged/);
  assert.ok(task.refs.includes('PO-4005'));
  // Unreadable dock files prove nothing.
  const lost = structuredClone(s);
  lost.feeds.shipping.state = 'invalid';
  assert.equal(find(read(lost),key),undefined);
  assert.equal(read(lost).settled(task),false);
  const sent = current(s,'SH-8006'), back = qty => ({...sent.record,id:'SH-9001',arrival:'AV-5005',
    lines:[{...sent.record.lines[0],item:'GEAR-8',po_line:1,purchase_order:'PO-4005',qty}]});
  s.events.push({...sent,id:'SH-9001',rev:1,record:back(1)});
  const part = find(read(s),key);
  assert.match(part.detail,/^2 × GEAR-8/);
  assert.equal(part.basis,task.basis); // a decision already made still stands
  revise(s,'SH-9001',back(3));
  assert.equal(find(read(s),key),undefined);
  assert.equal(read(s).settled(task),true);
  revise(s,'SH-9001',{status:'cancelled'});
  assert.ok(find(read(s),key));
});

test('parts requests wait until 14 days before the order has to go out', () => {
  const s = demoSnapshot(), key = 'request:MR-1004';
  for (const [release_date,early] of [['2026-12-01',false],['2027-01-05',false],['2027-01-06',true]]) {
    revise(s,'MR-1004',{release_date});
    assert.equal(find(read(s),key).early,early,release_date);
  }
  // A wrong item on an order is a mistake to correct now.
  revise(s,'MR-1003',{release_date:'2027-03-01'});
  for (const id of ['PR-3003','PO-4003']) line(s,id,{item:'OTHER'});
  assert.equal(find(read(s),'request:MR-1003').early,false);
});

test('an order without a planned need is due by its delivery date', () => {
  const s = demoSnapshot();
  for (const [status,approvers,kind] of [['draft',[],'submit'],['pending_approval',[],'approve'],['pending_approval',['u-1'],'issue']]) {
    revise(s,'PO-4008',{status,approvers,due_date:'2027-01-09'});
    line(s,'PO-4008',{mr:null});
    assert.equal(find(read(s),kind + ':PO-4008').due,'2027-01-09');
  }
});

test('shared approval counts name the next person instead of guessing', () => {
  const s = demoSnapshot();
  const states = [[[],false,'approve:','Review purchase order',/0 of 2 approvals/], [['u-1'],false,'approve:','Give the next approval',/1 of 2 approvals.*different person/],
    [['u-1','u-2'],true,'issue:','Issue approved order',/not issued/]];
  let before;
  for (const [approvers,approved,prefix,title,detail] of states) {
    revise(s,'PO-4008',{status:'pending_approval',approvers,approved,approvals_required:2});
    const work = read(s), step = find(work,prefix + 'PO-4008');
    assert.equal(step.title,title);
    assert.match(step.detail,detail);
    assert.doesNotMatch(JSON.stringify(step),/u-1|u-2/);
    assert.equal(work.steps.filter(x => x.key.endsWith(':PO-4008') && ['approve','issue'].includes(x.kind)).length,1);
    if (before && before.key !== step.key) assert.equal(work.settled(before),true);
    before = step;
  }
  revise(s,'PO-4008',{status:'issued'});
  assert.equal(read(s).settled(before),true);
});

test('a stock count is one task for all its items and ends when no item names it', () => {
  const s = demoSnapshot();
  const [a,b] = [...new Set(s.events.filter(e => e.type === 'item').map(e => e.id))];
  revise(s,a,{counts_to_approve:['CNT-7']});
  revise(s,b,{counts_to_approve:['CNT-7','<b>']});
  const work = read(s), counts = work.steps.filter(x => x.kind === 'count');
  assert.deepEqual(counts.map(x => [x.key,x.duty]),[['count:CNT-7','purchase_approver']]);
  assert.match(counts[0].detail,new RegExp(a + '.*' + b));
  for (const id of [a,b]) revise(s,id,{counts_to_approve:undefined});
  const later = read(s);
  assert.equal(later.steps.some(x => x.kind === 'count'),false);
  assert.equal(later.settled(counts[0]),true);
  s.feeds.purchasing.state = 'invalid';
  assert.equal(read(s).settled(counts[0]),false);
});

test('units left to build become work two weeks before the start', () => {
  const s = demoSnapshot(), run = (start_date,finish_date,qty = 4) => ({qty,start_date,finish_date});
  const build = () => find(read(s),'build:DS-2002');
  assert.equal(build(),undefined);
  revise(s,'DS-2002',{builds:[run('2026-12-21','2026-12-28'),run('2026-12-28','2027-01-04',2)]});
  assert.deepEqual([build().title,build().duty,build().due,build().early],['Build finished goods','planner','2026-12-21',false]);
  assert.match(build().detail,/^6 × .* left to build for a sale/);
  const step = build();
  revise(s,'DS-2002',{builds:[run('2027-01-11','2027-01-18')]});
  assert.equal(build().early,true);
  revise(s,'DS-2002',{builds:[run(null,null)]});
  assert.equal(build().title,'Find room in the production plan');
  assert.equal(build().severity,'high');
  revise(s,'DS-2002',{builds:[run('soon',null)]});
  assert.equal(build(),undefined);
  assert.equal(read(s).settled(step),false);
  revise(s,'DS-2002',{builds:undefined});
  assert.equal(read(s).settled(step),true);
});
