// Synthetic register benchmark. Approval and stock reads are isolated stubs.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {custodyRegister} from '../lib/custody.mjs';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'custody-lab-')),db=openBoard(dir),board=new Board(db);
try {
  const ctx={site:'lab',login:'alex',proof:()=>({revision:1}),decisions:[]};
  const start=performance.now(),cpu=process.cpuUsage(),times=[];
  for(let n=1;n<=10000;n++) {
    const id='T'+n;
    ctx.decisions=[{id,state:'approved',receipt:id,source:'MOVE EMP/A HUT/B SKU '+id+' EACH 10 10',
      proposer:'alex',approver:'sam',limitCents:10000}];
    const at=performance.now();
    board.transaction(()=>custodyRegister(db,ctx,{site:'lab',login:'alex',id,key:id,ref:id,version:0,action:'reserve'}));
    times.push(performance.now()-at);
    if([100,1000,10000].includes(n)) {
      const before=performance.now(),view=custodyRegister(db,ctx);
      assert.equal(view.rows.length,n);
      const read=performance.now()-before,usage=process.cpuUsage(cpu);
      console.log(JSON.stringify({n,totalMs:Math.round(performance.now()-start),readMs:+read.toFixed(2),
        p95Ms:+[...times].sort((a,b)=>a-b)[Math.ceil(n*.95)-1].toFixed(3),
        cpuMs:Math.round((usage.user+usage.system)/1000),rssMiB:Math.round(process.memoryUsage.rss()/1048576),
        dbBytes:db.prepare('SELECT page_count*page_size AS bytes FROM pragma_page_count, pragma_page_size').get().bytes}));
    }
  }
} finally {db.close();rmSync(dir,{recursive:true,force:true});}
