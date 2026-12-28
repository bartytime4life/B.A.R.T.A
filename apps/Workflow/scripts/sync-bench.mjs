import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {backup,DatabaseSync} from 'node:sqlite';
import {Board} from '../lib/board.mjs';
import {openBoard} from '../lib/storage.mjs';
import {pinnedFabric,fabricHistory} from '../lib/fabric.mjs';
import {syncFixture} from './sync-fixture.mjs';

for(const orders of process.argv.includes('--large')?[100000]:[100,1000,10000]) {
  const dir=mkdtempSync(join(tmpdir(),'barta-sync-')),copy=join(dir,'restored.sqlite');
  let db=openBoard(dir);
  try {
    const cpu=process.cpuUsage(),start=performance.now();
    const fixture=syncFixture(orders),sync=pinnedFabric(fixture),prepared=performance.now();
    let board=new Board(db),v=sync(db,'lead'),events=v.pending;
    const samples=[];
    function post(action,page=0) {
      const t=performance.now();
      v=board.transaction(()=>sync(db,'lead',{login:'lead',version:v.version,token:v.token,action,page}));
      samples.push(performance.now()-t);
      assert.ok(v.orders.length<=100);
    }
    for(let p=0;p<Math.ceil(orders/100);p++) post('preview',p);
    post('stage');post('advance');
    await backup(db,copy);db.close();
    const load=performance.now();
    db=new DatabaseSync(copy);board=new Board(db);
    assert.deepEqual(sync(db,'lead').queue,v.queue);
    const recoveryMs=performance.now()-load;
    while(v.queue) post('advance');
    const final=sync(db,'lead'),history=fabricHistory(db,'LAB');
    assert.ok(final.current&&final.pending===0);
    assert.equal(history.reduce((n,h)=>n+h.applied,0),events);
    samples.sort((a,b)=>a-b);
    const timing=p=>Math.round(samples[Math.ceil(samples.length*p)-1]*100)/100;
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const used=process.cpuUsage(cpu);
    console.log(JSON.stringify({orders,events,prepared:Math.round(prepared-start),transactions:samples.length,
      p50:timing(.5),p95:timing(.95),p99:timing(.99),recoveryMs:Math.round(recoveryMs),wallMs:Math.round(performance.now()-start),
      cpuMs:Math.round((used.user+used.system)/1000),rssMiB:Math.round(process.memoryUsage().rss/1048576),dbBytes:statSync(copy).size}));
  } finally {db.close();rmSync(dir,{recursive:true,force:true});}
}
