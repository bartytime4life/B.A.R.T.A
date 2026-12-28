import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {hash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {backup,DatabaseSync} from 'node:sqlite';
import {observer} from '../lib/observer.mjs';
import {Board} from '../lib/board.mjs';
import {openBoard} from '../lib/storage.mjs';
import {readSnapshot} from '../lib/reader.mjs';
import {publications} from '../scripts/observer-fixture.mjs';
import {exercise} from '../scripts/observer-stress.mjs';

function sample(t,n=0) {
  const dir=mkdtempSync(join(tmpdir(),'fair-')),root=join(dir,'site'),db=openBoard();
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const {site,append}=publications(root,n),board=new Board(db),s=observer(db,board,root,site);
  const key='observe:v1:'+site.site+':desk';
  const cursor=()=>JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get(key).value).data;
  const tick=(now=1)=>s.tick('desk',now,true);
  function drain(now=1) {
    for(let i=0;i<500;i++) {
      const v=tick(now);
      assert.ok(['observed','catching up'].includes(v.state));
      if(!v.pending) return v;
    }
    assert.fail('Did not drain');
  }
  return {db,site,dir,root,board,s,append,tick,drain,cursor,key};
}

test('214 due files, 600 turns at 20 seconds each, every file revisited at least twice',()=>{
  const run=exercise();
  assert.equal(run.coveredAt,214);
  assert.ok(run.visits.every(n=>n>=2));
  assert.equal(run.audits,600);
  assert.ok(run.beforeDrain<=run.initialBytes+65536);
});

test('continuous publication alternates with overdue work through six disk reopens',()=>{
  const run=exercise({incoming:true,reopen:[2,53,180,301,428,519]});
  assert.equal(run.coveredAt,427);
  assert.equal(run.additions,300);
  assert.equal(run.audits,300);
  for(const row of run.trace) assert.equal(row.lane,row.turn%2?'audit':'new');
  assert.equal(run.actual,821);
});

test('new demand files cannot indefinitely overtake waiting material requirements',t=>{
  const {root,tick,append,cursor}=sample(t);
  const names=JSON.parse(readFileSync(join(root,'outbox','desk','manifest.json'))).files.map(b=>b.name);
  for(let i=0;i<names.length;i++) {
    tick();
    append(i);
  }
  assert.deepEqual(Object.keys(cursor().files).sort(),names.sort());
});

test('legacy v1 visits use oldest time first, then stable order under clock rollback',t=>{
  const {db,tick,drain,cursor,key}=sample(t);
  drain();
  const data=cursor(),names=Object.keys(data.files).sort();
  delete data.wave;
  for(const f of Object.values(data.files)) {delete f.turn;f.checked=500;}
  data.files[names.at(-1)].checked=400;
  const proof=hash('sha256',JSON.stringify([key,data]));
  db.prepare('UPDATE settings SET value=? WHERE key=?').run(JSON.stringify({data,proof}),key);
  assert.equal(tick(300).rechecked,true);
  assert.equal(cursor().files[names.at(-1)].checked,300);
  for(let i=1;i<names.length;i++) {
    assert.equal(tick(300-i).rechecked,true);
    assert.equal(cursor().files[names[i-1]].checked,300-i);
  }
});

test('orphan, partial manifest and absent file leave both lanes unchanged until repaired',t=>{
  const {root,tick,drain,append,cursor,s}=sample(t);
  const file=join(root,'outbox','desk','manifest.json');
  drain();
  tick(4000000);
  const before=cursor(),old=readFileSync(file),path=append(6),manifest=readFileSync(file),body=readFileSync(path);
  writeFileSync(file,old);
  assert.equal(tick(4000001).state,'retry');
  writeFileSync(file,'{');
  assert.equal(tick(4000002).state,'retry');
  writeFileSync(file,manifest);
  unlinkSync(path);
  assert.equal(tick(4000003).state,'quarantined');
  for(const field of ['receipt','sequence','count','files','rechecked','wave']) assert.deepEqual(cursor()[field],before[field]);
  assert.equal(s.tick('desk',5000000).state,'quarantined');
  writeFileSync(path,body);
  assert.equal(tick(5000001).added,1);
  assert.equal(tick(5000002).rechecked,true);
  assert.equal(drain(5000002).count,before.count+1);
});

