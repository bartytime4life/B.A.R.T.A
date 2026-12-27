import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backup,DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {demoSnapshot} from '../lib/demo.mjs';
import {fabric,fabricHistory} from '../lib/fabric.mjs';
import {historyLedger} from '../lib/history-ledger.mjs';
import {fabricLab,fabricAsk} from '../public/fabric-lab.js';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';

function fixture(t) {
  const db=openBoard(),board=new Board(db),s=demoSnapshot();
  t.after(()=>db.close());
  const file={site:s.site.site,version:1,currency:'USD',rows:[{sale:'SO-31',invoice:'INV-1',demand:'DS-2002',
    units:10,totalCents:120000,payments:[{id:'PAY-1',cents:50000}]}]};
  function run(action,extra={}) {
    return board.transaction(()=>fabric(db,s,'lead',action?{action,login:'lead',version:fabric(db,s,'lead').version,...extra}:null));
  }
  function stage() {
    const {token}=run('preview',{file});return run('stage',{file,token});
  }
  return {db,s,file,run,stage};
}
test('trace confirmed order through material, PO, receipt, shipment, invoice, partial payment and final collection',t=>{
  const {s,file,run,stage,db}=fixture(t);
  const row=v=>v.orders.find(r=>r.id==='DS-2002');
  const d=row(run());
  assert.deepEqual([d.mr,d.po,d.received,d.shipped,d.fulfilled,d.balance],[['MR-1002'],['PO-4002'],['GR-6002'],10,6,null]);
  Object.assign(s.events.filter(e=>e.id===d.id).at(-1).record,{qty:10,fulfilled_qty:10,shipments:['SH-8001','SH-8002'],status:'fulfilled'});
  s.events.find(e=>e.id==='SH-8003').record.status='cancelled';
  const original=structuredClone(s);
  stage();assert.equal(row(run()).balance,null);
  const partial=run('advance');assert.equal(row(partial).balance,70000);
  assert.equal(row(partial).state,'Review');
  file.rows[0].payments.push({id:'PAY-2',cents:70000});
  stage();const final=run('advance');
  assert.equal(row(final).balance,0);
  assert.equal(row(final).state,'Matched quantities and payment');
  assert.equal(final.pending,0);assert.ok(final.current);
  assert.deepEqual(s,original);
  assert.throws(()=>run('advance'),/No reviewed/);
  file.rows[0].sale='SO-other';
  assert.throws(()=>run('preview',{file}),/preserved/);
  const h=historyLedger(db,s.site.site,'lead',{action:'preview',login:'lead'});
  assert.equal(h.count,4);
});
test('pause, interruption, restored checkpoint, retries, missed revision and conflict',async t=>{
  const {db,s,run,stage}=fixture(t);
  const seed=s.events.find(x=>x.type==='shipment');
  for(let i=0;i<120;i++) {
    const id='SH-'+(9000+i);
    s.events.push({...seed,id,rev:1,record:{...seed.record,id,status:'cancelled'}});
  }
  const total=stage().queue.total;
  const part=run('advance');assert.equal(part.queue.remaining,total-100);
  run('pause');assert.throws(()=>run('advance'),/Paused/);
  const dir=mkdtempSync(join(tmpdir(),'fabric-')),path=join(dir,'copy.db');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  await backup(db,path);
  const copy=new DatabaseSync(path);
  try {
    const state=fabric(copy,s,'lead');assert.ok(state.paused);assert.equal(state.pending,total-100);
    assert.equal(fabricHistory(copy,s.site.site).length,3);
  } finally {copy.close();}
  run('resume');
  assert.throws(()=>run('advance',{version:1}),/checkpoint/);
  run('advance');assert.equal(run().duplicates,total);
  seed.record.status='cancelled';
  assert.ok(run().blocked.length);assert.equal(run().current,false);
  s.events.at(-1).rev=3;
  assert.throws(()=>run(),/revision/);
});
test('stale preview, changed sources, schema, site and duplicate identities fail closed',t=>{
  const {file,s,run,stage}=fixture(t);
  assert.throws(()=>run('preview',{login:'other'}),/session/);
  for(const change of [{site:'wrong'},{version:2},{currency:'EUR'},{rows:[...file.rows,...file.rows]},{personal:'x'}])
    assert.throws(()=>run('preview',{file:{...file,...change}}));
  const {token}=run('preview',{file});
  file.rows[0].payments[0].cents++;
  assert.throws(()=>run('stage',{token,file}),/changed/);
  stage();s.feeds.shipping.state='missing';
  assert.throws(()=>run('advance'),/changed/);
  run('discard');assert.equal(run().queue,null);
  assert.ok(run().orders.every(o=>o.balance===null));
});
test('offline replay, duplicate, conflict review, evidence questions',()=>{
  const v=fabricLab(200);
  assert.equal(v.orders[0].balance,0);
  assert.ok(fabricLab(200,'HUT').pending>0);
  assert.equal(fabricLab(200,'',true).accepted,0);
  assert.equal(fabricLab(200,'',false,'Duplicate').duplicates,1);
  for(const fault of ['Conflict','Older client']) {
    assert.equal(fabricLab(200,'',false,fault).blocked.length,1);
    assert.equal(fabricLab(200,'',false,fault,true).accepted,v.accepted);
  }
  assert.match(fabricAsk(v,'DS-7001'),/Payment reconciled/);
  assert.match(fabricAsk(v,'salary'),/DENY/);
});
test('mapping reversals require reasons, preserve history and invalidate the checkpoint',t=>{
  const {file,stage,run,s,db}=fixture(t);
  stage();run('advance');
  file.rows[0].payments.push({id:'PAY-2',cents:70000});stage();run('advance');
  assert.throws(()=>run('undo',{reason:''}),/reason/);
  const prior=run('undo',{reason:'Check second receipt'});
  assert.equal(prior.current,false);
  assert.equal(prior.orders.find(d=>d.id==='DS-2002').balance,70000);
  assert.equal(run('undo',{reason:'Incorrect sale reference'}).canUndo,false);
  assert.equal(fabricHistory(db,s.site.site).at(-1).action,'undo');
  assert.equal(db.prepare("SELECT count(*) n FROM settings WHERE key GLOB 'fabric:v1:mapping:*'").get().n,2);
});

