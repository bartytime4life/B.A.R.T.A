import {once} from 'node:events';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {materialLinks} from '../lib/fabric.mjs';
import {configuration} from '../lib/config.mjs';
import {writeDemo} from '../lib/demo.mjs';
import {buildServer} from '../server.mjs';

const timed=fn=>{const t=performance.now();const data=fn();return [data,performance.now()-t];};
for(const n of [100,1000,10000]) {
  const sales=Array.from({length:n},(_,i)=>({id:'DS-'+i}));
  const req=sales.map(({id},i)=>({id:'MR-'+i,sources:[id]}));
  const po=req.map(({id},i)=>({id:'PO-'+i,lines:[{mr:id},{mr:id}]}));
  const gr=po.map(({id},i)=>({id:'GR-'+i,purchase_order:id}));
  const [old,scan]=timed(()=>sales.map(d=>{
    const mr=req.filter(r=>r.sources.includes(d.id)).map(r=>r.id);
    const selected=po.filter(r=>r.lines.some(l=>mr.includes(l.mr))).map(r=>r.id);
    return [mr,selected,gr.filter(r=>selected.includes(r.purchase_order)).map(r=>r.id)];
  }));
  const [indexed,ms]=timed(()=>materialLinks(sales,req,po,gr));
  assert.deepEqual(indexed.map(r=>[r.mr,r.po,r.received]),old);
  console.log({n,scan,ms});
}

const dir=mkdtempSync(join(tmpdir(),'readiness-')),root=join(dir,'site');
let server;
try {
  writeDemo(root);
  server=buildServer(configuration({WORKFLOW_HOME:join(dir,'home'),WORKFLOW_DATA_ROOT:root},false));
  await once(server.listen(0,'127.0.0.1'),'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'reviewer',password:'synthetic local benchmark'})});
  assert.equal(setup.status,200);
  const cookie=setup.headers.get('set-cookie').split(';')[0];
  const times=[];
  for(let batch=0;batch<25;batch++) await Promise.all(Array.from({length:4},async()=>{
    const start=performance.now();
    const res=await fetch(origin+'/api/fabric',{headers:{cookie}});
    assert.equal(res.status,200);
    assert.ok((await res.json()).orders.length);
    times.push(performance.now()-start);
  }));
  times.sort((a,b)=>a-b);
  console.log({requests:times.length,p50:times[49],p95:times[94],p99:times[98]});
} finally {
  server?.close();server?.closeAllConnections();rmSync(dir,{recursive:true,force:true});
}
