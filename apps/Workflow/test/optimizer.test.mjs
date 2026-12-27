import assert from 'node:assert/strict';
import test from 'node:test';
import {optimizeRecovery,recoveryDefaults,recoveryFixture,choosePlans} from '../public/optimizer.js';
import {forecast} from '../public/forecast.js';
const run=patch=>optimizeRecovery(null,{...recoveryDefaults(),...patch});
test('phase 7C controls and combined decisions share one starting plan',()=>{
  const o=recoveryDefaults(),{s,r,now}=recoveryFixture({...o,outage:false});
  const d=forecast(s,r,now,{lead:480,fee:300,rate:125}).intervention;
  assert.deepEqual([r.base.onTime,r.plan.onTime,d.remaining,d.options.find(x=>x.wait===1440).onTime],[32,22,1048,28]);
  const x=run({});
  assert.deepEqual([x.baseline.onTime,x.disrupted,x.best.onTime,x.best.cost,x.best.net],[8,8,22,54000,121000]);
  assert.equal(x.validated,96);
  assert.deepEqual(x.best.actions.map(a=>a.id),['freight','overtime']);
  assert.deepEqual(run({}).best,x.best);
  assert.equal(x.goal,null);
  assert.equal(run({budget:14000}).best.onTime,14);
  assert.equal(run({profile:'cost'}).best.cost,0);
  assert.equal(run({lock:'DS-2002'}).best,null);
  assert.equal(run({absent:true}).best.onTime,14);
  assert.equal(run({laneRate:500}).best.cost,62000);
});
test('independent brute force checks the service winner and goal over every allowed subset',()=>{
  const o={...recoveryDefaults(),goal:14};
  const all=run(o);
  let max=-1,min=Infinity;
  const ids=['truck','alternate','overtime','freight','split'];
  for(let mask=0;mask<32;mask++) {
    if((mask&24)===24) continue;
    const subset=ids.filter((_,i)=>mask&(1<<i));
    const rows=all.ranked.filter(row=>row.actions.length===subset.length && row.actions.every(a=>subset.includes(a.id)));
    for(const row of rows) {
      max=Math.max(max,row.onTime);
      if(row.onTime>=14) min=Math.min(min,row.cost);
    }
  }
  assert.equal(max,all.best.onTime);
  assert.equal(min,all.goal.cost);
  const tiny=[{id:'a',onTime:1,unplanned:0,cost:2},{id:'b',onTime:1,unplanned:0,cost:1},{id:'c',onTime:2,unplanned:0,cost:3}];
  assert.deepEqual(choosePlans(tiny,o).frontier,['c','b']);
});
test('time limits, locked starts, partial shipments, alternate stock and missing costs',()=>{
  const x=run({wait:240});
  for(const j of x.baseline.jobs.filter(j=>j.steps[0].start<240)) assert.ok(x.selectedPlan.jobs.some(y=>JSON.stringify(y)===JSON.stringify(j)));
  assert.equal(run({wait:10080}).best.onTime,8);
  assert.ok(run({wait:1321}).rejected.some(x=>x.id==='overtime'));
  assert.ok(run({transfer:9}).rejected.some(x=>/Truck/.test(x.why)));
  assert.ok(run({frames:2}).rejected.some(x=>/donor/.test(x.why)));
  const cheap=run({freight:null,truck:null,overtime:null,split:null,alternate:null});
  assert.equal(cheap.best.cost,0);
  assert.throws(()=>run({budget:-1}));
  assert.throws(()=>run({margin:null,profile:'margin'}));
  assert.equal(optimizeRecovery(null,recoveryDefaults(),()=>{},0).timedOut,true);
  const partial=run({disabled:['freight','alternate','truck','overtime']});
  const lots=partial.selectedPlan.lots;
  assert.equal(lots.filter(x=>x.id==='Split'||x.id==='L-51').reduce((n,l)=>n+l.qty,0),10);
  assert.ok(partial.best.actions.some(x=>x.id==='split'));
});
test('snapshot mode never generates fictional assets, lanes, relief staff or vendors',()=>{
  const o=recoveryDefaults(),input=recoveryFixture(o),before=structuredClone(input);
  const x=optimizeRecovery(input,o);
  assert.ok(x.ranked.every(row=>row.actions.every(a=>a.id==='freight')));
  assert.deepEqual(input,before);
});
test('seeded resource, financial and ranking invariants',()=>{
  let seed=91;
  function pick(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
  for(let i=0;i<40;i++) {
    const o={wait:pick(3200),limit:pick(21),frames:pick(15),transfer:pick(10),demand:2+pick(28),
      budget:pick(100000),outage:!!pick(2),absent:!!pick(2),delay:pick(90),laneRate:pick(500)};
    const r=run(o);
    assert.ok(r.best);
    for(const p of r.ranked) {
      assert.equal(p.cost,p.actions.reduce((n,a)=>n+a.cost,0)+p.extra*o.laneRate);
      assert.ok(p.cost<=o.budget);
      assert.equal(p.net,(p.onTime-r.baseline.onTime)*12500-p.cost);
      assert.equal(p.onTime+p.late+p.unplanned,20+o.demand);
      assert.ok(p.onTime<=r.best.onTime);
      assert.ok(!p.id.includes('freight+split'));
    }
  }
});