import {collectionSchedule} from '../public/fabric-view.js';

function ledgerFile(site) {
  const row=(n,shipment,units)=>({invoice:'INV-'+n,issued:'2026-12-15',due:'2026-12-30',void:null,
    totalCents:units*100,links:[{shipment,line:1,units}],payments:[{id:'P-3-'+n,cents:units*100,reversal:null}],credits:[]});
  return {version:2,currency:'USD',site,rows:[row(1,'SH-8001',6),row(2,'SH-8002',4)]};
}
test('Ledger split invoices and shared payment survive replay, credit, refund and reversal',t=>{
  const {s,run}=fixture(t),file=ledgerFile(s.site.site);
  const order=v=>v.orders.find(d=>d.id==='DS-2002');
  const apply=()=>{
    const {token}=run('preview',{file});
    run('stage',{file,token});return order(run('advance'));
  };
  const [a,b]=file.rows;
  b.payments[0].cents=200;
  assert.equal(apply().balance,200);
  b.payments.push({id:'P-4-2',cents:200,reversal:null});
  a.credits.push({id:'C-5',cents:150,refund:150,refundEntry:6});
  assert.equal(apply().balance,0);
  assert.equal(run('preview',{file}).changed,false);
  b.payments[1].reversal=7;
  assert.equal(apply().balance,200);
  b.payments[1].reversal=null;
  assert.throws(()=>run('preview',{file}),/Earlier/);
  file.rows.pop();
  assert.throws(()=>run('preview',{file}),/Earlier/);
  assert.equal(order(run()).balance,200);
});
test('Ledger rejects quantity overlap, wrong site, false refunds, IDs and duplicates',t=>{
  const {s,run}=fixture(t);
  for(const corrupt of [f=>f.site='other',f=>f.rows.push(f.rows[0]),f=>f.rows[0].links[0].units++,
    f=>f.rows[0].payments[0].id='vendor',f=>f.rows[0].credits.push({id:'C-5',cents:1,refund:5,refundEntry:6}),
    f=>f.rows[0].due='2026-02-30',f=>f.rows[0].payments[0].cents=0.01,f=>f.rows[0].void=3]) {
    const file=ledgerFile(s.site.site);corrupt(file);
    assert.throws(()=>run('preview',{file}));
  }
});
test('13-week schedule isolates past due and moves delayed receipts beyond day 90',()=>{
  const rows=['2025-12-31','2026-01-01','2026-04-01','2026-04-02'].map((due,i)=>({due,balance:i+1}));
  const a=collectionSchedule(rows,'2026-01-01');
  assert.deepEqual([a.overdue,a.weeks[0],a.weeks[12],a.later],[1,2,3,4]);
  const b=collectionSchedule(rows,'2026-01-01',30);
  assert.deepEqual([b.overdue,b.weeks[4],b.later],[1,2,7]);
});
test('supplier quantities remain separate from customer cash',t=>{
  const {run}=fixture(t);
  const v=run(),x=v.payableLines.find(r=>r.po==='PO-4002');
  assert.deepEqual([x.qty,x.receipts,x.billed,x.excess],[48,36,42,6]);
  assert.equal(v.orders.find(r=>r.id==='DS-2002').balance,null);
});

