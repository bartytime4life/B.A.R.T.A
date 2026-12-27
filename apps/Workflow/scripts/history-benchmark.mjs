// Synthetic storage sizing only. No customer DB paths or external inputs.
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {historySample} from '../public/history-sample.js';
import {historyAt} from '../public/history-model.js';
import {reliabilityScore} from '../public/reliability.js';
const dir=mkdtempSync(join(tmpdir(),'history-size-')),file=join(dir,'sample.sqlite');
const start=performance.now(),db=new DatabaseSync(file);
try {
  db.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  const add=db.prepare('INSERT INTO settings VALUES(?,?)'),sample=historySample();
  const payload=sample.map(event=>JSON.stringify({site:'bench',event,actor:'demo',accepted:event.recorded,checksum:'0'.repeat(64)}));
  console.log('Open ms',performance.now()-start);
  let prior=0;
  for(const n of [10000,100000,1000000,...(process.argv.includes('--stress')?[10000000]:[])]) {
    const begin=performance.now(),cpu=process.cpuUsage();
    db.exec('BEGIN');
    for(let i=prior;i<n;i++) add.run('history:v1:'+String(i).padStart(8,'0'),payload[i%payload.length]);
    db.exec('COMMIT');
    const elapsed=performance.now()-begin,used=process.cpuUsage(cpu);
    const read=performance.now();
    const page=db.prepare("SELECT value FROM settings WHERE key GLOB 'history:v1:*' ORDER BY key LIMIT 10000").all();
    const query=performance.now()-read;
    const copy=join(dir,n+'.sqlite'),before=performance.now();
    await backup(db,copy);
    const after=performance.now(),restored=new DatabaseSync(copy,{readOnly:true});
    if(restored.prepare('SELECT count(*) n FROM settings').get().n!==n) throw Error('Restore mismatch');
    restored.close();
    console.log({n,added:n-prior,elapsed,cpuMs:(used.user+used.system)/1000,page:page.length,query,bytes:statSync(file).size,
      copyMs:after-before,reopenAndCount:performance.now()-after,peakKB:process.resourceUsage().maxRSS});
    prior=n;
  }
  const end='2027-01-01T00:00:00Z',t=performance.now(),result=historyAt(sample,end,end),mid=performance.now();
  reliabilityScore(result.forecasts);
  console.log({projection:mid-t,score:performance.now()-mid});
} finally {db.close();rmSync(dir,{recursive:true,force:true});}
