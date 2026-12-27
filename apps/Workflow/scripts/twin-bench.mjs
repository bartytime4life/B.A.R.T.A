import { sampleNetwork } from '../public/twin-sample.js';
import { scheduleTwin, twinAt } from '../public/twin.js';
for(const size of [1,5,15]){
  const s=sampleNetwork();
  s.orders=Array.from({length:size},(_,i)=>s.orders.map(o=>({...o,id:o.id+'-'+i}))).flat();
  // Scale resources with workload to exercise more than just failed inventory checks.
  if (size>1) {
    for (const lot of s.lots) lot.qty*=size;
    for (const lane of s.routes) lane.limit*=size;
    for (const key of ['machines','people']) {
      const base=s[key];
      s[key]=Array.from({length:Math.min(size,6)},(_,i)=>base.map(x=>({...x,id:x.id+'-'+i}))).flat();
    }
  }
  const p=scheduleTwin(s);
  for(const [key,fn] of [['schedule',()=>scheduleTwin(s)],['replay',()=>twinAt(s,p,100)]]){
    const samples=[];
    const cpu=process.cpuUsage();
    for(let i=0;i<50;i++){
      const t=performance.now(); fn(); samples.push(performance.now()-t);
    }
    const used=process.cpuUsage(cpu);
    samples.sort((a,b)=>a-b);
    console.log(process.version,key,s.orders.length,'orders ·',p.jobs.length,'assigned batches · median / p95 ms',
      samples[24].toFixed(3),samples[47].toFixed(3),'CPU ms/run',((used.user+used.system)/50000).toFixed(3),
      'process peak MiB',(process.resourceUsage().maxRSS/1024).toFixed(1));
  }
}
