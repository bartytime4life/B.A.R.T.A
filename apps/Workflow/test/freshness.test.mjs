import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoSnapshot} from '../lib/demo.mjs';
import {fabric} from '../lib/fabric.mjs';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {dependencies,inspectValues} from '../lib/freshness.mjs';
import {yearModel} from '../scripts/year-model.mjs';
import {yearLab} from '../scripts/year-lab.mjs';

test('stock and return content changes invalidate checkpoint even with identical envelope metadata',t=>{
  const db=openBoard(),board=new Board(db),s=demoSnapshot();t.after(()=>db.close());
  const read=()=>fabric(db,s,'lead');
  const post=(action,extra={})=>board.transaction(()=>fabric(db,s,'lead',{action,login:'lead',version:read().version,...extra}));
  const file={site:s.site.site,version:1,currency:'USD',rows:[]};
  post('stage',{file,token:post('preview',{file}).token});
  while(read().queue) post('advance');
  assert.ok(read().current);
  for(const type of ['stock_balance','arrival']) {
    const r=s.events.find(e=>e.type===type).record;
    const old=r.status;r.status='changed';
    assert.equal(read().current,false);
    r.status=old;assert.equal(read().current,true);
  }
});

test('current matches require full file review, supersession never overwrites prior conclusions',()=>{
  const job={order:'DS',decision:'D',job:1,run:'R',site:'A',version:1,token:'matched',asOf:'2026-12-01',actual:0};
  const view={site:'A',orders:[{id:'DS',po:['P'],balance:200}],current:true,checkpoint:{basis:'x'}};
  const outcomes=[{id:'DS',actual:0,refs:['SH']}],runs=[{id:'R',good:10}],decisions=[{id:'D',receipt:'a'}];
  const args=[view,outcomes,runs,decisions];
  job.dependencies=dependencies(...args)(job);
  const before=structuredClone(job);
  const inspect=(c=[job])=>inspectValues([job],...args,c)[0];
  assert.equal(inspect().state,'VERIFIED');
  assert.equal(inspect(null).state,'REVIEW REQUIRED');
  assert.equal(inspect([{...job,token:'void'}]).state,'STALE');
  for(const [source,key,changed,state] of [[view,'site','B','CONFLICTED'],[view,'current',false,'STALE'],
    [view.orders[0],'balance',10,'STALE'],[view.orders[0],'po',[],'STALE'],[outcomes[0],'actual',null,'STALE'],
    [runs[0],'good',8,'STALE'],[decisions[0],'receipt','b','STALE'],[view,'orders',[],'INCOMPLETE']]){
    const value=source[key];source[key]=changed;assert.equal(inspect().state,state,key);source[key]=value;
  }
  assert.deepEqual(inspectValues([job,{...job,version:2}],...args,[job]).map(x=>x.state),['SUPERSEDED','VERIFIED']);
  assert.deepEqual(job,before);
});

test('fictional year replay uses stable identities, return isolation and variable disruptions',()=>{
  const a=yearModel({orders:730});
  assert.deepEqual(a,yearModel({orders:730}));
  assert.equal(new Set(a.records.map(x=>x.id)).size,730);
  assert.equal(new Set(a.records.map(x=>x.day)).size,365);
  assert.equal(yearModel({orders:100,returns:100}).score.n,0);
  assert.equal(yearModel({orders:100,returns:0,delay:0,outage:0}).score.base,0);
  assert.equal(yearModel({orders:100,returns:0,outage:100}).records.every(x=>x.actual>0),true);
  assert.throws(()=>yearModel({orders:10001}));
  assert.match(yearLab(),/A year on the factory floor/);
});

import {fabricAsk} from '../public/fabric-lab.js';
test('readiness answers separate reviewed scope from unavailable restore evidence',()=>{
  const v={value:{checks:[{state:'STALE',version:1,order:'DS-1001',owner:'Shipping',reason:'Return'}]},economics:{asOf:'2026-12-01'}};
  assert.match(fabricAsk(v,'Which decisions need reconsideration?'),/ANSWER.*DS-1001.*Shipping/);
  assert.match(fabricAsk(v,'Is the backup recoverable?'),/^ABSTAIN/);
  assert.match(fabricAsk(v,'which payroll reports are outdated?'),/^DENY/);
  assert.match(fabricAsk(v,''),/^ERROR/);
});
