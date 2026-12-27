import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthReplay} from '../public/month.js';
test('month replay preserves demand, budget and daily order constraints',()=>{
  for(const budget of [0,100,1250,100000]) for(const surge of [0,2,3]) {
    const runs=monthReplay({budget,surge});
    for(const {days} of runs) {
      assert.equal(days.length,30);
      for(const d of days) {
        assert.equal(d.requested,runs[0].days[d.day-1].requested);
        assert.ok(d.spent<=budget&&d.falseCost<=d.spent);
        assert.ok(d.served.every((n,i)=>n>=0&&n<=d.orders[i]));
        assert.ok(d.moved>=0&&d.moved<=(d.day===24?1:5));
        assert.equal(d.net,80*d.delivered-d.spent);
      }
    }
  }
});
test('no delivery hindsight, false positives cost money and withholding approval prevents spend',()=>{
  const runs=monthReplay();
  for(const [i,r] of monthReplay({late:false}).entries())
    assert.deepEqual(r.days.slice(0,8),runs[i].days.slice(0,8));
  assert.ok(runs[1].days[3].net<runs[0].days[3].net);
  assert.ok(monthReplay({approved:false}).every(r=>r.days.at(-1).spent===0));
  assert.throws(()=>monthReplay({surge:4}));
  assert.throws(()=>monthReplay({margin:NaN}));
});
