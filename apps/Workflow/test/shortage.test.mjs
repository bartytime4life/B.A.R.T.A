import {executionRegister} from '../lib/execution-store.mjs';
import {financialReview} from '../lib/value-register.mjs';
import {floorExercise} from '../public/run-floor.js';
import {registerRuns} from '../lib/run-register.mjs';
import {backup,DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {reconcile} from '../lib/reconcile.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {journal} from '../scripts/shortage-bench.mjs';
import {supplierHistory} from '../lib/supplier-history.mjs';
import {shortageWatch,sampleSupplyHistory,shadowScore} from '../public/shortage.js';
import {executiveScene} from '../public/executive-model.js';
import {drillFeed} from '../public/pulse.js';
import {forecastRegister} from '../lib/forecast-register.mjs';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {siteDate} from '../lib/report.mjs';

const history=x=>supplierHistory(x,'2026-12-22',Date.parse('2026-12-22'));
test('verified history uses complete posted quantities, one case per PO, capped at twenty',()=>{
  assert.equal(history(journal(21)).profiles[0].n,20);
  const x=journal(6),r=x.events[1];
  r.record.lines[0].qty=4;
  assert.equal(history(x).excluded,1);
  const extra=structuredClone(r);extra.id='other';extra.record.lines[0].qty=6;
  x.events.push(extra);
  assert.deepEqual(history(x).profiles.map(p=>[p.n,p.late,p.days]),[[6,3,3]]);
  x.events.push({...extra,rev:2,record:{...extra.record,status:'reversed'}});
  assert.equal(history(x).profiles[0].n,5);
  x.events[3].record.due_date='2026-12-12';
  assert.equal(history(x).profiles[0].days,null);
});
test('abstain on stale, cross-site, repeated or future evidence',()=>{
  for(const mutate of [x=>x.feeds.purchasing.stale=true,x=>x.events[0].site='NE',
    x=>x.events.push(x.events[0]),x=>x.events[1].record.received_date='2026-12-23',
    x=>x.events[2].at='2027-01-01T00:00:00Z']) {
    const x=journal(6);mutate(x);assert.equal(history(x),null);
  }
});
test('validated stress preserves outages and existing notices without compounding the same delay',()=>{
  for(const i of [0,1,3]) {
    const {s,r,now}=executiveScene(i),before=structuredClone(s),h=sampleSupplyHistory(now);
    const x=shortageWatch(s,r,now,h);
    assert.equal(x.exposed,i?0:10);
    if(!i) {
      assert.deepEqual([x.baseline,x.stress,x.home,x.deficits[0].peak],[32,22,14,10]);
      assert.deepEqual(x.orders.map(o=>o.lost),[0,4,6]);
    }
    assert.deepEqual(s,before);
    h.profiles[0].latest-=181*86400000;h.profiles[1].unit='box';
    assert.equal(shortageWatch(s,r,now,h).orders,undefined);
  }
});
test('server freezes both estimates before outcomes and scores the same evidenced cases',async t=>{
  const db=openBoard(),board=new Board(db);
  t.after(()=>db.close());
  const {s:source}=executiveScene(0);
  const feed={...drillFeed(source,0,true),sample:false};
  source.sample=false;
  const site=source.workspace,start=Date.parse(source.start);
  const snapshot=journal(16);
  for(const e of snapshot.events.slice(24)) {
    e.record.lines[0].item='Wheel';
    if(e.type==='receipt') e.record.received_date='2026-12-10';
  }
  const workflow={executionBasis:'a',demo:false,today:source.asOf,site:{site,time_zone:source.zone},
    inbound:{lines:feed.inbound.lines,history:[],supplierHistory:history(snapshot)},
    feeds:{desk:{state:'verified'},shipping:{state:'verified'}},
    sales:source.orders.map(o=>({id:o.id,status:'confirmed',item:o.item,due:siteDate(source.zone,new Date(start+o.due*60000)),dispatch:{remaining:o.qty}}))};
  const run=(cmd,now=start)=>board.transaction(()=>forecastRegister(db,site,'lead',cmd,()=>({feed,workflow}),now)).history;
  const save={action:'save',source,basis:'a',login:'lead'};
  const rows=run(save),id='DS-2002',item=rows.find(x=>x.id===id);
  assert.equal(shadowScore(rows),null);
  assert.equal(item.challenger.late,4);
  const dir=mkdtempSync(join(tmpdir(),'workflow-evidence-'));
  const file=join(dir,'copy.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  await backup(db,file);
  const copy=new DatabaseSync(file,{readOnly:true});
  try {
    const frozen=forecastRegister(copy,site,'lead',null).history;
    assert.deepEqual(frozen,rows);
    const asOf=Date.parse(item.due)+86400000;
    const event=(type,key,record,at)=>({type,id:key,site,rev:1,at:new Date(at).toISOString(),
      module:type==='shipment'?'shipping':'desk',record:{id:key,...record}});
    const shipment=(key,qty,at)=>event('shipment',key,{kind:'sale',status:'delivered',shipped_date:siteDate(source.zone,new Date(at)),
      lines:[{line:1,demand_signal:id,item:item.scope.item,qty,stock_module:'desk'}]},at);
    const feedCopy={site:workflow.site,feeds:{desk:{state:'verified',types:['demand_signal']},
      shipping:{state:'verified',types:['shipment','arrival']}},events:[
      shipment('SH-1001',14,Date.parse(item.due)-60000),shipment('SH-1002',4,asOf),
      event('demand_signal',id,{kind:'sale',status:'fulfilled',item:item.scope.item,due_date:item.scope.day,
        qty:18,fulfilled_qty:18,shipments:['SH-1001','SH-1002'],returns:[]},asOf)]};
    assert.deepEqual(shadowScore(reconcile(frozen,feedCopy,asOf)),{n:1,base:4,stress:0,bias:0});
    // Reuse the same frozen order through approval, floor receipt and allocation.
    const stamp=n=>new Date(start+n*60000).toISOString();
    const decide=(login,version,action,extra={})=>board.transaction(()=>executionRegister(db,
      {site,basis:'a',people:['lead','peer'],login,demo:false,now:stamp(version+1)},
      {action,id:'REC',basis:'a',version,...extra}));
    decide('lead',0,'propose',{title:'Expedite',source:id,goal:16,projectedCents:25000,limitCents:32000,
      expires:stamp(300),tasks:[{id:'work',title:'Review',team:'Operations',owner:'lead',due:stamp(90),minutes:10,depends:[]}]});
    decide('peer',1,'approve');decide('lead',2,'complete',{task:'work',evidence:'reviewed'});
    decide('peer',3,'verify',{task:'work',evidence:'confirmed'});
    decide('lead',4,'close',{actualUnits:null,actualCents:30000,evidence:'Approved freight expense'});
    const events=floorExercise(),plan=events[0].fields;
    Object.assign(plan,{demand:id,units:18});
    events[8].fields.good=12;events.at(-1).fields.units=18;
    const delta=start-events[0].at;events[1].fields.until+=delta;
    for(const [version,e] of events.entries()) board.transaction(()=>registerRuns(db,site,'lead',[{...plan,status:'confirmed'}],
      {...e,login:'lead',site,version},e.at+delta));
    const view={productionRuns:registerRuns(db,site,'lead',[]).runs,economics:{asOf:siteDate(source.zone,new Date(asOf)),
      results:[{job:17,demand:id,sale:plan.sale,profit:43000,cost:142000,revenue:185000,balance:0,invoices:['INV-73'],gaps:[],
        lines:[{entry:74,code:'5000',kind:'Expense',cents:112000},{entry:75,code:'6200',kind:'Expense',cents:30000}]}]}};
    feedCopy.site.currency='USD';
    const review=cmd=>board.transaction(()=>financialReview(db,feedCopy,'lead',view,cmd,asOf));
    const [eligible]=review().rows;
    const [saved]=review({order:id,decision:'REC',previous:'',token:eligible.token,reason:'freight reference',postings:['75/6200']}).history;
    assert.deepEqual([saved.actual,saved.profit,saved.reportedCost-saved.projected],[4,43000,5000]);
  } finally {copy.close();}

  workflow.inbound.supplierHistory.profiles[0].days=0;
  assert.deepEqual(run(save),rows);
  const observe={action:'observe',id,onTime:15,login:'lead',evidence:'Shipping fixture'};
  assert.throws(()=>run(observe),/due/);
  const observed=run(observe,Date.parse(item.due)+1);
  assert.deepEqual(shadowScore(observed),{n:1,base:3,stress:1,bias:1});
  assert.deepEqual(observed.find(x=>x.id===id).challenger,item.challenger);
  assert.throws(()=>run(observe,Date.parse(item.due)+2),/duplicate/);
  db.prepare('UPDATE settings SET value=? WHERE key=?').run(JSON.stringify({...observed.find(x=>x.id===id),actual:0}),'forecast:v1:'+id);
  assert.throws(()=>run(null),/integrity/);
});
