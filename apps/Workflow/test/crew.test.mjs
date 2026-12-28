import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {registerRuns} from '../lib/run-register.mjs';
import {allocateCrew,splitCents} from '../lib/crew-pay.mjs';
import {runCostCheck} from '../public/run-events.js';

const now=Date.UTC(2026,11,22,8);
function example(t) {
  const dir=mkdtempSync(join(tmpdir(),'workflow-team-')),path=join(dir,'policy.json'),training=join(dir,'training.db');
  const db=openBoard(),board=new Board(db),tr=new DatabaseSync(training);
  const handles=[db,tr];
  t.after(()=>{for(const handle of handles) handle.close();rmSync(dir,{recursive:true,force:true});});
  tr.exec(`CREATE TABLE draft_workspace(id,value);INSERT INTO draft_workspace VALUES(1,'test');
    CREATE TABLE people(id,role);INSERT INTO people VALUES(1,'operator'),(2,'operator'),(3,'operator');
    CREATE TABLE requirements(role,course);
    CREATE TABLE courses(id);INSERT INTO courses VALUES(7);
    CREATE TABLE assignments(id,person,course,passed,due);
    INSERT INTO assignments VALUES(1,1,7,'2026-12-01','2026-12-22'),(2,2,7,'2026-12-02',NULL),(3,3,7,'2026-12-02',NULL);
    CREATE TABLE plan(assignment,ended);CREATE TABLE archive(kind,id);`);
  const station=n=>({operator:'OP-'+n,person:n,asset:'M-'+n,skill:'PRESS',courses:[7],available:true,restricted:false,maintenanceReleased:true});
  const slot={demand:'DS-1',sale:'SO-1000-abc01234',units:4,facility:'A',review:'OK-1',released:true,
    start:new Date(now).toISOString(),end:new Date(now+36000000).toISOString(),stations:[station(1),station(2)],
    lot:{sku:'KIT',id:'LOT-1',opening:16,reserve:10,perUnit:2,available:true}};
  const slots=[slot,{...slot,demand:'DS-2',stations:[station(3),station(2)]}];
  const handoffs=[];
  let resources,pulse;
  const save=()=>writeFileSync(path,JSON.stringify({version:1,site:'demo',zone:'UTC',workspace:'test',training,slots,resources,handoffs}));
  save();
  const orders=slots.map(x=>({...x,status:'confirmed'}));
  let seq=0;
  const read=()=>registerRuns(db,'demo','manager',orders,null,now,path);
  function send(action,fields={},n=1,at=now,cmd=null) {
    const input=cmd??{id:'R-'+n,site:'demo',login:'manager',version:read().version,key:'K-'+(++seq),reason:'test',fields,action};
    return board.transaction(()=>registerRuns(db,'demo','manager',orders,input,at,path,pulse));
  }
  const preview=n=>send('previewCrew',{demand:'DS-'+n,sale:slot.sale,units:4},n).preview;
  const plan=n=>send('plan',{job:n,demand:'DS-'+n,sale:slot.sale,units:4,approval:preview(n).fingerprint},n);
  function begin() {plan(1);send('clear',{clearance:'review',until:now+36000000});send('start');}
  return {dir,handles,handoffs,configure:(a,b)=>{resources=a;pulse=b;save();},db,tr,read,send,plan,preview,slots,save,begin};
}
test('qualified crew, reserve, consume, hold and receive with repeat-safe cost evidence',t=>{
  const {begin,read,send}=example(t);begin();
  const cmd={action:'output',id:'R-1',key:'count',version:3,site:'demo',login:'manager',reason:'count',
    fields:{good:4,scrap:1,reworked:1,wh:400}};
  for(let k=0;k<2;k++) send('',{},1,now+3600000,cmd);
  const finish=(a,f)=>send(a,f,1,now+3600000);
  finish('inspect',{});finish('hold',{ref:'Q-1'});
  assert.throws(()=>finish('receive',{ref:'FG',lot:'L',units:4}));
  finish('recheck',{ref:'Q-2'});finish('pass',{ref:'Q-3'});finish('receive',{ref:'FG',lot:'L',units:4});
  const r=read().runs[0];
  assert.deepEqual([r.consumed,r.materials.length,r.finished.units,r.crew.team.length],[10,1,4,2]);
  const card={id:r.id,good:4,scrap:1,reworked:1,rows:[
    {kind:'material',ref:'USE-4',data:{sku:'KIT',delta:-10}},
    {kind:'equipment',data:{asset:'M-1',minutes:60}},{kind:'equipment',data:{asset:'M-2',minutes:60}},
    {kind:'energy',data:{wh:400}},{kind:'labor',data:{hours:200}}]};
  assert.deepEqual(runCostCheck(r,card,r),[]);
  card.rows[1].data.minutes=120;assert.equal(runCostCheck(r,card,r).length,1);
  assert.ok(!JSON.stringify(read()).includes('person'));
});
test('secondary station and lot conflicts rollback and cancellation releases reservations',t=>{
  const {slots,save,send,plan,preview}=example(t);plan(1);
  assert.throws(()=>preview(2),/overlap/);
  assert.throws(()=>plan(2),/overlap/);
  slots[1].stations.pop();save();
  assert.throws(()=>preview(2),/Insufficient/);
  assert.throws(()=>plan(2),/Insufficient/);
  send('cancel');assert.equal(plan(2).runs.length,2);
});
test('revocation after start blocks output and still permits pause',t=>{
  const {begin,send,tr,read}=example(t);begin();
  assert.throws(()=>send('output',{good:4,scrap:2,reworked:0,wh:10}),/reserved/);
  tr.exec("INSERT INTO archive VALUES('person',2)");
  assert.throws(()=>send('output',{good:1,scrap:0,reworked:0,wh:10}),/pass/);
  send('pause');assert.equal(read().runs[0].consumed,0);
});
test('shift expiration, role course, withdrawn and stale preview fail closed',t=>{
  const {slots,save,send,preview,tr}=example(t);
  const approval=preview(1).fingerprint;
  slots[0].end='2026-12-23T01:00:00Z';save();
  assert.throws(()=>preview(1),/expires/);
  tr.exec("UPDATE assignments SET due=NULL");
  assert.throws(()=>send('plan',{demand:'DS-1',sale:slots[0].sale,units:4,approval}),/Preview/);
  tr.exec("INSERT INTO requirements VALUES('operator',9)");
  assert.throws(()=>preview(1),/pass/);
  tr.exec("DELETE FROM requirements; INSERT INTO plan VALUES(1,'2026-12-02')");
  assert.throws(()=>preview(1),/pass/);
});
test('exact split by registered hours with cent residuals and approved payroll only',t=>{
  const pay=new DatabaseSync(':memory:');t.after(()=>pay.close());
  pay.exec('CREATE TABLE runs(id,kind,status,payday,start,end,result,reverses)');
  const person={employee:10,gross:200000,hours:4000,employerSs:7,employerMedicare:0,futa:0,suta:0};
  pay.prepare("INSERT INTO runs VALUES(1,'regular','approved','2026-12-23','2026-12-18','2026-12-22',?,NULL)").run(JSON.stringify([person]));
  const plan={site:'demo',asOf:'2026-12-24',zone:'UTC',runs:[]},register={site:'demo',runs:[]};
  for(const [i,h] of [20,12,8].entries()) {
    const start=now-(3-i)*86400000;
    const row={id:'R'+i,job:i+1,demand:'DS-'+i};
    plan.runs.push({...row,rows:[{kind:'labor',data:{run:1,crew:[{employee:10,operator:'OP1',benefits:1}]}}]});
    register.runs.push({...row,state:'Complete',crew:{team:[{operator:'OP1'}]},intervals:[{start,end:start+h*3600000}]});
  }
  const run=()=>[...allocateCrew(plan,pay,register,()=>{}).values()];
  assert.deepEqual(run().map(x=>x.gross),[100000,60000,40000]);
  assert.equal(run().reduce((a,b)=>a+b.employerSs+b.benefits,0),8);
  assert.deepEqual([...splitCents(1,[{id:'b',hours:1},{id:'a',hours:1}])],[['a',1],['b',0]]);
  register.runs[0].intervals[0].end-=3600000;
  assert.throws(run);
  register.runs[0].intervals[0].end+=3600000;
  pay.exec("UPDATE runs SET status='draft'");assert.throws(run);
});

