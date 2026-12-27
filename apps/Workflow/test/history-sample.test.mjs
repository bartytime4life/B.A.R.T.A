import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historySample} from '../public/history-sample.js';

test('twelve fictional months cover three sites without inventing missing outcomes',()=>{
  const rows=historySample();
  assert.deepEqual(rows,historySample());
  assert.ok(rows.length<=1200);
  const forecasts=rows.filter(x=>x.kind==='forecast');
  assert.equal(forecasts.length,108);
  assert.equal(new Set(forecasts.map(x=>x.facility+x.effective.slice(0,7))).size,36);
  const seen=new Map(),resolved=new Set(),missing=[];
  for(const e of rows) {
    assert.equal(e.rev,(seen.get(e.id)?.rev??0)+1);
    assert.ok(e.effective<=e.recorded);
    for(const id of e.refs) if(!seen.has(id)) missing.push(id);
    if(e.kind==='outcome') {
      const f=seen.get(e.refs[0]);
      assert.ok(f.recorded<f.due&&f.due<=e.effective);
      assert.ok(e.actual>=0&&e.actual<=f.qty);
      resolved.add(f.id);
    }
    seen.set(e.id,e);
  }
  assert.deepEqual(missing,['CERT-EMP-MISSING']);
  assert.deepEqual(forecasts.filter(f=>!resolved.has(f.id)).map(f=>f.id),['FC-EMP-12-3']);
});

test('later dock receipt corrects the original count without revising the frozen forecast',()=>{
  const rows=historySample();
  const [first,corrected]=rows.filter(e=>e.id==='OUT-HUT-07-2');
  assert.deepEqual([first.actual,corrected.actual],[6,3]);
  assert.equal(first.effective,corrected.effective);
  assert.ok(first.recorded<'2026-07-17'&&corrected.recorded>'2026-07-18');
  assert.equal(rows.filter(e=>e.id===first.refs[0]).length,1);
});
