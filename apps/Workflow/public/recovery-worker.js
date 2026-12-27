import { optimizeRecovery } from './optimizer.js';

self.onmessage=({data:{input,options}})=>{
  try {
    const start=performance.now();
    const current=optimizeRecovery(input,options,(n,max)=>self.postMessage({progress:Math.round(n/max*40)}));
    const waits=[0,60,240,480,1440,4320,10080];
    const next=input?Math.min(...input.s.people.flatMap(p=>p.shifts.map(([a])=>Math.ceil((Date.parse(input.s.start)-input.now)/60000)+a)).filter(x=>x>0)):1440;
    if(Number.isFinite(next)&&!waits.includes(next)) waits.push(next);
    waits.sort((a,b)=>a-b);
    const timeline=[];
    for(const wait of waits) {
      if(performance.now()-start>7000) break;
      const result=wait===options.wait?current:optimizeRecovery(input,{...options,wait},undefined,1000);
      const b=result.best;
      timeline.push({wait,id:b?.id,onTime:b?.onTime,cost:b?.cost,net:b?.net,expired:result.rejected.filter(x=>x.why==='Window closed').map(x=>x.id),partial:result.timedOut});
      self.postMessage({progress:40+Math.round(timeline.length/waits.length*60)});
    }
    self.postMessage({result:{...current,timeline,incomplete:timeline.length<waits.length}});
  } catch(e) {self.postMessage({error:e.message});}
};
