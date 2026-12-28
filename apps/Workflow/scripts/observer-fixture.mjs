import {hash} from 'node:crypto';
import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {writeDemo} from '../lib/demo.mjs';

// Caller supplies a new empty workspace. Fixture only.
export function publications(root,n=0) {
  const {site,events}=writeDemo(root);
  const {batch,...seed}=events.find(e=>e.type==='demand_signal');
  const dir=join(root,'outbox','desk'),path=join(dir,'manifest.json');
  const manifest=JSON.parse(readFileSync(path));
  let index=manifest.files.filter(f=>f.name.startsWith('desk.demand_signal.')).length;
  function append(start,length=1,rev=1) {
    const name='desk.demand_signal.'+String(++index).padStart(6,'0')+'.jsonl';
    let body='';
    for(let i=start;i<start+length;i++) {
      const id='DS-'+(1000000+i);
      body+=JSON.stringify({...seed,id,rev,record:{...seed.record,id,qty:1+i%200,item:'BIKE-'+i%311}})+'\n';
    }
    const file=join(dir,name);
    writeFileSync(file,body,{flag:'wx'});
    manifest.files.push({name,bytes:Buffer.byteLength(body),records:length,sha256:hash('sha256',body)});
    writeFileSync(path,JSON.stringify(manifest));
    return file;
  }
  for(let i=0;i<n;i+=1000) append(i,Math.min(n-i,1000));
  return {append,site};
}
