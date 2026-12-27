import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sampleNetwork } from '../public/twin-sample.js';
import { drillFeed, projectPulse, replayEvents } from '../public/pulse.js';
import { maintenanceReader } from '../lib/pulse.mjs';

function drill() {
  const s=sampleNetwork();
  s.machines[0].down=[];
  return s;
}
test('outage, cross-site recovery, direct and displaced orders, return and deterministic replay',()=>{
  const s=drill(),feed=drillFeed(s,1),before=structuredClone(s);
  const r=projectPulse(s,feed,null,125);
  assert.deepEqual([r.base.onTime,r.hold,r.home.onTime,r.plan.onTime,r.exposure],[32,18,0,16,'2000']);
  assert.deepEqual(r.orders.map(o=>[o.blocked,o.onTime]),[[4,8],[10,8],[0,0]]);
  assert.ok(r.orders[0].lots.includes('SLN-Frame') && r.orders[0].people.includes('E101'));
  assert.ok(r.plan.jobs.every(j=>j.steps.every(x=>x.machine!=='SLN-A')));
  assert.deepEqual(projectPulse(s,feed,null,125),r);
  const restored=projectPulse(s,drillFeed(s,2));
  assert.deepEqual(restored.windows,[{machine:'SLN-A',left:0,right:60}]);
  assert.equal(restored.plan.onTime,32);
  assert.equal(restored.exposure,null);
  assert.deepEqual(s,before);
  assert.throws(()=>projectPulse(s,feed,null,-1));
  assert.throws(()=>projectPulse(s,{...feed,sample:false}));
  assert.throws(()=>projectPulse(s,{...feed,assets:{'HP-01':'unknown'}}));
});
test('retry, disorder, gaps, conflict, clock skew, missing end and overlapping disruptions',()=>{
  const s=drill(),f=drillFeed(s,2),[a,b]=f.events;
  assert.deepEqual(replayEvents([b,a,b],2,b.at),[a,b]);
  for(const rows of [[b],[a],[a,{...a,down:false},b],[a,{...b,down:true}],[a,{...b,v:2}],
    [a,{...b,at:a.at-1}],[a,{...b,at:b.at+1}],[a,{...b,seq:3}]])
    assert.throws(()=>replayEvents(rows,2,b.at));
  const down=drillFeed(s,1);
  down.events.push({...a,asset:'QC',seq:2});down.through=2;down.assets.QC='SLN-Q';
  assert.equal(projectPulse(s,down).hold,18);
  s.machines[0].down=[[0,100]];
  assert.deepEqual(projectPulse(s,f).plan,projectPulse(s,drillFeed(s,0)).plan);
});
const model=new URL('../../Maintenance/model.mjs',import.meta.url);
test('Maintenance owner → local desk → read-only manager projection → future schedule → restoration',
  {skip:!existsSync(model)},async t=>{
    const {sample,apply}=await import(model);
    const dir=mkdtempSync(join(tmpdir(),'pulse-')),path=join(dir,'desk.sqlite');
    const db=new DatabaseSync(path);
    t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
    db.exec('CREATE TABLE desk (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)');
    const s=drill(),desk=sample(s.asOf);
    s.sample=false;
    s.start=new Date(Math.ceil(Date.now()/60000)*60000+86400000).toISOString();
    s.asOf=new Date().toISOString().slice(0,10);
    const config={path,site:s.workspace,source:desk.site,assets:{'HP-01':'SLN-A'}};
    const reader=(patch={})=>maintenanceReader(JSON.stringify({...config,...patch}),s.workspace);
    const read=reader();
    const save=rev=>db.prepare('REPLACE INTO desk VALUES(1,?,?)').run(rev,JSON.stringify(desk));
    const report=down=>apply(desk,{action:'availability',asset:'HP-01',down},'private-operator',s.asOf);
    save(1);assert.throws(()=>read());
    report(true);save(2);
    const feed=read();
    assert.doesNotMatch(JSON.stringify(feed),/private-operator|WO-0001|sqlite/);
    assert.equal(projectPulse(s,feed).plan.onTime,16);
    assert.equal(db.prepare('SELECT rev FROM desk').get().rev,2);
    for(const patch of [{site:'wrong'},{source:'wrong'},{assets:{X:'SLN-A'}}]) assert.throws(()=>reader(patch)());
    report(false);save(3);
    assert.equal(projectPulse(s,read()).plan.onTime,32);
    assert.throws(()=>projectPulse(s,{...feed,now:Date.parse(s.start)+1}));
    save(2);assert.throws(()=>read());
    desk.availability=[];save(4);assert.throws(()=>read());
  });

