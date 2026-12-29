import {budget} from './observer-budget.mjs';
import {freemem} from 'node:os';
import {hash} from 'node:crypto';
import {observePublisher} from '../src/reader.mjs';
import ownership from '../docs/alignment/ownership.json' with {type:'json'};
const digest=x=>hash('sha256',JSON.stringify(x));
const modules=ownership.modules;
const period=60*60*1000;
// Five minutes of lead time for the recurring timer only. Never extend a deadline.
const lead=5*60*1000;

// Only fingerprints and counts enter the local board. No raw publisher rows.
// A single Board writer atomically advances each module independently.
// Without compact, histories stay in settings, which earlier versions can open.
export function observer(db,board,root,site,{compact:compactNew=true}={}) {
  const get=db.prepare('SELECT value FROM settings WHERE key=?');
  const put=db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)');
  const key='observe:v1:'+site.site+':';
  // Fixed bound of one cursor per publisher. Compare exact database bytes
  // before skipping re-decoding. Never expose mutable cursor state to callers.
  const cached=new Map();
  function read(k) {
    const row=get.get(key+k);
    if(!row) return;
    const prior=cached.get(k);
    if(prior&&prior.value===row.value) return prior.data;
    const {data,proof}=JSON.parse(row.value);
    if(proof!==digest([key+k,data])) throw Error('Check observer backup.');
    if(modules.includes(k)) cached.set(k,{value:row.value,data});
    return data;
  }
  function save(k,data) {
    // Serialize the large cursor once. Preserve the v1 proof and wire bytes.
    const json=JSON.stringify(data);
    const proof=hash('sha256','['+JSON.stringify(key+k)+','+json+']');
    const value='{"data":'+json+',"proof":"'+proof+'"}';
    put.run(key+k,value);
    // Rollbacks invalidate this entry through the byte comparison above.
    if(modules.includes(k)) cached.set(k,{value,data});
  }
  const current=id=>read(id)??{id,state:'unseen',files:{},count:0,failures:0,sequence:0};
  // Only fresh histories use compact heads. Never silently convert a v1 feed.
  function compact(create) {
    if(create) db.exec(`CREATE TABLE IF NOT EXISTS observer_heads(
      identity BLOB PRIMARY KEY CHECK(length(identity)=32),
      revision INTEGER NOT NULL CHECK(revision>0),
      proof BLOB NOT NULL CHECK(length(proof)=32)
    ) STRICT, WITHOUT ROWID`);
    const find=db.prepare('SELECT revision,proof FROM observer_heads WHERE identity=?');
    const write=db.prepare('INSERT OR REPLACE INTO observer_heads VALUES(?,?,?)');
    const identity=k=>hash('sha256',key+k,'buffer');
    const proof=(k,n)=>Buffer.from(digest([key+k,n]),'hex');
    return {
      get(k) {
        const row=find.get(identity(k));
        if(!row) return 0;
        if(!Number.isSafeInteger(row.revision)||!proof(k,row.revision).equals(row.proof))
          throw Error('Invalid revision evidence.');
        return row.revision;
      },
      put(k,n) {write.run(identity(k),n,proof(k,n));}
    };
  }
  const sampled=new Map();
  // Cooperate between consecutive feeds as well as consecutive batches.
  // Only the slice path participates. No transaction spans an await.
  let nextPoll=0;
  // At most one checked manifest per feed. Every read still checks exact
  // manifest bytes, identity, directory membership, file stamps and sizes.
  const tokens=new Map(modules.map(id=>[id,{}]));
  // Each committed cursor contains exactly one journal entry per admitted file.
  // Keep the explicit membership check in tick for legacy or damaged cursors.
  function summary({files,wave,compactHeads,...s}) {return {...s,batches:s.sequence};}
  function tick(id,now=Date.now(),retry=false,remaining) {
    if(!modules.includes(id)) throw Error('Unknown publisher.');
    const s=current(id);
    if(!retry&&(s.state==='quarantined'||now<s.retryAt)) return summary(s);
    let reason='Inspect site, manifest, file size and batch sequence.';
    try {
      const source=observePublisher(root,site,id,remaining?.token);
      const interval=remaining?.scheduled?period-lead:period;
      let matched=0,minimum=Infinity,second=Infinity,earliest;
      reason='Restore and reconcile missing or replaced publication history.';

      // Freeze a finite group of new files per record type. Later appends
      // cannot repeatedly jump ahead of a different type in filename order.
      const limits={};
      let pending=0,first,queued,verify,oldest,turn=0;
      for(const b of source.entries) {
        const f=s.files[b.name];
        if(f&&f.sha!==b.sha256) throw Error();
        if(!f) {
          pending++;
          first??=b;
          limits[b.type]=b.sequence; // Reader guarantees ascending, contiguous numbers.
          if(b.sequence<=s.wave?.[b.type]) queued??=b;
        }
        else {
          matched++;
          // The minimum can move only if we replace that exact file. Equal
          // times must survive replacing either member of a tie.
          if(f.checked<minimum) {
            second=minimum;minimum=f.checked;earliest=b;
          } else second=Math.min(second,f.checked);
          if(f.records!==b.records) throw Error();
          turn=Math.max(turn,f.turn??0);
          if(f.stamp!==b.stamp||now-f.checked>=interval||now<f.checked) {
            pending++;
            // Rank by successful visit, even with equal or reversed clocks.
            // Legacy entries predate numbered visits. Break legacy ties by
            // checked time, then keep the reader's deterministic name order.
            if(!oldest||(f.turn??0)<(oldest.turn??0)||
               ((f.turn??0)===(oldest.turn??0)&&f.checked<oldest.checked)) {
              verify=b;
              oldest=f;
            }
          }
        }
      }
      if(matched!==s.sequence||matched!==Object.keys(s.files).length) throw Error();
      // Alternate only under contention. Retry keeps the last committed lane.
      const chosen=queued??first;
      const wave=queued?s.wave:limits;
      const batch=verify&&chosen&&s.rechecked?chosen:verify??chosen;
      const rechecked=!!batch&&batch===verify;
      if(!batch&&s.state==='observed') {
        source.stable();
        const idle=summary({...s,at:now,read:0,added:0,bytes:0});
        sampled.set(id,idle);
        return idle;
      }
      if(batch&&remaining&&(batch.records>remaining.records||batch.bytes>remaining.bytes)) return null;
      sampled.delete(id);
      reason='Verify checksum, schema, revisions and local evidence before retry.';
      return board.transaction(()=>{
        let count=s.count,sequence=s.sequence,receipt=s.receipt;
        const files=Object.assign(Object.create(null),s.files);
        const compactHeads=s.compactHeads??(compactNew&&sequence===0);
        if(batch) {
          const checking=!!files[batch.name];
          // Rechecks start from the archived first revision of each ID.
          // A batch that starts entirely at revision one needs only one
          // authenticated flag. Legacy and mixed batches retain per-ID seeds.
          const zero=checking&&files[batch.name].startsAtOne===true;
          const seeds=new Map();
          const heads=new Map(),prefix=id+':head:';
          const index=!checking&&compactHeads?compact(sequence===0):null;
          const revisions={
            get(k) {
              if(!heads.has(k)) {
                const previous=checking?(zero?0:read(id+':first:'+batch.name+':'+digest(k))):index?index.get(prefix+digest(k)):read(prefix+digest(k))??0;
                if(!Number.isSafeInteger(previous)) throw Error('Missing historical revision.');
                if(!checking) seeds.set(k,previous);
                heads.set(k,previous);
              }
              return heads.get(k);
            },
            set(k,v) {
              heads.set(k,v);
            }
          };
          source.visit(batch,revisions,()=>{});
          const startsAtOne=checking?zero:[...seeds.values()].every(n=>n===0);
          if(!checking) {
            if(!startsAtOne) for(const [k,n] of seeds) save(id+':first:'+batch.name+':'+digest(k),n);
            for(const [k,v] of heads) (index?index.put:save)(prefix+digest(k),v);
            count+=batch.records;
            receipt=digest([site.site,id,receipt??null,batch.name,batch.sha256,count]);
            save(id+':journal:'+ ++sequence,{name:batch.name,sha:batch.sha256,count,receipt});
          }
          if(!Number.isSafeInteger(turn+1)) throw Error('Observer visit limit.');
          files[batch.name]={turn:turn+1,startsAtOne,sha:batch.sha256,stamp:batch.stamp,checked:now,records:batch.records};
          pending--;
        }
        source.stable();
        const next={id,files,wave,compactHeads,count,sequence,receipt:receipt??null,pending,failures:0,
          state:pending?'catching up':'observed',at:now,read:batch?.records??0,added:rechecked?0:batch?.records??0,
          rechecked,bytes:batch?.bytes??0,oldestCheck:Math.min(now,batch===earliest?second:minimum)};
        save(id,next);
        // Resume after the last publisher with a committed timer batch.
        // No separate checkpoint transaction, no writes for an idle visit.
        if(batch&&remaining?.scheduled) save('rotation',id);
        return summary(next);
      });
    } catch {
      sampled.delete(id);
      const failures=s.failures+1;
      const next={...s,state:failures>=3?'quarantined':'retry',failures,reason,attempt:now,
        pending:null,read:null,added:0,bytes:null,retryAt:now+Math.min(300000,5000*2**Math.min(6,failures-1))};
      board.transaction(()=>save(id,next));
      return summary(next);
    }
  }
  // Never yield inside a transaction. One indivisible batch can overrun ms.
  async function slice(id,{batches=4,records=20000,bytes=16777216,ms=50}={},
                       allowed=()=>true,clock=Date.now,scheduled=false) {
    if(![batches,records,bytes,ms].every(n=>Number.isSafeInteger(n)&&n>0)||
       batches>16||records<10000||records>160000||bytes<8388608||bytes>134217728||ms>500)
      throw Error('Check observation budget.');
    if(scheduled && nextPoll && performance.now()-nextPoll<2)
      await new Promise(resolve=>setImmediate(resolve));
    const start=performance.now(),work=[],token=tokens.get(id);
    let last;
    for(let i=0;i<batches;i++) {
      if(i) {
        // Give timers and socket reads a poll opportunity after a costly batch.
        await new Promise(resolve=>setImmediate(resolve));
        if(nextPoll) await new Promise(resolve=>setImmediate(resolve));
      }
      if(!allowed()||(i&&performance.now()-start>=ms)) break;
      const began=performance.now();
      const v=tick(id,clock(),false,{records,bytes,token,scheduled});
      const end=performance.now();
      nextPoll=end-began>=8?end:0;
      if(!v) break;
      last=v;
      if(!['observed','catching up'].includes(v.state)||!v.read) break;
      work.push(v);
      records-=v.read;
      bytes-=v.bytes;
      if(!v.pending||!records||!bytes) break;
    }
    return {work,last,elapsed:performance.now()-start};
  }
  let plan;
  let timer,index=0,delay=0,owner,version=0,fault=false;
  function stop() {clearTimeout(timer);timer=null;owner=null;version++;}
  function status() {
    const now=Date.now();
    const feeds=modules.map(id=>{
      const f=sampled.get(id)??summary(current(id));
      const age=now-f.oldestCheck;
      const audit=!['observed','catching up'].includes(f.state)||!Number.isFinite(age)||age<0?
        'unknown':age>=period?'due':age>=period-lead?'approaching':'within';
      return {...f,audit};
    });
    return {running:!!timer,version,delay,owner,fault,feeds,...(plan?{policy:{...plan}}:{})};
  }
  function start(login,interval,authorized,options) {
    if(timer||![5000,15000,60000].includes(interval)) throw Error('Check observation interval.');
    const decide=options?budget({...options,interval}):null;
    let lastCPU=process.cpuUsage(),lastTime=performance.now(),due=lastTime,cost=10;
    plan=undefined;
    const previous=read('rotation');
    if(previous!==undefined&&!modules.includes(previous)) throw Error('Check observer rotation.');
    if(previous!==undefined) index=(modules.indexOf(previous)+1)%modules.length;
    owner=login;delay=interval;version++;fault=false;
    const epoch=version;
    const active=()=>epoch===version&&authorized();
    async function cycle() {
      try {
        if(!active()) {if(epoch===version) stop();return;}
        timer=true;
        if(decide) {
          const t=performance.now(),cpu=process.cpuUsage(lastCPU);
          lastCPU=process.cpuUsage();
          plan=decide(status().feeds,Date.now(),{
            cpu:Math.min(1,(cpu.user+cpu.system)/(1000*Math.max(1,t-lastTime))),
            freeMiB:freemem()/1048576,lag:Math.max(0,t-due),msPerFile:cost,
            interactive:!!options.interactive?.(),arrivals:options.arrivals??0,
            responseMs:options.responseMs?.()??0
          });
          lastTime=t;
        }
        const {last,elapsed,work}=await slice(modules[index++%modules.length],plan??{},active,Date.now,true);
        if(work.length) cost=.8*cost+.2*elapsed/work.length;
        if(epoch!==version) return;
        if(!authorized()) return stop();
        delay=plan?.delay??(last?.pending?5000:interval);
        due=performance.now()+delay;
        timer=setTimeout(cycle,delay).unref();
      } catch {if(epoch===version) {fault=true;stop();}}
    }
    cycle();
  }
  return {status,start,stop,tick,slice};
}
