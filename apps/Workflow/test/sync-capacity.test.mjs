import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backup,DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Board} from '../lib/board.mjs';
import {openBoard} from '../lib/storage.mjs';
import {fabric,fabricHistory,pinnedFabric} from '../lib/fabric.mjs';
import {syncFixture} from '../scripts/sync-fixture.mjs';

test('paged approval binds the reviewer, file and snapshot, stops on changes and rolls back interruption',t=>{
  const db=openBoard(),board=new Board(db),s=syncFixture(201);
  t.after(()=>db.close());
  const post=(action,version,extra={},login='lead')=>board.transaction(()=>fabric(db,s,login,{login,action,version,...extra},true));
  const a=post('preview',0);
  assert.equal(a.pages,3);assert.equal(a.orders.length,100);
  assert.throws(()=>post('stage',0,{token:a.token}),/changed/);
  assert.throws(()=>post('preview',0,{page:1,token:a.token},'other'),/changed/);
  assert.throws(()=>post('preview',0,{page:2,token:a.token}),/changed/);
  const b=post('preview',0,{page:1,token:a.token});
  const end=post('preview',0,{page:2,token:b.token});
  assert.equal(end.orders.length,1);
  post('stage',0,{token:end.token});
  assert.throws(()=>post('stage',0,{token:end.token}),/latest/);
  assert.throws(()=>board.transaction(()=>{
    fabric(db,s,'lead',{action:'advance',version:1,login:'lead'},true);
    throw Error('interruption');
  }),/interruption/);
  assert.equal(fabric(db,s,'lead').pending,a.pending);
  const part=post('advance',1);assert.equal(part.pending,a.pending-100);
  assert.throws(()=>post('advance',1),/latest/);
  post('pause',2);assert.throws(()=>post('advance',3),/Paused/);
  post('resume',3);
  s.events[0].record.status='cancelled';
  assert.throws(()=>post('advance',4),/changed/);
  post('discard',4);
  assert.ok(fabric(db,s,'lead').blocked.length);
});

test('10,000 orders resume from a real backup with no duplicate events or mapping loss',async t=>{
  const s=syncFixture(10000),sync=pinnedFabric(s);
  const dir=mkdtempSync(join(tmpdir(),'sync-')),file=join(dir,'copy.sqlite');
  let db=openBoard(),board=new Board(db),v=sync(db,'lead');
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const initial=v.pending;assert.ok(initial>8000);
  function post(action,page=0) {
    v=board.transaction(()=>sync(db,'lead',{action,login:'lead',version:v.version,token:v.token,page}));
  }
  for(let i=0;i<100;i++) post('preview',i);
  post('stage');post('advance');
  await backup(db,file);db.close();db=new DatabaseSync(file);board=new Board(db);
  assert.deepEqual(sync(db,'lead').queue,v.queue);
  while(v.queue) post('advance');
  assert.ok(v.current);assert.equal(v.pending,0);
  const history=fabricHistory(db,'LAB');
  assert.equal(history.reduce((n,x)=>n+x.applied,0),initial);
  assert.ok(history.every(x=>x.applied<=100&&x.progress.length===64));
  assert.equal(sync(db,'lead').duplicates,initial);
  const last=s.events.at(-1);
  s.events.push({...last,rev:last.rev+1});
  const next=fabric(db,s,'lead',null,true);
  assert.equal(next.pending,1);assert.equal(next.current,false);
});

import {fabricSource,ledgerParts,fabricReconcile} from '../lib/fabric.mjs';
test('10,000 invoice reconciliation protects shared shipment identities and previous payment evidence',()=>{
  const source=fabricSource(syncFixture(10000));
  const refs=new Map();
  for(const [key,line] of source.lines) {
    const id=line.demand_signal;
    if(!refs.has(id)) refs.set(id,[]);
    refs.get(id).push({shipment:key.split('/')[0],line:1,units:line.qty});
  }
  const parts=[];
  for(const [i,links] of [...refs.values()].entries()) {
    if(i%500===0) parts.push({site:'LAB',currency:'USD',version:2,rows:[]});
    parts.at(-1).rows.push({invoice:'INV-'+(i+1),links,issued:'2026-12-30',due:'2027-01-31',totalCents:10000,
      payments:[{id:'P-1-'+(i+1),cents:8000,reversal:null}],credits:[],void:null});
  }
  const initial=ledgerParts(source,parts);
  assert.equal(initial.length,10000);
  const balance=rows=>fabricReconcile(source,rows).reduce((n,r)=>n+r.balance,0);
  assert.equal(balance(initial),20000000);
  const revised=structuredClone(parts);
  revised[0].rows[0].payments[0].reversal=999999;
  assert.equal(balance(ledgerParts(source,revised,initial)),20008000);
  assert.throws(()=>ledgerParts(source,parts.slice(1),initial),/Earlier/);
  const last=parts.at(-1).rows.at(-1);
  last.links=parts[0].rows[0].links;
  assert.throws(()=>ledgerParts(source,parts),/exceed/);
});
