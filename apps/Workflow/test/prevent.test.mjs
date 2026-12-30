import {test} from 'node:test';
import assert from 'node:assert/strict';
import {executiveScene} from '../public/executive-model.js';
import {prevent} from '../public/prevent.js';

test('supplier notice to original draws, deficit, deadline and intervention',t=>{
  t.mock.method(performance,'now',()=>0);
  const ctx=executiveScene(1),before=structuredClone(ctx);
  const x=prevent(ctx);
  assert.deepEqual(ctx,before);
  assert.equal(x.current.baseline.onTime,22);
  assert.equal(x.current.best.onTime,38);
  assert.ok(x.risks.some(r=>r.source==='PO-51 #1'&&r.site==='HUT'&&r.detail.includes('DS-2002')));
  assert.ok(x.risks.some(r=>r.title.includes('shortage')));
  assert.equal(x.deadline,'2026-12-30T07:28:00.000Z');
  assert.equal(x.waits.find(w=>w.minutes===1440).onTime,28);
  assert.ok(x.opportunities.length);
});

test('overlapping disruption exposure counted once and long waits withheld',t=>{
  t.mock.method(performance,'now',()=>0);
  const x=prevent(executiveScene(3));
  assert.deepEqual([x.current.baseline.onTime,x.current.best.onTime,x.current.best.cost,x.current.best.net],[4,14,54000,71000]);
  assert.deepEqual(x.waits.map(w=>w.minutes),[0,15,60,240,480,1440,4320,10080]);
  assert.deepEqual(x.waits.map(w=>w.onTime),[14,14,14,10,10,10,null,null]);
  for(const w of x.waits) {
    if(w.onTime===null) assert.equal(w.net,null);
    else assert.equal(w.net,(w.onTime-4)*12500-w.cost);
  }
  assert.ok(x.risks.some(r=>r.source==='SLN-A'));
  assert.ok(x.risks.some(r=>r.source==='E106'));
  assert.equal(prevent(executiveScene(3),{budget:0,margin:null}).current.best.cost,0);
});

test('configured input has no implicit budget, margin, quotes or fictional actions',t=>{
  t.mock.method(performance,'now',()=>0);
  const ctx=executiveScene(1);
  ctx.s.sample=false;
  delete ctx.options;
  assert.throws(()=>prevent(ctx),/ceiling/);
  const x=prevent(ctx,{budget:100000});
  assert.ok(x.current.ranked.every(r=>!r.actions.length));
  assert.ok(x.waits.every(w=>w.net===null));
  const quoted=prevent(ctx,{budget:100000,lead:480,freight:30000,laneRate:0,margin:12500});
  assert.ok(quoted.current.best.actions.some(a=>a.id==='freight'));
  assert.ok(quoted.current.ranked.every(r=>r.actions.every(a=>a.id==='freight')));
  assert.throws(()=>prevent({...ctx,now:NaN},{budget:0}),/forecast clock/);
});

test('a timed-out search withholds delivery and financial estimates',t=>{
  const ctx=executiveScene(3);
  let clock=0;
  t.mock.method(performance,'now',()=>clock+=3000);
  const x=prevent(ctx);
  assert.equal(x.current.timedOut,true);
  assert.equal(x.deadline,null);
  assert.ok(x.waits.every(w=>w.onTime===null && w.cost===null && w.net===null));
  assert.equal(x.opportunities.length,0);
});