import { openLines, notices } from '../lib/supply.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { compareDispatch } from '../public/pulse.js';

test('same dispatch comparison before, during and after disruption',()=>{
  const s=drill(),base=compareDispatch(s);
  assert.deepEqual([base.earliest,base.balanced,base.onTime],[28,32,32]);
  assert.equal(projectPulse(s,drillFeed(s,2)).plan.onTime,32);
  s.sites.reverse();s.machines.reverse();s.orders.reverse();
  assert.deepEqual(compareDispatch(s).jobs,base.jobs);
});

test('supplier slip blocks original consumption once, preserves stock and shows compounded harm',()=>{
  const s=drill(),feed=drillFeed(s,0,true);
  const r=projectPulse(s,feed,null,125);
  assert.deepEqual([r.base.onTime,r.hold,r.plan.onTime,r.exposure],[32,22,22,'1250']);
  assert.equal(r.changes[0].short,10);
  assert.ok(r.changes[0].machines.includes('HUT-A'));
  assert.ok(r.plan.jobs.every(j=>!j.draws.some(x=>x.lot==='L-51')));
  assert.equal(s.lots.find(x=>x.id==='L-51').at,120);
  const both=projectPulse(s,drillFeed(s,1,true));
  assert.deepEqual([both.hold,both.plan.onTime],[8,8]);
  const overlap=drillFeed(s,1,true);
  overlap.assets['HP-01']='HUT-A';
  const a=projectPulse(s,overlap);
  assert.equal(a.hold,16);
  assert.equal(a.orders.reduce((n,o)=>n+o.blocked,0),16);
  for(const patch of [{item:'bad'},{remaining:9},{rev:2},{unit:'kg'},{vendor:'wrong'}]) {
    const broken=structuredClone(feed);
    Object.assign(broken.inbound.lines[0],patch);
    assert.throws(()=>projectPulse(s,broken),/Reconcile/);
  }
  feed.inbound.history.push({...feed.inbound.history[0],seq:2,eta:null});
  assert.equal(projectPulse(s,feed).plan.onTime,32);
});

test('Purchasing ownership, partial receipt, duplicate, concurrent edit and correction',t=>{
  const snapshot=demoSnapshot();
  snapshot.feeds={purchasing:{state:'verified'}};
  const lines=openLines(snapshot);
  const row=lines.find(l=>l.po==='PO-4002');
  assert.equal(row.remaining,12);
  assert.ok(!lines.some(l=>l.po==='PO-4001'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  const book=notices(db,snapshot.site.site);
  const first={...row,through:0,eta:Date.now()+86400000,site:snapshot.site.site};
  const write=patch=>book.append({...first,...patch},lines,'manager');
  for(const bad of [{rev:1},{site:'other'},{eta:0},{line:9}]) assert.throws(()=>write(bad));
  write({});
  assert.throws(()=>write({}));
  assert.throws(()=>write({through:1}));
  write({through:1,eta:null});
  assert.deepEqual(book.read().map(e=>e.eta),[first.eta,null]);
  snapshot.feeds.purchasing.state='invalid';
  assert.throws(()=>openLines(snapshot));
});
