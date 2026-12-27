import {performance} from 'node:perf_hooks';
import {recoveryDefaults,recoveryFixture,optimizeRecovery} from '../public/optimizer.js';
import {projectPulse,drillFeed} from '../public/pulse.js';
const o=recoveryDefaults();
for(const size of [3,15,45]) {
  const {s}=recoveryFixture(o),orders=s.orders;
  s.orders=Array.from({length:size},(_,i)=>({...orders[i%3],id:'D-'+(100+i)}));
  const f=drillFeed(s,1,true),r=projectPulse(s,f);
  for(const mode of size===3?['dispatch','snapshot','lab']:['dispatch','snapshot']) {
    const times=[],cpu=process.cpuUsage();
    let x;
    for(let i=0;i<34;i++) {
      const start=performance.now();
      x=mode==='dispatch'?projectPulse(s,f):optimizeRecovery(mode==='lab'?null:{s,r,now:f.now},o);
      if(i>=4) times.push(performance.now()-start);
    }
    const usage=process.cpuUsage(cpu);
    times.sort((a,b)=>a-b);
    console.log({size,mode,median:times[14].toFixed(2),p95:times[28].toFixed(2),
      cpuMsPerRun:((usage.user+usage.system)/34000).toFixed(2),processPeakKiB:process.resourceUsage().maxRSS,
      validated:x.validated,eligible:x.ranked?.length,onTime:x.best?.onTime??x.plan?.onTime});
  }
}
