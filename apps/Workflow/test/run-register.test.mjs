import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBoard} from '../lib/storage.mjs';
import {Accounts} from '../lib/accounts.mjs';
import {Board} from '../lib/board.mjs';
import {registerRuns} from '../lib/run-register.mjs';
import {runCostCheck,floorEstimate} from '../public/run-events.js';
import {floorExercise} from '../public/run-floor.js';
import {sampleRun} from '../public/production-cost.js';

function fixture(t) {
  const home=mkdtempSync(join(tmpdir(),'run-test-'));
  let db,board;
  function reopen() {
    db?.close();db=openBoard(home);new Accounts(db);board=new Board(db);
  }
  reopen();
  t.after(()=>{db.close();rmSync(home,{recursive:true,force:true});});
  const events=floorExercise(),orders=[{...events[0].fields,status:'confirmed'}];
  const view=()=>registerRuns(db,'test','lead',orders,null,events[5].at);
  const send=(e,version=view().version,source=orders)=>board.transaction(()=>registerRuns(db,'test','lead',source,
    {...e,site:'test',version,login:'lead'},e.at));
  return {view,send,reopen,events,orders,sql:q=>db.exec(q)};
}

test('replay and restart preserve intervals, inspection and exactly one finished receipt',t=>{
  const {events,send,reopen,view,sql}=fixture(t);
  for(const [i,e] of events.entries()) {
    const result=send(e,i);
    assert.deepEqual(send(e,i),result);
    if(i===5) {reopen();assert.deepEqual(view(),result);}
  }
  const [r]=view().runs;
  assert.deepEqual([r.state,r.finished.units,r.inspection,r.intervals.length],['Complete',10,'QA-223',2]);
  assert.throws(()=>send({...events.at(-1),key:'again'}));
  const card=sampleRun().runs[0],job={job:17,demand:r.demand,sale:r.sale};
  card.rows[2].data.hours=200;
  assert.deepEqual(runCostCheck(r,card,job),[]);
  card.rows[0].data.delta=-4;card.rows[2].data.hours=400;
  assert.equal(runCostCheck(r,card,job).length,2);
  sql("DELETE FROM settings WHERE key='production:v1:000000014'");
  assert.throws(view,/restore boundary/);
});

test('stale writes, duplicate material and acceptance during hold are rejected',t=>{
  const {send,events,view}=fixture(t);
  send(events[0]);
  assert.throws(()=>send(events[1],0),/Reload/);
  assert.throws(()=>send({...events[0],reason:'different'}),/reused/);
  assert.throws(()=>send(events[2]));
  for(const e of events.slice(1,4)) send(e);
  assert.throws(()=>send({...events[3],key:'duplicate'}),/already used/);
  for(const e of events.slice(4,11)) send(e);
  assert.throws(()=>send(events[12]));
  assert.throws(()=>send(events[13]));
  assert.equal(view().runs[0].state,'Quality hold');
});

test('shared operator and machine cannot overlap, pause survives missing Desk',t=>{
  const {send,events,orders,view}=fixture(t);
  for(const e of events.slice(0,3)) send(e);
  const other=events.slice(0,3).map(e=>({...e,id:'other',key:'two-'+e.key,at:events[2].at}));
  other[0].fields={...events[0].fields,job:18,demand:'DS-7777'};
  orders.push({...other[0].fields,status:'confirmed'});
  send(other[0]);send(other[1]);
  assert.throws(()=>send(other[2]),/in use/);
  assert.throws(()=>send(events[3],view().version,[]),/Desk/);
  send(events[5],view().version,[]);
  send({...other[2],at:events[5].at});
  assert.deepEqual(view().runs.map(r=>r.state),['Paused','Running']);
});

test('expired clearance blocks start, cannot credit outputs past expiry',t=>{
  const {send,events}=fixture(t);
  send(events[0]);send(events[1]);
  assert.throws(()=>send({...events[2],at:events[1].fields.until}),/expiry/);
  send(events[2]);send(events[3]);
  assert.throws(()=>send({...events[4],at:events[1].fields.until}));
});

test('fixed cost applies once and active time excludes maintenance',t=>{
  const {events,send}=fixture(t);
  let v;
  for(const e of events) {
    v=send(e);
    if(e.action==='plan') assert.equal(floorEstimate(v.runs[0],e.at).forecast,null);
  }
  const r=v.runs[0];
  assert.deepEqual(floorEstimate(r,v.now),{time:42000,stock:50000,energy:30000,incurred:142000,forecast:142000,margin:43000});
  r.materials[0].sku='OTHER';
  assert.equal(floorEstimate(r,v.now),null);
});
