import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backtest,backtestExample } from '../public/backtest.js';
const rows=backtestExample();

test('only forecasts issued and outcomes observed by the cutoff enter the score',()=>{
  const cutoff=rows[1].issued;
  const result=backtest(rows,cutoff);
  assert.equal(result.pending,2);
  assert.equal(result.scored.length,0);
  assert.equal(result.mae,null);
  const delayed=rows.map((x,i)=>i?x:{...x,actual:30});
  assert.deepEqual(backtest(delayed,cutoff),result);
  assert.equal(backtest(delayed).scored[1].baseline,null);
  assert.equal(backtest(delayed).scored[2].baseline,rows[1].actual);
  const tied=[{...rows[0],observed:rows[1].issued},rows[1]];
  assert.equal(backtest(tied).matched,0);
});

test('known confusion matrix, matched baseline and unknowns',()=>{
  const a=rows.slice(0,4).map((r,i)=>({...r,forecast:[2,1,0,0][i],actual:[1,0,3,0][i],observed:r.due}));
  const out=backtest([...a,{...rows[4],observed:null,actual:null}]);
  assert.deepEqual([out.tp,out.fp,out.tn,out.fn,out.pending],[1,1,1,1,1]);
  assert.deepEqual([out.precision,out.recall,out.leadMinutes,out.mae],[0.5,0.5,720,1.25]);
  assert.deepEqual([out.matched,out.baselineMae,out.matchedMae],[3,7/3,4/3]);
  assert.equal(backtest([a[3]]).precision,null);
  assert.equal(backtest([a[3]]).recall,null);
});

test('prior error bands and drift do not train on future events',()=>{
  const a=rows.slice(0,21).map((r,i)=>({...r,forecast:1,actual:i===20?101:1,observed:r.due}));
  const out=backtest(a);
  assert.equal(out.intervals,1);
  assert.equal(out.coverage,0);
  assert.equal(out.scored.at(-1).radius,0);
  assert.equal(out.drift,10);
  assert.deepEqual(backtest([...a].reverse()),out);
  assert.equal(backtest(a.slice(0,18)).drift,null);
});

test('reject duplicate identities and time or unit inconsistencies',()=>{
  assert.throws(()=>backtest([rows[0],rows[0]]));
  for(const patch of [{observed:rows[0].issued},{issued:rows[0].due},{actual:null},{actual:-2},
    {forecast:1.1},{issued:'2026-02-30T00:00:00Z'},{observed:null}])
    assert.throws(()=>backtest([{...rows[0],...patch}]));
});