import {projectBookCash} from '../public/fabric-view.js';
test('costs are read only, job-scoped and gated by reviewed receipt evidence',t=>{
  const {run,s}=fixture(t),ar=ledgerFile(s.site.site);
  const file={version:1,asOf:'2026-12-16',opening:10000,bills:[],openAR:0,unassignedMagnitude:0,ar,
    batches:[{job:1,invoices:['INV-1','INV-2']}],
    postings:[{job:1,entry:1,code:'4000',kind:'Revenue',cents:-600},
      {job:1,entry:2,code:'4000',kind:'Revenue',cents:-400}]};
  const read=()=>run('economics',{file}).economics.results[0];
  assert.throws(read,/checkpoint/);
  run('stage',{file:ar,token:run('preview',{file:ar}).token});run('advance');
  const before=run();
  assert.equal(read().profit,null);
  file.postings.push({job:1,entry:4,code:'5000',kind:'Expense',cents:701});
  assert.equal(read().profit,299);
  assert.deepEqual(before,run());
  file.postings.push(file.postings.at(-1));
  assert.throws(read,/job links/);
  file.postings.pop();
  ar.rows[0].payments[0].cents--;
  assert.throws(read);
});
test('reserve stress excludes late AR, pays overdue obligations first and preserves source',()=>{
  const e={opening:100,asOf:'2026-12-31',results:[],
    bills:[{id:'B-1',due:'2026-12-15',cents:130}],
    receipts:[{id:'X',due:'2026-12-29',cents:555},{id:'Y',due:'2026-12-31',cents:60}]};
  const before=structuredClone(e);
  const a=projectBookCash(e,0,0,7);
  assert.deepEqual([a.low,a.close,a.breach,a.late],[-30,30,'2026-12-31',555]);
  assert.equal(projectBookCash(e,30,0,30).close,-30);
  assert.equal(projectBookCash(e,30,0,31).close,30);
  assert.deepEqual(e,before);
});

import {jobScenario} from '../public/fabric-view.js';
test('conserve a penny across three jobs with deterministic ties and a single setup cost',()=>{
  const rows=[3,2,1].map(job=>({job,cost:105,profit:20}));
  const a=jobScenario(rows,1,10,10);
  assert.deepEqual(a.jobs.map(j=>j.overhead),[1,0,0]);
  assert.equal(a.net,23);
  assert.equal(a.result,82);
  assert.deepEqual(jobScenario(rows.reverse(),1,10,10),a);
  assert.equal(jobScenario([{cost:0,profit:null}],1,10,10),null);
});
