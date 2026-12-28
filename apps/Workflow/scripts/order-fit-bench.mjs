// Independent calendars. Never combine counts into a single capacity promise.
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import {compareFit,fitDefaults,fitReceipt} from '../public/order-fit.js';
import {sampleNetwork} from '../public/twin-sample.js';
import {scheduleTwin} from '../public/twin.js';
import {validatePlan} from '../public/feasible.js';
import assert from 'node:assert/strict';

function profile(name,n,run) {
  const start=performance.now(),before=process.resourceUsage(),times=[];
  for(let i=0;i<n;i++) {
    const t=performance.now();
    run(i);
    times.push(performance.now()-t);
  }
  const elapsed=performance.now()-start,after=process.resourceUsage();
  times.sort((a,b)=>a-b);
  const cpu=(after.userCPUTime-before.userCPUTime+after.systemCPUTime-before.systemCPUTime)/1000;
  console.log({name,n,elapsed,cpu,peakMiB:after.maxRSS/1024,blocks:after.fsWrite-before.fsWrite,
    p50p95p99:[.50,.95,.99].map(q=>times[Math.ceil(q*n)-1])});
}
if(isMainThread) {
  profile('comparison',100,i=>compareFit({...fitDefaults(),price:5000+i}));
  profile('receipt',10,()=>fitReceipt(fitDefaults(),'service'));
  const start=performance.now();
  const results=await Promise.all(Array.from({length:4},()=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url));
    w.once('message',resolve);
    w.once('error',reject);
  })));
  assert.equal(new Set(results).size,1);
  console.log('4 parallel receipts incl startup',performance.now()-start);
  for(const n of [100,1000,10000,100000]) {
    profile(n+' orders / independent calendars of 20',n/20,i=>{
      const s=sampleNetwork();
      s.orders=Array.from({length:20},(_,j)=>({...s.orders[j%3],id:'Job-'+(i*20+j),qty:2}));
      for(const l of s.lots) l.qty*=4;
      const plan=scheduleTwin(s);
      validatePlan(s,plan);
    });
  }
} else parentPort.postMessage(JSON.stringify(fitReceipt(fitDefaults(),'service')));