test('all-new IDs need no individual seeds, audit and idle do not expand the journal',t=>{
  const {db,append,drain,cursor,tick,key}=sample(t);
  drain();
  const size=()=>db.prepare('SELECT page_count*page_size n FROM pragma_page_count,pragma_page_size').get().n;
  const rows=kind=>kind==='head'?db.prepare('SELECT count(*) n FROM observer_heads').get().n:db.prepare('SELECT count(*) n FROM settings WHERE key GLOB ?').get(key+':'+kind+':*').n;
  const before=size(),heads=rows('head'),seeds=rows('first');
  for(let i=0;i<10000;i+=1000) append(i,1000);
  const v=drain(),journal=rows('journal');
  assert.equal(rows('head')-heads,10000);
  assert.equal(rows('first'),seeds);
  assert.ok(size()-before<500*10000); // fresh Board, default SQLite pages
  const changes=()=>db.prepare('SELECT total_changes() n').get().n;
  const idle=changes();
  assert.equal(tick(2).read,0);
  assert.equal(changes(),idle);
  assert.equal(drain(4000000).receipt,v.receipt);
  assert.equal(rows('journal'),journal);
  assert.equal(cursor().sequence,journal);
});

test('mixed revision batches retain exact seeds, reject missing evidence and replay from a backup',async t=>{
  const {db,dir,root,site,append,drain,cursor,key,tick}=sample(t,1);
  drain();
  const path=append(0,2,2),manifest=join(root,'outbox','desk','manifest.json');
  const lines=readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  lines[1].rev=1;
  const body=lines.map(e=>JSON.stringify(e)).join('\n')+'\n';
  const m=JSON.parse(readFileSync(manifest));
  Object.assign(m.files.at(-1),{bytes:Buffer.byteLength(body),sha256:hash('sha256',body)});
  writeFileSync(path,body);writeFileSync(manifest,JSON.stringify(m));
  drain();
  assert.equal(cursor().files[basename(path)].startsAtOne,false);
  const seeds=db.prepare('SELECT key,value FROM settings WHERE key GLOB ?').all(key+':first:'+basename(path)+':*');
  assert.deepEqual(seeds.map(r=>JSON.parse(r.value).data).sort(),[0,1]);
  append(0,1,3);
  // append() uses its original in-memory manifest. Keep the mixed file
  // descriptor in the next synthetic publication as well.
  const updated=JSON.parse(readFileSync(manifest));
  updated.files[updated.files.length-2]=m.files.at(-1);
  writeFileSync(manifest,JSON.stringify(updated));
  assert.equal(tick(4000000).rechecked,true);
  const copy=join(dir,'backup.db');
  await backup(db,copy);
  const restored=new DatabaseSync(copy);
  // Close the restored handle before the fixture removes its directory.
  // Windows cannot unlink a database that is still open.
  let good;
  try {
    const r=observer(restored,new Board(restored),root,site);
    assert.equal(r.status().running,false);
    assert.deepEqual(r.tick('desk',4000001),tick(4000001));
    good=drain(4000002);
    let v;
    for(let i=0;i<100;i++) {v=r.tick('desk',4000002);if(!v.pending)break;}
    assert.deepEqual(v,good);
    assert.equal(good.count,readSnapshot(root).events.filter(e=>e.module==='desk').length);
  } finally {
    restored.close();
  }
  db.prepare('DELETE FROM settings WHERE key=?').run(seeds[0].key);
  writeFileSync(path,body);
  let rejected;
  for(let i=0;i<40;i++) {
    rejected=tick(8000000);
    if(rejected.state==='retry') break;
  }
  assert.equal(rejected.state,'retry');
  assert.equal(cursor().receipt,good.receipt);
  db.prepare('INSERT INTO settings VALUES(?,?)').run(seeds[0].key,seeds[0].value);
  assert.equal(drain(8000001).receipt,good.receipt);
});

