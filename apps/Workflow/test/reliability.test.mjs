import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reliabilityScore} from '../public/reliability.js';

const stamp=(day,hour)=>new Date(Date.UTC(2026,0,day,hour)).toISOString();
const item=day=>({id:'Order-'+day,facility:'EMP',qty:20,forecast:1,actual:1,
  issued:stamp(day,6),due:stamp(day,12),observed:stamp(day,15)});
const series=count=>Array.from({length:count},(_,i)=>item(i+1));

test('score corrected evidence without rewriting baselines or counting revisions twice',()=>{
  const rows=series(6);
  rows[2].corrections=[{observed:stamp(4,6),actual:7},{observed:stamp(6,7),actual:12}];
  const r=reliabilityScore(rows,3);
  assert.equal(r.scored.length,6);
  assert.equal(r.scored[2].actual,12);
  assert.equal(r.scored[3].baseline,1);
  assert.equal(r.scored[3].rolling,1);
  assert.equal(r.scored[4].rolling,3);
  assert.equal(r.scored[4].baseline,1);
  assert.equal(r.scored[5].rolling,3);
  assert.equal(r.matched,3);
  assert.equal(r.eligible,false);
});

test('old corrections leave the rolling sample intact and sites remain isolated',()=>{
  const rows=series(26);
  rows[0].corrections=[{observed:stamp(24,20),actual:9}];
  rows[25].facility='HUT';
  const r=reliabilityScore(rows);
  assert.equal(r.scored[24].rolling,1);
  assert.equal(r.scored[24].baseline,1);
  assert.equal(r.scored[25].baseline,null);
  assert.equal(r.matched,20);
  assert.equal(r.eligible,true);
  assert.equal(r.coverage,1);
  assert.equal(r.intervals,5);
  assert.equal(r.matchedMae,0);
  assert.equal(r.rollingMae,0);
});

test('pending cases are unscored and invalid revisions fail closed',()=>{
  const pending={...item(1),actual:null,observed:null};
  const report=reliabilityScore([pending]);
  assert.equal(report.mae,null);
  assert.equal(report.pending,1);
  for(const row of [pending,item(1)])
    assert.throws(()=>reliabilityScore([{...row,corrections:[{observed:stamp(1,9),actual:1}]}]),/revision/);
  assert.throws(()=>reliabilityScore([{...item(1),qty:0}]),/quantity|quantities/);
  assert.throws(()=>reliabilityScore([],9),/window/);
});
