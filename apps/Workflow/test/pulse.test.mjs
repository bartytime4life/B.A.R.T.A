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
  assert.deepEqual([r.base.onTime,r.hold,r.home.onTime,r.plan.onTime,r.exposure],[28,14,0,16,'1500']);
  assert.deepEqual(r.orders.map(o=>[o.blocked,o.onTime]),[[6,8],[8,8],[0,0]]);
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
  assert.equal(projectPulse(s,down).hold,14);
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
    assert.equal(projectPulse(s,read()).plan.onTime,28);
    assert.throws(()=>projectPulse(s,{...feed,now:Date.parse(s.start)+1}));
    save(2);assert.throws(()=>read());
    desk.availability=[];save(4);assert.throws(()=>read());
  });