test('failed commit cannot move the turn, journal or revision head',t=>{
  const {board,db,tick,drain,cursor,append}=sample(t);
  drain();append(99);tick(4000000);
  const before=cursor(),count=()=>db.prepare('SELECT count(*) n FROM settings').get().n,n=count();
  const tx=board.transaction.bind(board);
  board.transaction=fn=>tx(()=>{fn();throw Error('power loss simulation');});
  assert.throws(()=>tick(4000001),/power loss/);
  board.transaction=tx;
  assert.equal(count(),n);
  assert.deepEqual(cursor(),before);
  assert.equal(tick(4000002).added,1);
});

test('slice enforces count, record and byte budgets and yields for revocation',async t=>{
  const {s,append,drain,cursor}=sample(t);
  drain();
  for(let i=0;i<4;i++)append(i*6000,6000);
  const run=(o,auth)=>s.slice('desk',o,auth,()=>2);
  await assert.rejects(run({records:1}),/budget/);
  assert.equal((await run({records:10000,ms:500})).work.length,1);
  assert.equal((await run({batches:1})).work.length,1);
  let active=true;
  setImmediate(()=>{active=false;});
  assert.equal((await run({ms:500},()=>active)).work.length,1);
  assert.equal(cursor().pending,1);
  assert.equal((await run({})).last.pending,0);
  for(let i=0;i<3;i++)append(50000+i*10000,10000);
  const r=await run({ms:500,bytes:8388608});
  assert.ok(r.work.length>=1&&r.work.length<3);
  assert.ok(r.work.reduce((n,x)=>n+x.bytes,0)<=8388608);
});

test('changed publication between batches does not commit a partial second file',async t=>{
  const {append,s,drain,cursor}=sample(t);
  const before=drain();
  append(1);const path=append(2),body=readFileSync(path);
  setImmediate(()=>writeFileSync(path,''));
  const result=await s.slice('desk',{ms:500},()=>true,()=>2);
  assert.equal(result.last.state,'retry');
  assert.equal(cursor().count,before.count+1);
  writeFileSync(path,body);
  assert.equal(drain(6000).count,before.count+2);
});

test('damaged compact proof blocks a revision',t=>{
  const {append,drain,db,tick,cursor}=sample(t,1);
  const start=drain();
  db.exec('UPDATE observer_heads SET proof=zeroblob(32)');
  append(0,1,2);
  assert.equal(tick().state,'retry');
  assert.equal(cursor().receipt,start.receipt);
});

test('SQLite allocation ceiling rolls back uncommitted heads',t=>{
  const {append,drain,db,tick,cursor}=sample(t);
  const v=drain(),pages=db.prepare('PRAGMA page_count').get().page_count;
  append(0,10000);
  db.exec('PRAGMA max_page_count='+pages);
  try {assert.equal(tick().state,'retry');} catch(e) {assert.match(e.message,/full|transaction/);}
  db.exec('PRAGMA max_page_count=1000000');
  assert.equal(cursor().receipt,v.receipt);
  assert.equal(drain().count,v.count+10000);
});

test('failed lazy schema creation rolls back before any cursor advance',t=>{
  const {board,db,tick}=sample(t);
  const original=board.transaction.bind(board);
  board.transaction=fn=>original(()=>{fn();throw Error('interrupt');});
  assert.throws(()=>tick(),/interrupt/);
  assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='observer_heads'").get(),undefined);
  board.transaction=original;
  assert.ok(tick().added);
});

test('stop invalidates pending timer continuation before next batch',async t=>{
  const {s,cursor}=sample(t);
  s.start('lead',5000,()=>true);
  s.stop();
  await new Promise(r=>setImmediate(r));
  assert.equal(s.status().running,false);
  assert.equal(cursor().sequence,1);
});

