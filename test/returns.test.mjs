import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeReplay } from '../scripts/replay.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';
import { demoSnapshot } from '../src/demo.mjs';

const report = snapshot => buildReport(snapshot, { demo: true });
const current = (snapshot,id) => snapshot.events.findLast(e=>e.id===id).record;
const dispatch = r => r.dispatch.find(s=>s.id==='DS-0001');
const has = (r,code) => r.findings.some(f=>f.code===code);
function sample(t) {
  const root=mkdtempSync(join(tmpdir(),'returns-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeReplay(root, 'returns');
  const s=readSnapshot(root);
  assert.equal(s.site.spec,'0.2.3');
  for (const f of Object.values(s.feeds)) assert.equal(f.state,'verified',f.issues.join(' '));
  return s;
}

test('0.2.3 four-app replay distinguishes customer returns from vendor dispatches', t=>{
  const s=sample(t);
  assert.equal(s.events.length,28);
  const r=report(s), sale=dispatch(r), order=r.orders[0];
  assert.deepEqual(r.returns.map(x=>[x.id,x.kind,x.state,x.qty,x.damaged]),[
    ['AV-0002','customer','applied',2,1],['SH-0003','vendor','sent',2,undefined]
  ]);
  assert.deepEqual([sale.qty,sale.shipped,sale.returned,sale.fulfilled,sale.remaining],[8,10,2,8,0]);
  assert.ok(sale.refs.includes('AV-0002'));
  assert.ok(order.refs.includes('SH-0003'));
  assert.deepEqual([order.qty,order.dock,order.receipts,order.billed],[40,40,40,40]);
  assert.equal(current(s,'WHEEL-29@MAIN/GENERAL').available,38);
  assert.equal(r.metrics.balance,100000);
  assert.deepEqual(r.metrics.dock,[]);
  assert.deepEqual(r.findings,[]);
  assert.equal(r.checks.find(c=>c.code==='R17').state,'unavailable');
  assert.doesNotMatch(JSON.stringify(r),/Test Lane|Synthetic Test Dock|Prairie Bench|QA Freight|WEB-7|QA-B-001/);
});

test('a pending return does not create a replacement or count twice after Desk sync',t=>{
  const s=sample(t), sale=current(s,'DS-0001');
  Object.assign(sale,{qty:10,fulfilled_qty:10,returns:[]});
  let r=report(s);
  assert.equal(r.returns[0].state,'pending');
  assert.equal(dispatch(r).remaining,0);
  Object.assign(sale,{status:'confirmed',fulfilled_qty:8,returns:['AV-0002']});
  r=report(s);
  assert.equal(dispatch(r).remaining,2);
  assert.deepEqual(report(s),r);
  const replacement=structuredClone(s.events.find(e=>e.id==='SH-0001'));
  replacement.id=replacement.record.id='SH-0004';
  replacement.record.lines[0].qty=2;
  s.events.push(replacement);
  assert.equal(dispatch(report(s)).remaining,0);
  assert.ok(!has(report(s),'R18'));
  replacement.record.lines[0].qty=3;
  assert.ok(has(report(s),'R18'));
  assert.equal(dispatch(report(s)).remaining,null);
});

test('cancelled, inconsistent, missing and excessive returns cannot open a packing allowance',t=>{
  for (const mutate of [
    (a)=>{a.status='cancelled';},
    (a)=>{a.lines[0].item='OTHER';},
    (a)=>{a.lines[0].po_line=2;},
    (a)=>{a.lines[0].demand_signal='DS-0002';},
    (a)=>{a.shipment='SH-0008';},
    (a)=>{a.lines[0].qty=5;},
    (a,sale)=>{sale.shipments=['SH-0002'];},
    (a,sale)=>{sale.returns=['AV-0090'];},
  ]) {
    const s=sample(t);
    mutate(current(s,'AV-0002'),current(s,'DS-0001'));
    const r=report(s);
    assert.ok(has(r,'OPS02'),String(mutate));
    assert.equal(dispatch(r).remaining,null);
    assert.ok(!has(r,'R18'));
  }
});

test('aggregate by specific shipment line, including a return with no optional demand field',()=>{
  const s=demoSnapshot(), a=current(s,'AV-5011');
  delete a.lines[0].demand_signal;
  assert.equal(report(s).returns.find(r=>r.id===a.id).signal,'DS-2004');
  a.lines[0].qty=9; // the same line already has 2 of 10 back
  const r=report(s);
  assert.equal(r.findings.filter(f=>f.code==='OPS02').length,1);
  assert.ok(r.returns.filter(x=>x.source==='SH-8005').every(x=>x.state==='review'));
  assert.equal(r.dispatch.find(x=>x.id==='DS-2004').remaining,null);
});

test('vendor return links require matching order, line and item and exclude cancellations',t=>{
  const s=sample(t);
  const v=current(s,'SH-0003');
  v.lines[0].purchase_order='PO-9999';
  assert.ok(has(report(s),'OPS02'));
  v.status='cancelled';
  const r=report(s);
  assert.deepEqual(r.returns.map(x=>x.id),['AV-0002']);
  assert.ok(!r.orders[0].refs.includes('SH-0003'));
  assert.deepEqual(r.findings,[]);
});

test('an unpublished arrival stream keeps acknowledged returns unresolved',t=>{
  const s=sample(t);
  s.events=s.events.filter(e=>e.type!=='arrival');
  s.feeds.shipping.types=['shipment'];
  const r=report(s);
  assert.equal(dispatch(r).remaining,null);
  assert.equal(dispatch(r).returned,null);
  assert.equal(r.returns[0].state,'unknown');
  assert.ok(!has(r,'OPS02'));
});

test('recorded damage can explain a short receipt, never an excess',t=>{
  const s=sample(t), arrival=current(s,'AV-0001').lines[0], posted=current(s,'GR-1003').lines[0];
  arrival.damaged_qty=2;
  for (const [n,flag] of [[38,false],[39,false],[40,false],[37,true],[41,true]]) {
    posted.qty=n;
    assert.equal(has(report(s),'R16'),flag);
  }
});

test('a cancelled return still needs a credit review after Desk restores fulfillment',t=>{
  const s=sample(t);
  const cancel=structuredClone(s.events.find(e=>e.id==='AV-0002'));
  cancel.rev=2;
  cancel.record.status='cancelled';
  s.events.push(cancel);
  const stale=report(s);
  assert.equal(dispatch(stale).remaining,null);
  assert.ok(has(stale,'OPS02'));
  Object.assign(current(s,'DS-0001'),{qty:10,fulfilled_qty:10,returns:[]});
  const synced=report(s);
  assert.equal(dispatch(synced).remaining,0);
  assert.deepEqual(synced.findings.map(f=>[f.code,f.refs]),[['OPS03',['AV-0002','SH-0001','DS-0001']]]);
  assert.ok(dispatch(synced).refs.includes('AV-0002'));
  assert.match(synced.findings[0].detail,/credit status is unknown/);
  assert.equal(synced.returns.some(r=>r.id==='AV-0002'),false);
});

test('Desk acknowledgment alone cannot replace a missing return line sale ID', t=>{
  const s=sample(t);
  Object.assign(current(s,'DS-0001'),{qty:10,status:'confirmed'});
  delete current(s,'AV-0002').lines[0].demand_signal;
  const r=report(s);
  assert.deepEqual(r.findings.map(f=>f.code),['OPS02']);
  assert.equal(dispatch(r).remaining,null);
  assert.equal(dispatch(r).returned,null);
  assert.ok(dispatch(r).refs.includes('AV-0002'));
  assert.equal(r.returns[0].state,'review');
  assert.equal(r.returns[0].signal,'DS-0001');
});

test('acknowledgment is separate from stock, credit and replacement decisions', t=>{
  const s=sample(t), sale=current(s,'DS-0001');
  Object.assign(sale,{qty:10,fulfilled_qty:10});
  const acknowledged=report(s);
  assert.equal(dispatch(acknowledged).remaining,0);
  assert.match(acknowledged.returns[0].note,/acknowledges/);
  Object.assign(sale,{status:'confirmed',fulfilled_qty:8});
  const replace=dispatch(report(s));
  assert.equal(replace.remaining,2);
  assert.match(replace.note,/Confirm the replacement.*Ledger/);
});

test('vendor cancellation retains the departed lines without changing receipts or inferring a reversal', t=>{
  const s=sample(t), order=current(s,'PO-1002');
  order.lines.push({...order.lines[0],line:2,received_qty:0});
  const sent=s.events.find(e=>e.id==='SH-0003');
  const cancel=structuredClone(sent);
  cancel.rev=2;
  cancel.record.status='cancelled';
  cancel.record.lines[0].po_line=2; // use the last departure, even with a later edit
  s.events.unshift(cancel);
  for(const stock of [38,40]) {
    current(s,'WHEEL-29@MAIN/GENERAL').available=stock;
    const r=report(s);
    const found=r.findings.filter(f=>f.code==='OPS04');
    assert.equal(found.length,1);
    assert.deepEqual(found[0].refs,['SH-0003','AV-0001','PO-1002']);
    assert.match(found[0].detail,/2 × WHEEL-29.*unconfirmed/);
    assert.equal(r.orders.find(l=>l.line===1).receipts,40);
    assert.deepEqual(r.orders.filter(l=>l.refs.includes('SH-0003')).map(l=>l.line),[1]);
    assert.ok(!r.returns.some(r=>r.id==='SH-0003'));
  }
  sent.record.status='packed';
  assert.ok(!has(report(s),'OPS04'));
  sent.record.status='delivered';
  assert.ok(has(report(s),'OPS04'));
  cancel.record.status='shipped';
  assert.ok(!has(report(s),'OPS04'));
});

test('vendor returns with incompatible stock ownership or dates need review', t=>{
  const s=sample(t), v=current(s,'SH-0003');
  v.lines[0].stock_module='desk';
  assert.ok(has(report(s),'OPS02'));
  v.lines[0].stock_module='purchasing';
  v.shipped_date='2025-01-01';
  const r=report(s);
  assert.match(r.returns.find(x=>x.id===v.id).note,/predates/);
  assert.ok(has(r,'OPS02'));
});

test('a pack must still match the confirmed sale and published customer ID at pickup',()=>{
  for(const changes of [{status:'cancelled'},{status:'fulfilled'},{kind:'forecast'},{item:'OTHER'},{customer:'CUS-9999'}]) {
    const s=demoSnapshot();
    const pack=current(s,'SH-8003');
    pack.customer='CUS-0001';
    Object.assign(current(s,'DS-2002'),changes);
    const r=report(s);
    const findings=r.findings.filter(f=>f.code==='OPS05');
    assert.deepEqual(findings.map(f=>f.refs),[['SH-8003','DS-2002']]);
    assert.equal(r.dispatch.find(x=>x.id==='DS-2002')?.remaining ?? null,null);
    assert.doesNotMatch(JSON.stringify(r),/CUS-9999|CUS-0001/);
    pack.status='cancelled';
    assert.ok(!has(report(s),'OPS05'));
  }
  const s=demoSnapshot();
  current(s,'SH-8003').customer='CUS-0001'; // manually chosen on a sale with no Desk customer
  assert.ok(!has(report(s),'OPS05'));
  s.events=s.events.filter(e=>e.id!=='DS-2002');
  assert.ok(has(report(s),'OPS05'));
  s.feeds.desk.state='missing';
  assert.ok(!has(report(s),'OPS05'));
});

test('count all current packs but never count a synced departure twice',()=>{
  const s=demoSnapshot();
  const copy=structuredClone(s.events.find(e=>e.id==='SH-8003'));
  copy.id=copy.record.id='SH-8999';
  copy.record.lines[0].qty=18;
  s.events.push(copy);
  assert.ok(!has(report(s),'OPS05'));
  copy.record.lines[0].qty=19;
  const r=report(s);
  assert.equal(r.dispatch.find(d=>d.id==='DS-2002').remaining,null);
  assert.deepEqual(r.findings.find(f=>f.code==='OPS05').refs,['DS-2002','SH-8003','SH-8999']);
  assert.ok(!has(r,'R18'));
});
