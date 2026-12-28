// Offline archive experiment only. Input is always a newly generated fictional site.
import fs from 'node:fs';
import {hash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join,resolve,dirname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const load=p=>import(pathToFileURL(resolve(p+'.mjs')));
const {publications}=await load('scripts/observer-fixture'),{readSnapshot}=await load('lib/reader');
const hex=b=>hash('sha256',b),encode=x=>Buffer.from(JSON.stringify(x));
for(const width of [16,64,256]){
 const dir=fs.mkdtempSync(join(tmpdir(),'tree-')),root=join(dir,'source'),vault=join(dir,'objects');
 fs.mkdirSync(vault);
 let objects=0,stored=0;
 function get(id){
  assert.match(id,/^[0-9a-f]{64}$/);const b=fs.readFileSync(join(vault,id));assert.equal(hex(b),id);return b;
 }
 function put(b){
  const id=hex(b),p=join(vault,id);
  if(!fs.existsSync(p)){fs.writeFileSync(p,b,{flag:'wx'});stored+=b.length;objects++}
  get(id);return id;
 }
 const inventory=()=>fs.readdirSync(root,{recursive:true}).filter(n=>fs.lstatSync(join(root,n)).isFile()).map(x=>x.split(sep).join('/')).sort();
 function capture(v,previous=null,interrupt=false){
  const start=performance.now(),items=inventory(),groups=new Map(),parts=[];
  let bytes=0;
  for(const name of items){
   const b=fs.readFileSync(join(root,name));bytes+=b.length;
   const key=name.match(/^(.+)\.(\d{6})\.jsonl$/);
   const group=key?key[1]+'/'+Math.floor((Number(key[2])-1)/width):name;
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push([name,b.length,hex(b),b.toString('base64')]);
  }
  for(const [group,rows] of groups){
    parts.push([group,put(gzipSync(encode(rows),{level:6})),rows.length]);
    if(interrupt)throw Error('Interrupted');
  }
  const id=put(encode({format:1,width,v,previous,parts}));
  fs.writeFileSync(join(dir,v),id,{flag:'wx'});
  return {id,bytes,stored,objects,segments:parts.length,files:items.length,ms:performance.now()-start};
 }
 function recover(id,out){
  const start=performance.now(),map=JSON.parse(get(id)),seen=new Set();
  assert.equal(map.format,1);assert.equal(map.width,width);
  if(map.previous)get(map.previous);
  for(const [,part,count] of map.parts){
   const rows=JSON.parse(gunzipSync(get(part),{maxOutputLength:64000000}));
   assert.equal(rows.length,count);
   for(const [n,size,digest,data] of rows){
    assert.ok(n.split('/').every(p=>/^[a-z0-9_.-]+$/i.test(p)&&p!=='.'&&p!=='..'));
    assert.ok(!seen.has(n));seen.add(n);
    const b=Buffer.from(data,'base64');assert.equal(b.length,size);assert.equal(hex(b),digest);
    if(out){
      const path=join(out,n);fs.mkdirSync(dirname(path),{recursive:true});fs.writeFileSync(path,b,{flag:'wx'});
    }
   }
  }
  return performance.now()-start;
 }
 try{
  const {append}=publications(root,100000);
  for(let i=0;i<900;i++)append(100000+i,1);
  const first=capture('A'),before=readSnapshot(root).events;
  append(0,1,2);assert.throws(()=>capture('B',first.id,true),/Interrupted/);
  assert.ok(!fs.existsSync(join(dir,'B')));
  const last=capture('B',first.id),after=readSnapshot(root);
  const [a,b]=['restoreA','restoreB'].map(x=>join(dir,x));
  recover(first.id,a);assert.deepEqual(readSnapshot(a).events,before);
  const leaf=JSON.parse(get(last.id)).parts.at(-1)[1];
  const held=join(dir,'held');
  for(const id of [last.id,leaf]){
   const path=join(vault,id);fs.renameSync(path,held);
   assert.throws(()=>recover(last.id));
   fs.writeFileSync(path,'damaged');assert.throws(()=>recover(last.id));
   fs.renameSync(path,join(dir,'bad-'+id));fs.renameSync(held,path);
  }
  const scrub=Array.from({length:3},()=>recover(last.id));
  const restore=recover(last.id,b);
  for(const n of inventory())assert.ok(fs.readFileSync(join(root,n)).equals(fs.readFileSync(join(b,n))));
  const restored=readSnapshot(b);assert.deepEqual(restored.events,after.events);
  assert.ok(Object.values(restored.feeds).every(f=>f.state==='verified'));
  console.log(JSON.stringify({width,first,last,scrub,restore,extraBytes:last.stored-first.stored,events:restored.events.length,exact:true,rollback:true,missingRejected:true,corruptRejected:true,interrupt:true}));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
