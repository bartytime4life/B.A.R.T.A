import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reportAhead} from '../lib/report-ahead.mjs';
import {writeDemo} from '../lib/demo.mjs';
import {readSnapshot} from '../lib/reader.mjs';
import {buildReport} from '../src/report.mjs';

test('real worker agrees with the independent owner read and never reuses a generation',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ahead-')), root=join(dir,'site');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeDemo(root);
  const w=new Worker(new URL('../lib/report-worker.mjs',import.meta.url),{workerData:root});
  const ahead=reportAhead(root,()=>w);
  t.after(()=>ahead.close());
  const done=once(w,'message');
  ahead.prepare();
  w.ref();
  await done;
  const snapshot=readSnapshot(root),report=buildReport(snapshot);
  assert.deepEqual(ahead.take(snapshot,report.today),report);
  assert.equal(ahead.take(snapshot,report.today),undefined);
});

test('bounded speculation discards changed inputs, midnight, invalidation and worker failures',()=>{
  let sent=0,w;
  const a=reportAhead('fixture',()=>w=Object.assign(new EventEmitter(),{
    unref(){},async terminate(){},postMessage(id){sent++;this.id=id}
  }));
  const snapshot={events:[{rev:1}],site:{site:'sample'}};
  const send=()=>w.emit('message',{generation:w.id,snapshot,report:{today:'day'}});
  a.prepare();a.prepare();assert.equal(sent,1);
  a.invalidate();send();assert.equal(a.take(snapshot,'day'),undefined);
  a.prepare();send();assert.equal(a.take({...snapshot,events:[{rev:2}]},'day'),undefined);
  a.prepare();send();assert.equal(a.take(snapshot,'tomorrow'),undefined);
  a.prepare();const old=w;
  w.emit('error',new Error('fixture interruption'));
  a.prepare();assert.notEqual(w,old);
  send();assert.deepEqual(a.take(snapshot,'day'),{today:'day'});
  a.close();a.prepare();assert.equal(sent,5);
});
