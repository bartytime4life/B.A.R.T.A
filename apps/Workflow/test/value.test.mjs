import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {valueHistory,valueCandidates,recordValue} from '../lib/value-register.mjs';
import {valueMetrics} from '../public/value.js';
import {valueFixture} from '../scripts/value-sample.mjs';
import {valueLab} from '../scripts/value-lab.mjs';

const sample=i=>valueCandidates(...valueFixture(i))[0];
const cmd=r=>({token:r.token,order:r.order,decision:r.decision,previous:'',reason:'checked allocation',postings:[r.job+'/6200']});
test('hold unmatched approvals, deliveries, runs, partial quantities and incomplete books',()=>{
  for(const change of [x=>x[0][0].scope=null,x=>x[1][0].basis='other',x=>x[1][0].approved=x[0][0].due,
    x=>x[2][0].actual=null,x=>x[3].results[0].gaps.push('Reconcile revenue'),x=>x[4][0].good=9,
    x=>x[4][0].state='Paused',x=>x[3].results.push(x[3].results[0]),x=>x[1][0].reported=0,x=>x[1][0].closed=x[0][0].issued]){
    const x=valueFixture(1);change(x);assert.deepEqual(valueCandidates(...x),[]);
  }
});
test('atomic append, retry, correction, conflict, backup and tamper detection',async t=>{
  const db=openBoard(),board=new Board(db),r=sample(0),b=sample(1);
  const dir=mkdtempSync(join(tmpdir(),'value-test-'));t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const save=(c,x=r)=>board.transaction(()=>recordValue(db,'KS','reviewer',[x],c));
  for(const postings of [[],['1/6200','1/6200'],['1/5100'],['2/6200']])
    assert.throws(()=>save({...cmd(r),postings}));
  assert.throws(()=>save({...cmd(r),token:'stale'}));
  const first=save(cmd(r));assert.deepEqual(save(cmd(r)),first);
  assert.equal(first[0].profit,-32000);
  assert.throws(()=>save(cmd(b),b),/Refresh/);
  const previous=first[0].checksum;
  const conflict={...b,decision:r.decision};
  assert.throws(()=>save({...cmd(conflict),previous},conflict),/Shared/);
  const args=valueFixture(0);args[3].results[0].profit+=100;args[3].results[0].revenue+=100;
  const corrected=valueCandidates(...args)[0];
  const rows=save({...cmd(corrected),previous},corrected);
  assert.equal(valueMetrics(rows,1).rows[0].profit,-32000);
  assert.equal(valueMetrics(rows,2).rows[0].profit,-31900);
  assert.throws(()=>valueHistory(db,'NE'));
  const path=join(dir,'copy.sqlite');await backup(db,path);
  const restored=new DatabaseSync(path);
  try {
    assert.deepEqual(valueHistory(restored,'KS'),rows);
    restored.exec("DELETE FROM settings WHERE key='value:v1:000000002'");
    assert.throws(()=>valueHistory(restored,'KS'),/restore/);
  } finally {restored.close();}
  db.exec("UPDATE settings SET value=json_set(value,'$.profit',8) WHERE key='value:v1:000000001'");
  assert.throws(()=>valueHistory(db,'KS'),/history/);
});
test('chronological comparison and disconnected lab generation',()=>{
  const rows=Array.from({length:20},(_,i)=>({...sample(i),version:i+1}));
  assert.equal(valueMetrics(rows,19).recent,null);
  assert.equal(valueMetrics(rows,20).pairs,20);
  assert.equal(valueMetrics(rows,20).recent,-0.3);
  assert.match(valueLab(),/Corrected invoice/);
});