for(const change of ['unlisted','removed','manifest','same size replacement','new valid batch']){
 test('between yields • '+change,async t=>{
   const {root,s,append,drain,cursor}=sample(t);
   const before=drain();
   append(40);const file=append(41);
   const folder=join(root,'outbox','desk');
   setImmediate(()=>{
     if(change==='unlisted')writeFileSync(join(folder,'other.jsonl'),'x');
     if(change==='removed')unlinkSync(file);
     if(change==='manifest')writeFileSync(join(folder,'manifest.json'),'{');
     if(change==='same size replacement')writeFileSync(file,Buffer.alloc(readFileSync(file).length,32));
     if(change==='new valid batch')append(42);
   });
   const result=await s.slice('desk',{ms:500},()=>true,()=>2);
   if(change==='new valid batch'){
     assert.equal(result.last.state,'observed');
     assert.equal(cursor().count,before.count+3);
   }else{
     assert.equal(result.last.state,'retry');
     assert.equal(cursor().count,before.count+1);
   }
 });
}
test('proof changes invalidate the cursor even after an idle sample',t=>{
 const {db,key,drain,tick}=sample(t);
 drain();tick(2);
 db.prepare("UPDATE settings SET value=json_set(value,'$.proof','bad') WHERE key=?").run(key);
 assert.throws(()=>tick(3),/backup/);
});
test('missing revision head cannot advance a later revision',t=>{
 const {db,drain,append,tick,cursor}=sample(t,1);
 const before=drain();
 db.exec('DELETE FROM observer_heads');
 append(0,1,2);
 assert.equal(tick(2).state,'retry');
 assert.equal(cursor().receipt,before.receipt);
});
test('an interleaved manual tick cannot be lost to cached state',async t=>{
 const {drain,append,s,tick,cursor}=sample(t);
 const before=drain();
 append(10);append(11);append(12);
 setImmediate(()=>tick(3));
 await s.slice('desk',{ms:500},()=>true,()=>4);
 assert.equal(cursor().sequence,before.sequence+3);
 assert.equal(cursor().count,before.count+3);
});

test('timer rotation survives observer replacement without idle writes',async t=>{
 const {db,site,root,board}=sample(t);
 const ids=observer(db,board,root,site).status().feeds.map(f=>f.id);
 for(const id of [...ids,...ids]){
   const next=observer(db,board,root,site);
   next.start('lead',5000,()=>true);next.stop();
   await new Promise(r=>setImmediate(r));
   const marker=JSON.parse(db.prepare("SELECT value FROM settings WHERE key LIKE '%:rotation'").get().value);
   assert.equal(marker.data,id);
 }
});

test('lead time protects the one-hour deadline, ordinary reads stay idle',async t=>{
 const {drain,s,db,tick,cursor}=sample(t);
 const since=Date.now()-3301000;
 const before=drain(since);
 const writes=()=>db.prepare('SELECT total_changes() n').get().n;
 const n=writes();
 assert.equal(tick(since+3301000).read,0);
 assert.equal(s.status().feeds[0].audit,'approaching');
 assert.equal(writes(),n);
 const v=await s.slice('desk',{batches:1},()=>true,()=>since+3301000,true);
 assert.equal(v.last.rechecked,true);
 assert.equal(cursor().receipt,before.receipt);
 const next=await s.slice('desk',{batches:1},()=>false,()=>since+3600001,true);
 assert.equal(next.work.length,0);
 assert.equal(s.status().feeds[0].audit,'approaching');
});

test('failed timer commit cannot skip a publisher',async t=>{
 const {s,db,board}=sample(t);
 const tx=board.transaction.bind(board);
 board.transaction=fn=>tx(()=>{fn();throw Error('lost power')});
 s.start('lead',5000,()=>true);
 await new Promise(r=>setImmediate(r));
 assert.equal(s.status().fault,true);
 assert.equal(db.prepare("SELECT count(*) n FROM settings WHERE key LIKE '%:rotation'").get().n,0);
 board.transaction=tx;
});

