import {exercise} from './outcome-cases.mjs';
import {reconcile} from '../lib/reconcile.mjs';
import {strict as assert} from 'node:assert';
// Stream older revisions to isolate the extra projection cost from reader storage.
for(const n of [100,1000,10000,100000,1000000]) {
  const {snapshot,history,now}=exercise(0);
  const [a,b,sale]=snapshot.events;
  snapshot.events=(function*(){
    yield a;yield b;
    for(let rev=1;rev<=n-2;rev++) yield {...sale,rev};
  })();
  const cpu=process.cpuUsage(),t=performance.now();
  const result=reconcile(history,snapshot,now);
  const elapsed=performance.now()-t,usage=process.cpuUsage(cpu);
  assert.equal(result[0].actual,4);
  console.log(n,elapsed.toFixed(2),((usage.user+usage.system)/1000).toFixed(2),Math.round(process.memoryUsage().rss/1048576));
}