import {crewScenario} from '../public/run-floor.js';
import {sampleNetwork} from '../public/twin-sample.js';

test('remaining queue reserves crew and stock once and rejects maintenance conflicts',()=>{
  const s=sampleNetwork();
  s.sample=false;s.lots[0].reserved=0;
  const start=Date.parse(s.start)+300*60000;
  const r={facility:'SLN',demand:'DS-99',state:'Ready',crew:{start,end:start+180*60000,
    stock:{sku:'Frame',lot:'SLN-Frame',opening:15,reserve:14},
    team:[{operator:'E101',asset:'SLN-A',skill:'Assembly'}]}};
  const compare=()=>crewScenario(s,{site:s.workspace,runs:[r]});
  const {before,after}=compare();
  assert.notDeepEqual(before.jobs,after.jobs);
  assert.equal(after.lots.find(l=>l.id==='SLN-Frame').reserved,14);
  assert.equal(s.lots[0].reserved,0);
  assert.deepEqual(s.people[0].reserved,[]);
  s.machines[0].down.push([310,320]);
  assert.throws(compare,/calendars/);
  r.demand=s.orders[0].id;
  assert.throws(compare,/assigned demand/);
});

import {maintenanceReader} from '../lib/pulse.mjs';
for(const relief of [false,true]) test('physical issue after outage with '+(relief?'replacement shift':'renewed clearance'),t=>{
  const {dir,handles,handoffs,tr,configure,slots,send,preview,begin,read,save}=example(t);
  const purchasing=join(dir,'stock.db'),path=join(dir,'maintenance.db');
  const stock=new DatabaseSync(purchasing),plant=new DatabaseSync(path);
  handles.push(stock,plant);
  stock.exec('CREATE TABLE workspace(id,revision,data)');
  plant.exec('CREATE TABLE desk(id,rev,data)');
  const availability=[],assets=[{id:'A1',unavailable:false},{id:'A2',unavailable:false},{id:'A3',unavailable:false}];
  const transition=(i,down,at)=>{
    assets[i].unavailable=down;
    availability.push({seq:availability.length+1,v:1,at,asset:assets[i].id,down});
    plant.exec('DELETE FROM desk');
    plant.prepare('INSERT INTO desk VALUES(1,?,?)').run(availability.length,JSON.stringify({site:'plant',availability,assets}));
  };
  const bin='A/B',batch={id:'TRC-1',lot:'LOT-1',hold:false,bins:{[bin]:16}};
  Object.assign(slots[0].lot,{bin,trace:batch.id,unit:'each'});
  const resources={purchasing,revision:1,through:4,reviewedAt:new Date(now).toISOString()};
  const publish=(qty,movements=[])=>{
    batch.bins[bin]=qty;
    stock.exec('DELETE FROM workspace');
    stock.prepare('INSERT INTO workspace VALUES(1,?,?)').run(resources.revision,JSON.stringify({
      warehouses:[{code:'A',bins:[{code:'B',available:true}]}],movements,
      inventory:[{id:'KIT',tracking:'Lot',unit:'each',lots:[batch],balances:{[bin]:qty},onHand:qty}]}));
  };
  for(const i of [0,1]) {transition(i,true,now-100);transition(i,false,now-100);}
  configure(resources,maintenanceReader(JSON.stringify({path,site:'demo',source:'plant',assets:{A1:'M-1',A2:'M-2',A3:'M-3'}}),'demo'));
  publish(15);assert.throws(()=>preview(1),/Reconcile/);
  batch.hold=true;publish(16);assert.throws(()=>preview(1),/held/);
  batch.hold=false;publish(16);begin();
  const earlier=[];
  if(relief) send('output',{good:2,scrap:0,reworked:0,wh:500},1,now+30000);
  transition(1,true,now+60000);
  const output={good:relief?2:4,scrap:1,reworked:0,wh:1000};
  assert.throws(()=>send('output',output,1,now+62000),/Maintenance/);
  transition(1,false,now+120000);
  resources.through=6;resources.reviewedAt=new Date(now+120000).toISOString();save();
  assert.throws(()=>send('output',output,1,now+120000),/Outage/);
  send('pause',{},1,now+120000);
  assert.equal(read().runs[0].intervals[0].end,now+60000);
  assert.throws(()=>send('start',{},1,now+120000),/Renew clearance/);
  if(relief) {
    transition(2,true,now+120000);transition(2,false,now+120000);
    resources.through=8;
    const next={...slots[0],review:'NEXT',after:'OK-1',start:new Date(now+120000).toISOString(),
      stations:[slots[0].stations[0],slots[1].stations[0]]};
    handoffs.push(next);save();
    const review=()=>send('previewHandoff',{},1,now+120000).preview;
    assert.throws(review,/Reconcile/);
    earlier.push({sku:'KIT',trace:batch.id,bin,lot:batch.lot,issued:true,job:'USE-4',cost:{fifo:-200,average:-180},
      delta:-4,time:new Date(now+31000).toISOString()});
    resources.revision++;publish(12,earlier);save();
    const approval=review().fingerprint;
    tr.exec('UPDATE assignments SET passed=NULL WHERE person=3');
    assert.throws(()=>send('handoff',{approval},1,now+120000),/pass/);
    tr.exec("UPDATE assignments SET passed='2026-12-02' WHERE person=3");
    next.start=new Date(now+119000).toISOString();save();
    assert.throws(()=>send('handoff',{approval},1,now+120000),/Preview/);
    const cmd={id:'R-1',site:'demo',login:'manager',version:read().version,key:'transfer',reason:'replacement',
      fields:{approval:review().fingerprint},action:'handoff'};
    for(let i=0;i<2;i++) send('',{},1,now+120000,cmd);
    assert.equal(read().runs[0].state,'Planned');
    assert.throws(()=>send('start',{},1,now+120000),/clearance/);
  }
  send('clear',{until:now+36000000,clearance:'OK'},1,now+120000);
  send('start',{},1,now+120000);
  assert.throws(()=>send('output',output,1,now+1200000),/15-minute/);
  send('output',output,1,now+180000);
  const issue={sku:'KIT',trace:batch.id,bin,lot:batch.lot,issued:true,job:relief?'USE-9':'USE-7',cost:{fifo:-500,average:-480},delta:relief?-6:-10,time:new Date(now+180001).toISOString()};
  assert.throws(()=>send('inspect',{},1,now+190000),/Reconcile/);
  resources.revision++;publish(6,[...earlier,issue]);
  assert.throws(()=>send('inspect',{},1,now+190000),/Purchasing changed/);
  resources.reviewedAt=new Date(now+190000).toISOString();save();
  publish(6,[...earlier,issue,issue]);assert.throws(()=>send('inspect',{},1,now+190000),/Reconcile/);
  publish(6,[...earlier,issue]);
  send('inspect',{},1,now+190000);
  send('pass',{ref:'QA'},1,now+190000);
  send('receive',{ref:'FG',lot:'FIN',units:4},1,now+190000);
  assert.equal(read().runs[0].state,'Complete');
  if(relief) {
    const r=read().runs[0];
    assert.deepEqual([r.good,r.scrap,r.consumed,r.wh,r.materials.length],[4,1,10,1500,2]);
    assert.deepEqual(r.intervals.map(x=>x.team[1].operator),['OP-2','OP-3']);
    const rows=[...r.materials.map(m=>({ref:m.ref,kind:'material',data:{sku:'KIT',delta:-m.units}})),
      ...[2,1,1].map((minutes,i)=>({kind:'equipment',data:{asset:'M-'+(i+1),minutes}})),
      {kind:'energy',data:{wh:1500}},{kind:'labor',data:{hours:8}}];
    const gaps=()=>runCostCheck(r,{...r,rows},r);
    assert.deepEqual(gaps(),[]);
    rows[3].data.minutes++;assert.match(gaps()[0],/machine/);
  }
  assert.equal(read().runs[0].logs.find(l=>l.action==='inspect').resources.matched,10);
});

