// Isolated synthetic data. The SQLite replay below tests infrastructure,
// independently of the bounded manager workflow measured first.
import { DatabaseSync,backup } from 'node:sqlite';
import { mkdtempSync,rmSync,statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openBoard } from '../lib/storage.mjs';
import { Board } from '../lib/board.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { fabric,fabricSource } from '../lib/fabric.mjs';
import assert from 'node:assert/strict';

for(const size of [100,1000,4000]) {
  const db=openBoard(),board=new Board(db),snap=demoSnapshot();
  const seed=snap.events.find(e=>e.type==='shipment');
  const extra=size-fabricSource(snap).events.length;
  for(let i=0;i<extra;i++){
    const id='SH-'+(20000+i);
    snap.events.push({...seed,id,rev:1,record:{...seed.record,id,status:'cancelled'}});
  }
  const run=(action,version,token)=>board.transaction(()=>fabric(db,snap,'lead',{action,version,token,login:'lead'}));
  const start=performance.now(),p=run('preview',0),ready=performance.now();
  let state=run('stage',0,p.token);
  while(state.queue) state=run('advance',state.version);
  const end=performance.now();
  assert.equal(fabric(db,snap,'lead').duplicates,size);
  console.log({size,previewMs:ready-start,drainMs:end-ready,retryMs:performance.now()-end});
  db.close();
}
const dir=mkdtempSync(join(tmpdir(),'sync-load-')),file=join(dir,'queue.sqlite');
const db=new DatabaseSync(file);
try {
  db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  const put=db.prepare('INSERT OR IGNORE INTO settings VALUES(?,?)');
  const payload=fabricSource(demoSnapshot()).events.map(e=>JSON.stringify(e));
  let start=0;
  for(const n of [10000,100000,1000000,...(process.argv.includes('--stress')?[10000000]:[])]) {
    const t=performance.now(),cpu=process.cpuUsage();
    db.exec('BEGIN');
    for(let i=start;i<n;i++) put.run('fabric:v1:event:'+i,payload[i%payload.length]);
    db.exec('COMMIT');
    const end=performance.now(),used=process.cpuUsage(cpu);
    db.exec('BEGIN');
    for(let i=n-10000;i<n;i++) assert.equal(put.run('fabric:v1:event:'+i,payload[i%payload.length]).changes,0);
    db.exec('COMMIT');
    const copied=join(dir,'backup-'+n),a=performance.now();
    await backup(db,copied);
    const b=performance.now(),copy=new DatabaseSync(copied,{readOnly:true});
    assert.equal(copy.prepare('SELECT count(*) n FROM settings').get().n,n);copy.close();
    console.log({n,added:n-start,writeMs:end-t,cpuMs:(used.user+used.system)/1000,duplicate10kMs:a-end,
      copyMs:b-a,reopenMs:performance.now()-b,bytes:statSync(file).size,peakKiB:process.resourceUsage().maxRSS});
    start=n;
  }
} finally {db.close();rmSync(dir,{recursive:true,force:true});}
