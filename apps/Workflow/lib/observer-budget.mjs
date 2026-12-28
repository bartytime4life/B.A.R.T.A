// Pure scheduling policy. No business decisions and no clock updates.
const hour=3600000;
export function budget({interval=5000,minDelay=2000,maxBatches=4,maxMs=50}={}) {
  if(![5000,15000,60000].includes(interval)||![minDelay,maxBatches,maxMs].every(Number.isSafeInteger)||
     minDelay<1000||minDelay>5000||maxMs<1||maxMs>50||maxBatches<1||maxBatches>4)
    throw Error('Check observer policy limits.');
  let hold=0,fast=0,prior=Infinity;
  return function decide(feeds,now,{cpu,freeMiB,lag,interactive=false,responseMs=0,msPerFile,arrivals=0}={}) {
    if(![cpu,freeMiB,lag,msPerFile,arrivals,now,responseMs].every(Number.isFinite)||
       responseMs<0||cpu<0||cpu>1||freeMiB<0||lag<0||msPerFile<=0||arrivals<0||!feeds.length)
      return {mode:'unknown',warning:'UNKNOWN',delay:interval,batches:1,ms:Math.min(15,maxMs)};
    const age=Math.max(...feeds.map(f=>now-f.oldestCheck).filter(Number.isFinite),0);
    const files=Math.max(...feeds.map(f=>f.batches||0));
    const pending=Math.max(...feeds.map(f=>f.pending||0));
    const growing=pending>prior;prior=pending;
    const failed=feeds.some(f=>['retry','quarantined'].includes(f.state));
    const unknown=feeds.some(f=>!Number.isFinite(f.oldestCheck)||f.oldestCheck>now);
    if(cpu>.85||freeMiB<512||lag>150||responseMs>=150) hold=4;
    else if(cpu<.7&&freeMiB>768&&lag<80&&responseMs<50) hold=Math.max(0,hold-1);
    if(files+arrivals>=560||pending>3||age>=3300000) fast=8;
    else fast=Math.max(0,fast-1);
    // A slow local read is independent of timer drift. Preserve at least
    // one indivisible operation and continue normal publisher rotation.
    interactive=interactive||responseMs>=50;
    const mode=hold?'constrained':interactive?'interactive':fast?'catch-up':'normal';
    const batches=Math.min(maxBatches,hold?1:interactive?2:4);
    const ms=Math.min(maxMs,hold?12:interactive?20:50);
    const delay=hold?interval:fast?minDelay:pending?5000:interval;
    const slots=Math.min(batches,Math.ceil(ms/msPerFile));
    // Planning estimate for the busiest feed. Include a 5-minute lead.
    const capacity=Math.floor(3300000*slots/(feeds.length*(delay+slots*msPerFile)));
    // Arrivals consume an admission and subsequently occupy audit slots.
    // Subtract outstanding work conservatively. This can overcount due checks.
    const margin=capacity-files-arrivals-pending;
    const warning=failed?'RECOVERY REQUIRED':age>=hour?'OVERDUE':unknown?'UNKNOWN':
      hold?'RESOURCE CONSTRAINED':margin<0||age>=3480000?'DEADLINE AT RISK':
      growing&&pending>batches*2?'BACKLOG GROWING':margin<capacity*.2?'APPROACHING LIMIT':'HEALTHY';
    const pressure=hold?'resource':interactive?'interactive':fast?'audit reserve':'baseline';
    return {mode,delay,batches,ms,warning,capacity,margin,age,files,pressure,
      pending,projectedBusyMs:slots*msPerFile,overBudget:msPerFile>ms,
      hoursToLimit:arrivals>0?Math.max(0,margin/arrivals):null};
  };
}
