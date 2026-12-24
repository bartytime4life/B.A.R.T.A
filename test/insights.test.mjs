import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize, insights, summaryCards, lineProgress} from '../public/insights.js';

const today=Date.parse('2027-01-01');
const order={id:'SO-1001',customer:'West',stage:'confirmed',total:10000,dueDate:'2027-01-01',signals:[]};
const ui={esc:String,icon:()=>'',money:String,date:String};

test('booked value includes fulfilled and in-flight orders but excludes quotes and cancellations',()=>{
  const model=summarize(['quote','cancelled','sending','retry','sent','confirmed'].map(stage=>({
    ...order,stage,filled:stage==='sent'
  })),today);
  assert.equal(model.value,40000);
  assert.equal(model.quotes.length,1);
  assert.equal(model.due.length,3);
  assert.equal(model.sent.length,1);
  assert.match(summaryCards(model,ui,'all'),/25%/);
});

test('late and today are separate buckets and day seven belongs to the next week',()=>{
  const model=summarize(['2026-12-30','2027-01-01','2027-01-07','2027-01-08'].map(dueDate=>({...order,dueDate})),today);
  assert.deepEqual(model.schedule.map(d=>d.rows.length),[1,1,0,0,0,0,0,1]);
  assert.equal(model.due.length,3);
});

test('customer rank uses Ledger ID when present, keeping manually entered names separate',()=>{
  const model=summarize([order,{...order,customerId:'A'},{...order,customerId:'B'},
    {...order,customer:'West renamed',customerId:'B'}],today);
  assert.deepEqual(model.customers.map(c=>c.total),[20000,10000,10000]);
});

test('empty, zero-value and withheld balances never draw an invented result',()=>{
  for(const rows of [[],[{...order,total:0}]]){
    const model=summarize(rows,today);
    assert.doesNotMatch(summaryCards(model,ui,'all')+insights(model,ui),/NaN|Infinity/);
  }
  assert.equal(lineProgress({balance:null}),'');
  const model=summarize([{...order,stage:'sent',review:true,signals:[{balance:{remaining:17}}]}],today);
  assert.match(insights(model,ui),/balance unavailable/);
  assert.doesNotMatch(insights(model,ui),/17 remaining/);
});

test('line meter preserves the published net fulfillment after a return',()=>{
  const result=lineProgress({qty:10,fulfilledQty:3,balance:{applied:1,unconfirmed:2,packed:1,remaining:4}});
  assert.match(result,/width="30".*x="30".*width="20".*x="50".*width="10"/);
});
