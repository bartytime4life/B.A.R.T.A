import test from 'node:test';
import assert from 'node:assert/strict';
import {backup,DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {trial} from '../scripts/order-trial.mjs';
import {transfer,postingTrail,reviewChanges} from '../public/order-review.js';
import {upload} from '../lib/ledger-upload.mjs';
import {orderHistory,orderJournal} from '../lib/order-journal.mjs';
import {Board} from '../lib/board.mjs';

function exercise(t) {
  const x=trial(),dir=mkdtempSync(join(tmpdir(),'order-review-'));
  t.after(()=>{x.db.close();rmSync(dir,{recursive:true,force:true});});
  return {...x,path:join(dir,'restore.db')};
}
test('hold incomplete delivery, recognize booked amounts, reopen after reversal and restore history',async t=>{
  const {commit,journal,db,invoice,file,deliver,settle,site,demand,path}=exercise(t);
  await commit();
  const first=journal();
  assert.equal(first.evidence.balance,100000);
  assert.equal(first.evidence.bookedProfit,null);
  assert.equal(postingTrail(first.evidence).matches,false);
  journal('record',first.token);
  assert.equal(journal('record',first.token).history.length,1);
  settle();await commit();
  assert.throws(()=>journal('record',first.token),/changed/);
  const paid=journal();
  assert.equal(paid.evidence.balance,0);
  assert.deepEqual(paid.evidence.issues,['Shipping delivery still open']);
  journal('record',paid.token);
  deliver();
  assert.throws(()=>journal(),/checkpoint/);
  await commit();
  const v=journal();
  assert.equal(v.evidence.bookedProfit,180000-110000);
  const trail=postingTrail(v.evidence);
  assert.equal(trail.matches,true);
  assert.deepEqual(trail.rows.map(r=>[r.entry,r.code,r.effect]),[[1,"4000",180000],[2,"5000",-110000]]);
  assert.equal(postingTrail({...v.evidence,bookedProfit:70001}).matches,false);
  assert.deepEqual(v.evidence.issues,[]);
  file.postings[1].cents++;
  assert.throws(()=>journal('record',v.token),/changed/);
  file.postings[1].cents--;
  const {history}=journal('record',v.token);
  assert.equal(history.length,3);
  await backup(db,path);
  const copy=new DatabaseSync(path);
  try {
    assert.deepEqual(orderHistory(copy,site,demand),history);
    copy.prepare("DELETE FROM settings WHERE key GLOB 'order:v1:*:entry:*2'").run();
    assert.throws(()=>orderHistory(copy,site,demand),/integrity/);
  } finally {copy.close();}
  invoice.payments[1].reversal=33;file.openAR=100000;
  await commit();
  const reopened=journal();
  assert.equal(reopened.evidence.bookedProfit,null);
  assert.equal(reopened.evidence.balance,100000);
  assert.equal(journal('record',reopened.token).history[2].bookedProfit,70000);
});
test('interruption rolls back the journal head and competing manager tokens cannot substitute',async t=>{
  const {db,site,board,commit,journal,snapshot,file,demand}=exercise(t);
  await commit();
  const {token}=journal();
  assert.throws(()=>board.transaction(()=>orderJournal(db,snapshot,'second',{login:'second',action:'record',token,file,demand})),/changed/);
  assert.throws(()=>board.transaction(()=>{
    orderJournal(db,snapshot,'manager',{login:'manager',action:'record',token,file,demand});
    throw Error('interrupted');
  }),/interrupted/);
  assert.equal(orderHistory(db,site,demand).length,0);
});
test('restore interrupted chunk transfer, reject wrong owner, changed content and stale version',async t=>{
  const {db,post,site,login,file,path}=exercise(t);
  const bytes=new Blob([' '.repeat(1200000),JSON.stringify(file)]);
  let first;
  await assert.rejects(transfer(bytes,0,cmd=>{
    if(cmd.index===0) first=cmd;
    if(cmd.index===3) throw Error('offline');
    return post(cmd);
  },()=>{}),/offline/);
  assert.equal(post(first).next,3);
  assert.throws(()=>post({...first,hash:'bad'}),/digest/);
  assert.throws(()=>post({action:'seal',id:first.id}),/Incomplete/);
  assert.throws(()=>upload(db,site,'other',{...first,login:'other'},0),/Refresh/);
  await backup(db,path);
  const copy=new DatabaseSync(path),board=new Board(copy);
  try {
    let count=0;
    const s=await transfer(bytes,0,cmd=>board.transaction(()=>upload(copy,site,login,{login,...cmd},0)),()=>count++);
    assert.equal(count,Math.ceil(bytes.size/32768)-3);
    const load={login,id:s.id,action:'load'};
    assert.deepEqual(upload(copy,site,login,load,0,true),file);
    assert.throws(()=>upload(copy,site,login,load,1,true),/changed/);
    copy.exec("DELETE FROM settings WHERE key GLOB 'ledger-upload:v1:*:0'");
    assert.throws(()=>upload(copy,site,login,load,0,true),/missing/);
  } finally {copy.close();}
});

import {fabricAsk} from '../public/fabric-lab.js';
import {syncFixture} from '../scripts/sync-fixture.mjs';
import {fabricSource,ledgerParts,fabricReconcile} from '../lib/fabric.mjs';
test('Ask scopes a single demand and withholds missing cost evidence',async t=>{
  const x=exercise(t);
  x.deliver();x.settle();await x.commit();
  const view={journal:x.journal().evidence};
  assert.match(fabricAsk(view,'DS-2002 booked result'),/700\.00/);
  assert.match(fabricAsk(view,'DS-2001 booked result'),/^ABSTAIN/);
  assert.match(fabricAsk(view,'DS-2002 journal payroll'),/^DENY/);
});
test('large multipart transfer reconciles all shipment lines and reversals in whole cents',async t=>{
  const x=exercise(t),source=fabricSource(syncFixture(10000));
  const rows=new Map();
  for(const [key,line] of source.lines) {
    const k=line.demand_signal;
    if(!rows.has(k)) rows.set(k,[]);
    rows.get(k).push({shipment:key.split('/')[0],line:1,units:line.qty});
  }
  const parts=[];
  let expected=0n;
  for(const [i,links] of [...rows.values()].entries()) {
    if(i%500===0) parts.push({site:source.site,currency:'USD',version:2,rows:[]});
    const totalCents=10000+i,paid=5000+i%251;
    expected+=BigInt(totalCents-paid);
    parts.at(-1).rows.push({invoice:'INV-'+(i+1),issued:'2026-01-01',due:'2026-02-01',totalCents,void:null,links,
      payments:[{id:'P-1-'+(i+1),cents:paid,reversal:null}],credits:[]});
  }
  const blob=new Blob([JSON.stringify({version:3,parts})]);
  assert.ok(blob.size>1048576);
  const post=cmd=>x.board.transaction(()=>upload(x.db,source.site,x.login,{...cmd,login:x.login},0));
  const {id}=await transfer(blob,0,post,()=>{});
  const staged=upload(x.db,source.site,x.login,{id,login:x.login,action:'load'},0,true);
  const invoices=ledgerParts(source,staged.parts);
  assert.equal(invoices.length,10000);
  const totals=list=>fabricReconcile(source,list).reduce((n,r)=>n+BigInt(r.balance),0n);
  assert.equal(totals(invoices),expected);
  staged.parts[0].rows[0].payments[0].reversal=99999;
  assert.equal(totals(ledgerParts(source,staged.parts,invoices)),expected+5000n);
  assert.throws(()=>ledgerParts(source,[...parts,parts[0]]));
});

test('posting comparison distinguishes removed lines and refuses unrelated jobs',()=>{
  const a={site:'A',demand:'DS-1',balance:100,job:{job:4,lines:[
    {entry:1,code:'4000',kind:'Revenue',cents:-230},{entry:2,code:'6000',kind:'Expense',cents:15}]}};
  const b={...a,balance:0,job:{job:4,lines:[{entry:1,code:'4000',kind:'Revenue',cents:-240}]}};
  assert.deepEqual(reviewChanges(a,b),{changed:[
    {id:'1/4000',from:230,to:240},{id:'2/6000',from:-15,to:null}],from:100,to:0});
  assert.equal(reviewChanges(a,{...b,site:'B'}),null);
  assert.equal(reviewChanges(a,{...b,job:{...b.job,job:7}}),null);
});