import {budget} from '../lib/observer-budget.mjs';
test('controller holds under pressure, releases gradually and reports uncertainty',()=>{
 const pick=budget({minDelay:2400,maxBatches:3,maxMs:40});
 const status=[{batches:1100,oldestCheck:10,pending:2,state:'observed'}];
 const go=(args={})=>pick(status,3300010,{cpu:.3,freeMiB:2000,lag:1,msPerFile:10,...args});
 assert.equal(go().mode,'catch-up');
 assert.equal(go().delay,2400);
 assert.equal(go({interactive:true}).batches,2);
 assert.equal(go({cpu:.99}).mode,'constrained');
 for(let i=0;i<3;i++)assert.equal(go().batches,1);
 assert.equal(go().batches,3);
 assert.equal(go({lag:NaN}).warning,'UNKNOWN');
 status[0].oldestCheck=3400000;
 assert.equal(go().warning,'UNKNOWN');
 status[0].state='quarantined';
 assert.equal(go().warning,'RECOVERY REQUIRED');
 assert.throws(()=>budget({minDelay:0}));
});
test('capacity never suppresses overdue warning or changes record identity',async t=>{
 const {s,drain,cursor,append}=sample(t);
 const before=drain();
 const pick=budget();
 const plan=pick(s.status().feeds,4000000,{cpu:1,freeMiB:100,lag:500,msPerFile:50});
 assert.equal(plan.warning,'OVERDUE');
 append(101);
 const trial=await s.slice('desk',plan,()=>true,()=>4000000,true);
 assert.equal(trial.work.length,1);
 assert.equal(cursor().receipt,before.receipt);
 assert.equal((await s.slice('desk',plan,()=>true,()=>4000001,true)).last.added,1);
});
test('authorized adaptive timer stops on revocation and stays stopped after reopen',async t=>{
 const {s,db,board,root,site}=sample(t);
 let active=true;
 s.start('lead',5000,()=>active,{minDelay:2300});
 active=false;
 await new Promise(r=>setTimeout(r,60));
 assert.equal(s.status().running,false);
 assert.equal(observer(db,board,root,site).status().running,false);
});
test('unchanged manifest between slices cannot mask an unlisted batch',async t=>{
 const {s,drain,root,cursor}=sample(t);
 const before=drain();
 await s.slice('desk',{},()=>true,()=>100);
 writeFileSync(join(root,'outbox','desk','unknown.jsonl'),'{}');
 assert.equal((await s.slice('desk',{},()=>true,()=>101)).last.state,'retry');
 assert.equal(cursor().receipt,before.receipt);
});

test('minimum check age agrees with a full reduction through ties, appends and rollback',async t=>{
 const {cursor,drain,s,append}=sample(t);
 drain(20);
 let i=0;
 for(const now of [3600020,3600020,5,5,7200030,7200031,7200032]){
   append(++i);
   const {last}=await s.slice('desk',{batches:1},()=>true,()=>now);
   const files=Object.values(cursor().files);
   assert.equal(last.batches,files.length);
   assert.equal(last.oldestCheck,Math.min(now,...files.map(f=>f.checked)));
 }
});
test('response time pressure has a four-sample release and honors the operator cap',()=>{
 const invoke=budget({maxBatches:3});
 const read=(responseMs,msPerFile=6)=>invoke([{oldestCheck:10,state:'observed',batches:200,pending:1}],100,
  {responseMs,cpu:.1,freeMiB:3000,lag:0,msPerFile});
 assert.equal(read(49).batches,3);
 assert.equal(invoke([{oldestCheck:10,state:"observed",batches:114,pending:49}],100,{cpu:.1,freeMiB:3000,lag:0,msPerFile:16,interactive:true}).batches,2);
 assert.equal(read(50).batches,2);
 assert.equal(read(50,12).batches,2);
 assert.equal(read(150).mode,'constrained');
 assert.equal(read(70).mode,'constrained');
 for(let i=0;i<3;i++)assert.equal(read(0).batches,1);
 assert.equal(read(0).batches,3);
 assert.equal(read(-1).warning,'UNKNOWN');
});
test('cursor count mismatch blocks advancement without changing receipts',t=>{
 const {db,s,drain,key,cursor}=sample(t);
 const before=drain(),data=cursor();
 data.sequence++;
 db.prepare('UPDATE settings SET value=? WHERE key=?').run(JSON.stringify({data,proof:hash('sha256',JSON.stringify([key,data]))}),key);
 const after=s.tick('desk',4000000);
 assert.equal(after.state,'retry');
 assert.equal(after.receipt,before.receipt);
});
