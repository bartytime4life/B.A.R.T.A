// Real observer + virtual five-second post-work timer, all four feeds.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const load=p=>import(pathToFileURL(resolve(p+'.mjs')));
const {publications}=await load('scripts/observer-fixture'),{observer}=await load('lib/observer'),{Board}=await load('lib/board'),{openBoard}=await load('lib/storage'),{readSnapshot}=await load('lib/reader');
const adaptive=process.argv[2]==='adaptive';
const make=adaptive?(await load('lib/observer-budget')).budget:null;
const cases=process.argv[3]?JSON.parse(process.argv[3]):[[680,0],[1000,0],[1100,60],[1400,60]];
for(const [n,rate] of cases){
 const tmp=mkdtempSync(join(tmpdir(),'capacity-')),root=join(tmp,'site'),db=openBoard(join(tmp,'home'));
 try{
 const {site,append}=publications(root);
 for(let i=14;i<n;i++)append(i);
 const s=observer(db,new Board(db),root,site),ids=s.status().feeds.map(f=>f.id);
 const start=10000000,age={},old={},counts={},late={},traces=[];
 for(const id of ids){
  let v,j=0;
  do{
   v=s.tick(id,start-3300000+Math.floor(j++*3300000/n));
   assert.ok(v.read);
  }while(v.pending);
  if(id==='desk')assert.equal(j,n);
  age[id]=0;counts[id]=0;old[id]=v.oldestCheck;
 }
 const decide=adaptive?make({}):null;
 let cost=10,visits=0,busy=0;
 const warnings={},modes={};
 let t=start,i=0,incoming=0,accepted=0,delay=0;
 while(t<start+10800000){
  const id=ids[i++%4];
  while(rate&&t-start>=(incoming+1)*3600000/rate)append(100000+ ++incoming);
  const plan=decide?decide(s.status().feeds,t,{cpu:0.2,freeMiB:2048,lag:0,msPerFile:cost,arrivals:rate}):{delay:5000,mode:'fixed',warning:'UNAVAILABLE'};
  const v=await s.slice(id,plan,()=>true,()=>Math.floor(t),true);
  assert.ok(['observed','catching up'].includes(v.last.state));
  const end=t+v.elapsed;
  age[id]=Math.max(age[id],end-old[id]);
  if(age[id]>3600000)late[id]??=Math.round(end-start);
  old[id]=v.last.oldestCheck;
  for(const b of v.work)if(b.rechecked)counts[id]++;else {assert.equal(id,'desk');delay=Math.max(delay,end-start- ++accepted*3600000/rate)}
  if(id==='desk')traces.push([Math.round(t-start),v.work.length,v.last.pending,Math.round(end-old[id]),+v.elapsed.toFixed(2),incoming-accepted]);
  if(v.work.length)cost=.8*cost+.2*v.elapsed/v.work.length;
  visits++;busy+=v.elapsed;
  modes[plan.mode]=(modes[plan.mode]||0)+1;
  warnings[plan.warning]=(warnings[plan.warning]||0)+1;
  t=end+plan.delay;
 }
 const snap=readSnapshot(root);
 for(const id of ids){
  age[id]=Math.max(age[id],start+10800000-old[id]);
  let v;do{v=s.tick(id,Math.floor(t));assert.ok(v.pending!==null)}while(v.pending);
  assert.equal(snap.feeds[id].state,'verified');
  assert.equal(v.count,snap.events.filter(e=>e.module===id).length);
 }
 console.log(JSON.stringify({n,rate,visits,busy,modes,warnings,age,late,counts,accepted,incoming,delay,traces}));
 }finally{db.close();rmSync(tmp,{recursive:true,force:true})}
}
