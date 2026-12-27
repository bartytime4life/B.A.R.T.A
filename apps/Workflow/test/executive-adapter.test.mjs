import test from 'node:test';
import assert from 'node:assert/strict';
import {demoSnapshot} from '../lib/demo.mjs';
import {executiveRecords} from '../lib/executive.mjs';
const view=s=>executiveRecords(s,{role:'manager'},true);

test('executive projection checks access before looking at records and rejects a foreign site',()=>{
  for(const user of [null,{}, {role:'viewer'},{role:'member',duties:['payables_clerk']}])
    assert.throws(()=>executiveRecords(null,user),{status:403});
  const s=demoSnapshot();
  s.events[0].site='elsewhere';
  assert.throws(()=>view(s),{status:409});
  const t=demoSnapshot();
  t.events[0].module='ledger';
  assert.throws(()=>view(t),{status:409});
});

test('only allowlisted latest fields, no raw payment data or inferred relationships',()=>{
  const s=demoSnapshot();
  for(const e of s.events) e.record.privateNote='should not appear';
  const copy=structuredClone(s);
  const data=view(s);
  assert.deepEqual(s,copy);
  assert.doesNotMatch(JSON.stringify(data),/should not appear|updated_by|author|tracking|approvers|vendor_number/);
  const row=id=>data.records.find(x=>x.id===id);
  assert.equal(row('DS-2002').rev,3);
  assert.deepEqual(row('DS-2002').refs,['SH-8001']);
  assert.ok(row('MR-1002').refs.includes('DS-2002'));
  assert.ok(row('PO-4002').refs.includes('MR-1002'));
  assert.ok(row('VI-7006').refs.includes('PO-4006'));
  assert.deepEqual(view({...s,events:[...s.events].reverse()}),data);
  assert.throws(()=>view({...s,events:[...s.events,s.events[0]]}),{status:409});
  assert.throws(()=>view({...s,events:s.events.filter(e=>e.id!=='DS-2002'||e.rev!==2)}),{status:409});
});

test('stale, failed or missing feeds do not leak identifiers into related records',()=>{
  for(const feed of [undefined,{state:'invalid'},{state:'verified',stale:true}]) {
    const s=demoSnapshot();
    s.feeds.purchasing=feed;
    s.feeds.ledger=feed;
    const result=view(s);
    assert.doesNotMatch(JSON.stringify(result.records),/PO-400|VI-700|VEN-300|RACK-26/);
    assert.equal(result.finance.approvedOpenCents,null);
    assert.equal(result.finance.approvedOpenCount,null);
  }
});

test('approved invoice balance uses latest cents, excludes paid and unapproved, withholds incompatible amounts',()=>{
  const s=demoSnapshot();
  assert.deepEqual(view(s).finance,{currency:'USD',approvedOpenCount:1,approvedOpenCents:16200});
  const bill=s.events.find(e=>e.id==='VI-7006'&&e.rev===2).record;
  bill.credited=1000;
  assert.equal(view(s).finance.approvedOpenCents,15200);
  for(const patch of [{currency:'EUR'},{paid:-1},{paid:0},{credited:51000},{paid:1.1},{total:2**54}]) {
    const changed=structuredClone(s);
    Object.assign(changed.events.find(e=>e.id==='VI-7006'&&e.rev===2).record,patch);
    assert.equal(view(changed).finance.approvedOpenCents,null);
  }
  s.feeds.ledger.types.push('payment');
  assert.equal(view(s).finance.approvedOpenCents,null);
  for(const [id,amount,vendor_invoice] of [['PM-8001',67200,'VI-7001'],['PM-8002',15000,'VI-7006']])
    s.events.push({id,type:'payment',site:s.site.site,module:'ledger',rev:1,
      record:{id,status:'recorded',amount,currency:'USD',vendor_invoice}});
  assert.equal(view(s).finance.approvedOpenCents,15200);
  assert.doesNotMatch(JSON.stringify(view(s)),/PM-800/);
});
