import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcile} from '../lib/reconcile.mjs';
import {exercise} from '../scripts/outcome-cases.mjs';
import {backtest} from '../public/backtest.js';

const run=({history,snapshot,now})=>reconcile(history,snapshot,now);
test('score only confirmed, complete comparable sales and retain separate manager evidence',()=>{
  for(const [i,expected] of [[0,4],[1,0],[2,4],[3,null],[4,null],[5,0],[6,0],[7,null],[10,4],[11,0],[12,null],[13,null],[14,null]])
    assert.equal(run(exercise(i))[0].actual,expected,'scenario '+i);
  const x=exercise(0);x.history[0].actual=0;
  assert.match(run(x)[0].reason,/conflicts/);
  const scores=backtest(run(exercise(9)));
  assert.deepEqual([scores.drift,scores.fn,scores.mae],[4,10,2]);
});
test('replay return and reversal without rewriting a frozen prediction',()=>{
  const x=exercise(11),original=structuredClone(x.history),updates=x.snapshot.events.splice(3);
  assert.equal(run(x)[0].actual,0);
  x.snapshot.events.push(updates[0]);assert.equal(run(x)[0].actual,null);
  x.snapshot.events.push(updates[1],updates[2]);assert.equal(run(x)[0].actual,null);
  x.snapshot.events.push(updates[3]);assert.equal(run(x)[0].actual,0);
  assert.deepEqual(run(x),run(x));assert.deepEqual(x.history,original);
});
test('reject mixed sites, duplicate or out-of-order revisions and future evidence',()=>{
  assert.throws(()=>run(exercise(8)));
  for(const change of [e=>e.site='OTHER',e=>e.rev=2,e=>e.at='2027-01-01']) {
    const x=exercise(0);change(x.snapshot.events[0]);assert.throws(()=>run(x));
  }
});
test('exclude legacy, mismatched, early, unconfirmed and ambiguous cases',()=>{
  for(const change of [h=>delete h.scope,h=>h.qty=2,h=>h.site='OTHER',h=>h.scope.day='2026-11-02',h=>h.scope.zone='OTHER']){
    const x=exercise(0);change(x.history[0]);assert.equal(run(x)[0].actual,null);
  }
  const x=exercise(1);x.snapshot.events[0].record.status='shipped';
  assert.equal(run(x)[0].actual,null);
});
