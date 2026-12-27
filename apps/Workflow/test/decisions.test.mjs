import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRecovery } from '../public/recovery.js';
import { exercise, exercises } from '../public/disruptions.js';
import { evidenceGaps } from '../public/evidence.js';
import { demoSnapshot } from '../lib/demo.mjs';
import { integrate } from '../lib/integration.mjs';
import { buildReport } from '../src/report.mjs';
import { windowLines } from '../public/packing.js';

test('combined outage has a transparent break-even calculation and unique cost owners',()=>{
  const s=exercise(), before=structuredClone(s);
  const report=compareRecovery(s);
  const {best,original}=report;
  assert.equal(original.total,180n);
  assert.equal(best.spend,90n);
  assert.equal(best.exposure,40n);
  assert.equal(best.delta,50n);
  assert.equal(best.rows[1].short,4);
  assert.equal(best.dominated,false);
  assert.deepEqual(report,compareRecovery(before));
  assert.deepEqual(s,before);
});
test('all eight exercises run and discard their changes',()=>{
  assert.equal(exercises.length,8);
  for (const [i] of exercises.entries()) {
    const s=exercise(i);
    assert.equal(compareRecovery(s).original.name,'No intervention');
    s.lines[0].left=1;
    assert.equal(exercise(i).lines[0].left,8);
  }
  assert.equal(compareRecovery(exercise(7)).best,null);
  assert.ok(compareRecovery(exercise(4)).blocked.some(msg=>msg.includes('hold')));
});
test('no price, date, confidence or current source means no recommendation',()=>{
  for (const patch of [{cost:null},{due:'2026-02-31'}]) {
    const s=exercise();
    Object.assign(s.lines[0],patch);
    assert.equal(compareRecovery(s).best,null);
  }
  const feeds={desk:{state:'verified'},shipping:{state:'verified'},purchasing:{state:'verified'}};
  assert.deepEqual(evidenceGaps(feeds,[]),[]);
  for (const gaps of [evidenceGaps(feeds,['DS-5']),evidenceGaps({...feeds,operations:{stale:true}},[]),
    evidenceGaps({...feeds,shipping:{state:'invalid'}},[])]) assert.equal(compareRecovery({...exercise(),gaps}).best,null);
  assert.equal(compareRecovery({...exercise(),checked:false}).best,null);
});
test('unknown or conflicting offers cannot be selected',()=>{
  const s=exercise();
  s.restore.amount=s.down+1;
  s.extra.confirmed=false;
  s.rush.price=null;
  assert.equal(compareRecovery(s).blocked.length,3);
  for (const p of compareRecovery(s).choices) assert.equal(p.spend,0n);
  for (const patch of [{currency:'EUR'},{budget:-1},{minutes:Infinity},{down:121},{first:'unlisted'},
    {lines:[s.lines[0],s.lines[0]]},{version:2}]) assert.throws(()=>compareRecovery({...s,...patch}));
});
test('service objective can rationally spend more',()=>{
  const s=exercise();
  s.extra={amount:110, price:400, confirmed:true};
  s.budget=500;
  const a=compareRecovery(s).best, b=compareRecovery({...s,goal:'service'}).best;
  assert.ok(a.total<b.total && b.dueShort<a.dueShort);
});
test('exact exposure at zero capacity for very large inputs',()=>{
  const s=exercise();
  s.minutes=s.down=s.budget=0;
  s.lines=[{...s.lines[0],left:Number.MAX_SAFE_INTEGER,cost:10000}];
  assert.equal(compareRecovery(s).original.total,BigInt(Number.MAX_SAFE_INTEGER)*10000n);
});
test('seeded experiments preserve minutes, units, cost and spending limits',()=>{
  let seed=499;
  function random(n) { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed%n; }
  for(let i=0;i<240;i++){
    const s=exercise();
    s.minutes=random(240); s.down=random(s.minutes+1); s.budget=random(100);
    for (const l of s.lines) { l.available=random(l.left+1); l.rate=1+random(20); }
    for(const p of compareRecovery(s).choices) {
      assert.equal(p.rows.reduce((m,r)=>m+r.units*r.rate,p.free+p.down),p.minutes);
      assert.ok(p.free>=0 && p.spend<=BigInt(s.budget));
      assert.equal(new Set(p.actions.map(a=>a.key)).size,p.actions.length);
      assert.equal(p.total,p.rows.reduce((sum,r)=>sum+BigInt(r.short*r.cost),p.spend));
      for(const r of p.rows) assert.ok(r.units<=r.available && r.available<=r.left);
    }
  }
});
test('real projection of fictional shared records feeds the simulator without changing sources',()=>{
  const snapshot=demoSnapshot(), before=structuredClone(snapshot);
  const work=integrate(snapshot, buildReport(snapshot,{demo:true}), {today:'2026-12-22',since:'2026-11-22'});
  const {ready}=windowLines(work.sales);
  const line=ready.find(l=>l.id==='DS-2002');
  assert.ok(line.refs.includes('SH-8001'));
  assert.equal(line.left,18);
  const s=exercise();
  s.lines=ready.map(l=>({...l,rate:5,cost:10,available:0}));
  assert.equal(compareRecovery(s).original.exposure,260n);
  assert.deepEqual(snapshot,before);
});
