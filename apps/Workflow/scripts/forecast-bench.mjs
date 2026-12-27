import {sampleNetwork} from '../public/twin-sample.js';
import {drillFeed,projectPulse} from '../public/pulse.js';
import {forecast} from '../public/forecast.js';
import {performance} from 'node:perf_hooks';
for(const count of [3,15,45]) {
  const s=sampleNetwork();
  s.machines[0].down=[];
  const originals=s.orders;
  s.orders=Array.from({length:count},(_,i)=>({...originals[i%3],id:'D-'+(100+i)}));
  const f=drillFeed(s,0,true);
  for(const include of [false,true]) {
    const times=[];
    for(let i=0;i<120;i++) {
      const t=performance.now();
      const r=projectPulse(s,f,null,125);
      if(include) forecast(s,r,f.now,{lead:480,fee:300,rate:125});
      if(i>=20) times.push(performance.now()-t);
    }
    times.sort((a,b)=>a-b);
    console.log(count,include?'Pulse + forecast':'Pulse',times[49].toFixed(3),times[94].toFixed(3),'ms median/p95',
      Math.round(process.memoryUsage().rss/1048576),'MiB process RSS');
  }
}
