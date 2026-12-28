import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {backup,DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {observer} from '../lib/observer.mjs';
import {Board} from '../lib/board.mjs';
import {openBoard} from '../lib/storage.mjs';
import {readSnapshot} from '../lib/reader.mjs';
import {publications} from '../scripts/observer-fixture.mjs';

function example(t,n=0) {
  const dir=mkdtempSync(join(tmpdir(),'observe-')),root=join(dir,'site');
  const {site,append}=publications(root,n);
  const db=openBoard(),board=new Board(db),service=observer(db,board,root,site);
  t.after(()=>{service.stop();db.close();rmSync(dir,{recursive:true,force:true});});
  return {dir,root,site,db,board,append,service};
}
function drain(s,id='desk',now=1000) {
  for(let i=0;i<200;i++) {
    const v=s.tick(id,now);
    if(v.state!=='catching up') return v;
  }
  assert.fail('Queue did not drain');
}
test('four feeds agree with the independent reader, idle reads zero and one append reads one',t=>{
  const {service,append,root}=example(t,1000);
  assert.equal(service.status().running,false);
  for(const {id} of service.status().feeds) {
    const v=drain(service,id);
    assert.equal(v.count,readSnapshot(root).events.filter(e=>e.module===id).length);
    assert.equal(service.tick(id,1001).read,0);
  }
  append(0,1,2);
  const v=service.tick('desk',1002);
  assert.equal(v.read,1);assert.equal(v.added,1);
  assert.equal(drain(service,'desk',3601003).receipt,v.receipt);
  assert.equal(service.tick('desk',3601004).read,0);
});
test('gap quarantines just one publisher and respects backoff',t=>{
  const {service,append}=example(t);
  const original=drain(service);
  append(99,1,2);
  const bad=service.tick('desk',2000);
  assert.equal(bad.state,'retry');
  assert.equal(service.tick('desk',2001).failures,1);
  service.tick('desk',7000);
  const q=service.tick('desk',17000);
  assert.equal(q.state,'quarantined');assert.equal(q.receipt,original.receipt);
  assert.equal(drain(service,'shipping').state,'observed');
});
test('changed historical file invalidates observation, repaired bytes replay without duplication',t=>{
  const {service,append}=example(t);
  const path=append(4),before=drain(service),body=readFileSync(path);
  assert.equal(before.state,'observed');
  writeFileSync(path,Buffer.alloc(body.length));
  assert.equal(drain(service,'desk',4000000).state,'retry');
  writeFileSync(path,body);
  assert.equal(drain(service,'desk',5000000).receipt,before.receipt);
});
test('rollback and isolated online backup reproduce the same final journal',async t=>{
  const {service,dir,db,board,root,site}=example(t,10000);
  const original=board.transaction.bind(board);
  board.transaction=fn=>original(()=>{fn();throw Error('interruption');});
  assert.throws(()=>service.tick('desk'),/interruption/);
  assert.equal(service.status().feeds[0].count,0);
  board.transaction=original;
  service.tick('desk',1000);
  const path=join(dir,'copy.sqlite');
  await backup(db,path);
  const copy=new DatabaseSync(path);
  try {
    const restored=observer(copy,new Board(copy),root,site);
    const a=drain(service),b=drain(restored);
    assert.equal(a.state,'observed');assert.ok(a.count>=10000);
    assert.deepEqual(a,b);
    assert.equal(restored.status().running,false);
  } finally {copy.close();}
});

import {fabricAsk} from '../public/fabric-lab.js';
test('Ask reports scoped publisher evidence and no invented freshness',t=>{
  const {service}=example(t);
  const ask=q=>fabricAsk({observer:service.status()},q);
  assert.match(ask('Which applications are behind?'),/^ABSTAIN/);
  service.tick('desk');
  assert.match(ask('publisher status'),/Stopped.*desk · catching up.*ledger · unseen/);
  assert.match(ask('publisher salary'),/^DENY/);
});

test('manual recovery, timer permission loss, duplicate revision and history replacement',t=>{
  const {append,service}=example(t);
  service.start('lead',5000,()=>false);
  assert.equal(service.status().running,false);
  const first=append(42);
  const original=drain(service);
  const body=readFileSync(first);
  writeFileSync(first,'');
  for(let i=0;i<3;i++) service.tick('desk',1500+i,true);
  assert.equal(service.status().feeds[0].state,'quarantined');
  writeFileSync(first,body);
  assert.equal(service.tick('desk',2000,true).receipt,original.receipt);
  append(42);
  const duplicate=service.tick('desk',2100);
  assert.equal(duplicate.state,'retry');
  assert.equal(duplicate.count,original.count);
});
