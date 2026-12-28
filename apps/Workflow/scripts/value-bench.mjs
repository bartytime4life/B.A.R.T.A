import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {DatabaseSync,backup} from 'node:sqlite';
import {hash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {valueHistory,valueCandidates} from '../lib/value-register.mjs';
import {valueMetrics} from '../public/value.js';
import {valueFixture} from './value-sample.mjs';

function read(file,count) {
  const start=performance.now(),db=new DatabaseSync(file,{readOnly:true});
  try {
    const rows=valueHistory(db,'KS');
    const parsed=performance.now();
    assert.equal(valueMetrics(rows,count).rows.length,count);
    return [Math.round(parsed-start),Math.round(performance.now()-parsed)];
  } finally {db.close();}
}
if(!isMainThread) parentPort.postMessage(read(...workerData));
else for(const count of [100,1000,10000]) {
  const dir=mkdtempSync(join(tmpdir(),'decision-bench-')),file=join(dir,'workflow.sqlite'),copy=join(dir,'backup.sqlite');
  try {
    const db=openBoard(dir),cpu=process.cpuUsage(),start=performance.now();
    const write=db.prepare('INSERT INTO settings(key,value) VALUES(?,?)');
    let previous='';
    // Bulk seed synthetic receipts to measure reads independently of manager entry.
    db.exec('BEGIN');
    for(let i=0;i<count;i++) {
      const [r]=valueCandidates(...valueFixture(i));
      const row={...r,site:'KS',version:i+1,previous,postings:[r.job+'/6200'],at:r.closed,login:'reviewer',reason:'benchmark',request:r.token};
      previous=hash('sha256',JSON.stringify(row));
      write.run('value:v1:'+String(i+1).padStart(9,'0'),JSON.stringify({...row,checksum:previous}));
    }
    write.run('valueHead:v1',previous);db.exec('COMMIT');
    await backup(db,copy);db.close();
    const restore=read(copy,count);
    const t=performance.now();
    const parallel=await Promise.all(Array.from({length:4},async()=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:[file,count]});
      return (await once(worker,'message'))[0];
    }));
    const usage=process.cpuUsage(cpu);
    console.log({count,bytes:statSync(file).size,restore,parallel,concurrentMs:Math.round(performance.now()-t),
      wallMs:Math.round(performance.now()-start),cpuMs:Math.round((usage.user+usage.system)/1000),rssMiB:Math.round(process.memoryUsage().rss/1048576)});
  } finally {rmSync(dir,{recursive:true,force:true});}
}