test('each operator gets only their own intervals when a station changes hands',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec('CREATE TABLE runs(id,kind,status,payday,start,end,result,reverses)');
  const crew=['A','B','C'].map((operator,i)=>({operator,employee:i+1,benefits:0}));
  const pay=[300,100,200].map((hours,i)=>({employee:i+1,hours,gross:hours*20,employerSs:0,employerMedicare:0,futa:0,suta:0}));
  db.prepare("INSERT INTO runs VALUES(1,'regular','paid','2026-12-23','2026-12-18','2026-12-22',?,NULL)").run(JSON.stringify(pay));
  const row={id:'R',job:1,demand:'DS-1',rows:[{kind:'labor',data:{run:1,crew}}]};
  const work={...row,state:'Complete',crew:{team:[crew[0],crew[2]]},intervals:[
    {start:now,end:now+3600000,team:crew.slice(0,2)},
    {start:now+7200000,end:now+14400000,team:[crew[0],crew[2]]}]};
  const run=()=>allocateCrew({site:'test',asOf:'2026-12-24',zone:'UTC',runs:[row]},db,{site:'test',runs:[work]},()=>{}).get('R');
  assert.equal(run().hours,600);assert.equal(run().gross,12000);
  crew.splice(1,1);assert.throws(run);
});
