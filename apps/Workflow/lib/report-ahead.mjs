import { Worker } from 'node:worker_threads';
import { isDeepStrictEqual } from 'node:util';

// Speculative display preparation only. No waiting requests and one outstanding
// generation. Always compare against the owner's independently verified read.
export function reportAhead(root, make = () => new Worker(
  new URL('./report-worker.mjs', import.meta.url), {workerData:root, execArgv:[], env:{}}
)) {
  let worker, timer, busy=false, result, generation=0, closed=false;
  function drop(w) {
    if (worker!==w) return;
    clearTimeout(timer);
    worker=undefined;
    busy=false;
    result=undefined;
    void w.terminate().catch(()=>{});
  }
  function prepare() {
    if (closed || busy || result) return;
    try {
      if (!worker) {
        const w=worker=make();
        w.on('message', reply=>{
          if(worker!==w || !busy) return;
          clearTimeout(timer);
          busy=false;
          if(reply.generation===generation && reply.snapshot && reply.report) result=reply;
        });
        w.on('error',()=>drop(w));
        w.on('exit',()=>drop(w));
        w.unref();
      }
      busy=true;
      const w=worker;
      timer=setTimeout(()=>drop(w),5000).unref();
      w.postMessage(generation);
    } catch {
      if(worker) drop(worker);
    }
  }
  function invalidate() {
    generation++;
    result=undefined;
  }
  function take(snapshot,today) {
    const candidate=result;
    invalidate();
    if(candidate?.report.today===today && isDeepStrictEqual(snapshot,candidate.snapshot))
      return candidate.report;
  }
  function close() {
    closed=true;
    invalidate();
    if(worker) drop(worker);
  }
  return {prepare,invalidate,take,close};
}
