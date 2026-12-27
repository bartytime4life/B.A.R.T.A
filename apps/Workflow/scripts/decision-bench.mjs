import { compareRecovery } from '../public/recovery.js';
import { exercise } from '../public/disruptions.js';
import { shiftImpact } from '../public/packing.js';
const scenario=exercise();
console.log(process.version,process.platform,process.arch);
for (const size of [10,100,500]) {
  const lines=Array.from({length:size},(_,i)=>({...scenario.lines[i%2],id:'L'+i}));
  const s={...scenario,lines,target:'L1'};
  for (const [name,run] of [
    ['one queue',()=>shiftImpact(s.minutes,s.down,s.day,lines)],
    ['comparison',()=>compareRecovery(s)]
  ]) {
    const count=run().choices?.length ?? 1;
    const times=[];
    const cpu=process.cpuUsage();
    for(let i=0;i<25;i++){
      const start=performance.now(); run(); times.push(performance.now()-start);
    }
    const spent=process.cpuUsage(cpu);
    times.sort((a,b)=>a-b);
    console.log(size,name,count,'plans, ms p50/p95',times[12].toFixed(2),times[23].toFixed(2),
      'CPU ms/run',((spent.user+spent.system)/25000).toFixed(2),
      'process peak RSS MiB',(process.resourceUsage().maxRSS/1024).toFixed(1));
  }
}
