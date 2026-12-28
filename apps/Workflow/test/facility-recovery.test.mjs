import test from 'node:test';
import assert from 'node:assert/strict';
import {facilityRecovery,recoveryDefaults,recoveryFixture} from '../public/optimizer.js';

const quotes=[{site:'HUT',unit:1500,setup:6000}];
const compare=(patch={},rates=quotes,stock=true)=>
  facilityRecovery(null,{...recoveryDefaults(),...patch},'DS-2003',rates,stock);

test('fixed batches remain protected and a plant pays setup once across two transfers',()=>{
  const x=compare({laneRate:250}),w=x.winner;
  assert.deepEqual([x.execution,x.fixedUnits,x.remaining,w.id,w.jobs.length],[false,4,4,'HUT',2]);
  assert.deepEqual([w.units,w.moved,w.production,w.freight,w.net],[4,4,12000,1000,37000]);
  assert.ok(w.jobs.every(j=>j.lane==='HUT-SLN'&&j.arrival<=x.due&&j.draws.every(d=>d.lot.startsWith('HUT-'))));
  assert.deepEqual(compare({laneRate:250}),x);
  assert.equal(compare({},quotes,false).winner,null);
  assert.equal(compare({wait:320}).winner,null);
  assert.equal(compare({lock:'DS-2002'}).winner,null);
  assert.throws(()=>compare({disabled:['replan']}),/excluded/);
});

test('missing prices, duplicate quotes, budget and contribution limits block a recommendation',()=>{
  for(const q of [[],[...quotes,...quotes],[{...quotes[0],unit:-1}]]) assert.equal(compare({},q).winner,null);
  for(const patch of [{laneRate:null},{margin:null},{margin:100},{budget:11999}]) assert.equal(compare(patch).winner,null);
  assert.equal(compare({budget:12000}).winner.net,38000);
});

test('no double use of stock, bookings or lane capacity, no mutation or demo override on attached snapshot',()=>{
  const o=recoveryDefaults(),data=recoveryFixture(o);
  for(const lot of data.s.lots) if(lot.site==='HUT'&&lot.state==='stock') lot.qty+=10;
  const saved=structuredClone(data);
  const run=()=>facilityRecovery(data,o,'DS-2003',quotes);
  assert.equal(run().winner.id,'HUT');
  assert.deepEqual(data,saved);
  assert.throws(()=>facilityRecovery(data,o,'DS-2003',quotes,true),/fictional/);
  data.equipmentDisabled=true;assert.throws(run,/Maintenance/);data.equipmentDisabled=false;
  const lane=data.s.routes.find(l=>l.id==='HUT-SLN');
  lane.limit=5;assert.throws(run,/capacity exceeded/);
  lane.limit=8;
  assert.equal(run().winner,null);
  lane.limit=16;
  const lot=data.s.lots.find(l=>l.id==='HUT-Frame');
  lot.reserved+=10;
  assert.equal(run().winner,null);
  lot.reserved-=10;
  const m=data.s.machines.find(m=>m.id==='HUT-A');
  m.reserved.push([100,480]);
  assert.equal(run().winner,null);
});
