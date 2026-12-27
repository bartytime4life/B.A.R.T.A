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
