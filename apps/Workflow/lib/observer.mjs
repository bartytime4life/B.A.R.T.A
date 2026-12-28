import {hash} from 'node:crypto';
import {observePublisher} from '../src/reader.mjs';
import ownership from '../docs/alignment/ownership.json' with {type:'json'};
const digest=x=>hash('sha256',JSON.stringify(x));
const modules=ownership.modules;
const period=60*60*1000;

// Only fingerprints and counts enter the local board. No raw publisher rows.
// A single Board writer atomically advances each module independently.
export function observer(db,board,root,site) {
  const get=db.prepare('SELECT value FROM settings WHERE key=?');
  const put=db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)');
  const key='observe:v1:'+site.site+':';
  function read(k) {
    const row=get.get(key+k);
    if(!row) return;
    const {data,proof}=JSON.parse(row.value);
    if(proof!==digest([key+k,data])) throw Error('Check observer backup.');
    return data;
  }
  const save=(k,data)=>put.run(key+k,JSON.stringify({data,proof:digest([key+k,data])}));
  const current=id=>read(id)??{id,state:'unseen',files:{},count:0,failures:0,sequence:0};
  const sampled=new Map();
  function summary({files,...s}) {return {...s,batches:Object.keys(files).length};}
  function tick(id,now=Date.now(),retry=false) {
    if(!modules.includes(id)) throw Error('Unknown publisher.');
    const s=current(id);
    if(!retry&&(s.state==='quarantined'||now<s.retryAt)) return summary(s);
    let reason='Inspect site, manifest, file size and batch sequence.';
    try {
      const source=observePublisher(root,site,id);
      const names=new Set(source.entries.map(b=>b.name));
      reason='Restore and reconcile missing or replaced publication history.';
      for(const name of Object.keys(s.files)) if(!names.has(name)) throw Error();
      let pending=0,chosen,verify;
      for(const b of source.entries) {
        const f=s.files[b.name];
        if(f&&f.sha!==b.sha256) throw Error();
        if(!f) {pending++;chosen??=b;}
        else {
          if(f.records!==b.records) throw Error();
          if(f.stamp!==b.stamp||now-f.checked>=period||now<f.checked) {
            pending++;verify??=b;
          }
        }
      }
      // Do not let a long audit cycle starve an append-only publisher.
      const batch=verify&&chosen&&s.rechecked?chosen:verify??chosen;
      const rechecked=!!batch&&batch===verify;
      if(!batch&&s.state==='observed') {
        source.stable();
        const idle=summary({...s,at:now,read:0,added:0,bytes:0});
        sampled.set(id,idle);
        return idle;
      }
      sampled.delete(id);
      reason='Verify checksum, schema, revisions and local evidence before retry.';
      return board.transaction(()=>{
        let count=s.count,sequence=s.sequence,receipt=s.receipt;
        const files={...s.files};
        if(batch) {
          const checking=!!files[batch.name];
          // Rechecks start from the archived first revision of each ID.
          // A batch that starts entirely at revision one needs only one
          // authenticated flag. Legacy and mixed batches retain per-ID seeds.
          const zero=checking&&files[batch.name].startsAtOne===true;
          const seeds=new Map();
          const heads=new Map(),prefix=id+':head:';
          const revisions={
            get(k) {
              if(!heads.has(k)) {
                const previous=checking?(zero?0:read(id+':first:'+batch.name+':'+digest(k))):read(prefix+digest(k))??0;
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
            for(const [k,v] of heads) save(prefix+digest(k),v);
            count+=batch.records;
            receipt=digest([site.site,id,receipt??null,batch.name,batch.sha256,count]);
            save(id+':journal:'+ ++sequence,{name:batch.name,sha:batch.sha256,count,receipt});
          }
          files[batch.name]={startsAtOne,sha:batch.sha256,stamp:batch.stamp,checked:now,records:batch.records};
          pending--;
        }
        source.stable();
        const next={id,files,count,sequence,receipt:receipt??null,pending,failures:0,
          state:pending?'catching up':'observed',at:now,read:batch?.records??0,added:rechecked?0:batch?.records??0,
          rechecked,bytes:batch?.bytes??0,oldestCheck:Object.values(files).reduce((v,f)=>Math.min(v,f.checked),now)};
        save(id,next);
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
  let timer,index=0,delay=0,owner,version=0,fault=false;
  function stop() {clearTimeout(timer);timer=null;owner=null;version++;}
  function status() {
    return {running:!!timer,version,delay,owner,fault,feeds:modules.map(id=>sampled.get(id)??summary(current(id)))};
  }
  function start(login,interval,authorized) {
    if(timer||![5000,15000,60000].includes(interval)) throw Error('Check observation interval.');
    owner=login;delay=interval;version++;fault=false;
    function cycle() {
      try {
        if(!authorized()) return stop();
        const result=tick(modules[index++%modules.length]);
        delay=result.pending?Math.min(interval,5000):interval;
        timer=setTimeout(cycle,delay).unref();
      } catch {fault=true;stop();}
    }
    cycle();
  }
  return {status,start,stop,tick};
}
