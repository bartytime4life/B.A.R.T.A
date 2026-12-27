import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleNetwork} from '../public/twin-sample.js';
import {projectPulse,drillFeed} from '../public/pulse.js';
import {forecast,season,evaluateForecast} from '../public/forecast.js';
function fixture(outage=false) {
  const s=sampleNetwork();
  s.machines[0].down=[];
  const feed=drillFeed(s,outage?1:0,true);
  if(outage) feed.assets['HP-01']='HUT-A';
  const r=projectPulse(s,feed);
  return {s,r,now:feed.now};
}
const settings={lead:480,rate:125,fee:300};
test('pooled schedule draws, exact decision cutoff, partial rescue and incremental exposure',()=>{
  const {s,r,now}=fixture(),copy=structuredClone(r);
  const m=forecast(s,r,now,settings);
  const gap=m.curves[0],d=m.intervention;
  assert.deepEqual([gap.part,gap.site,gap.first,gap.peak],['Frame','HUT',1528,10]);
  assert.equal(gap.points.find(x=>x.balance===0).at,1484);
  assert.deepEqual([d.remaining,d.deadline,d.fee],[1048,now+1048*60000,300]);
  assert.equal(d.options[0].onTime,32);
  assert.equal(d.options.at(-1).onTime,22);
  assert.equal(d.options.at(-1).waitExposure,1250);
  const later=d.options.find(x=>x.label==='Next day');
  assert.deepEqual([later.onTime,later.waitExposure],[28,500]);
  assert.equal(forecast(s,r,d.deadline,settings).intervention.options[0].rescued,10);
  assert.equal(forecast(s,r,d.deadline+1,settings).intervention.options[0].rescued,8);
  assert.deepEqual(r,copy);
  assert.deepEqual(forecast(s,r,now,settings),m);
});
test('other blockers, blank values, bad settings and no cross-facility pooling',()=>{
  const {s,r,now}=fixture(true);
  assert.ok(forecast(s,r,now,settings).intervention.options.every(x=>x.rescued===0));
  const d=forecast(s,r,now).intervention;
  assert.equal(d.deadline,null);
  assert.equal(d.options[0].onTime,null);
  assert.equal(d.options.at(-1).waitExposure,null);
  for(const lead of [NaN,Infinity,-1,0.5]) assert.throws(()=>forecast(s,r,now,{lead}));
  r.plan.lots.push({site:'SLN',part:'Frame',qty:200,reserved:0,state:'stock',at:0});
  assert.equal(forecast(s,r,now).curves[0].peak,10);
  r.plan.lots.push({site:'HUT',part:'Frame',qty:12,reserved:2,state:'confirmed',at:1528});
  assert.ok(!forecast(s,r,now).curves.some(x=>x.first!==null));
});
test('support boundaries, expiry, open window and elapsed time across a DST change',()=>{
  const {s,r,now}=fixture();
  const f=forecast(s,r,now,settings);
  assert.equal(f.windows[0].demand,8);
  assert.equal(f.windows[1].demand,18);
  assert.equal(f.windows[2].coverage,'full');
  assert.equal(f.windows[3].coverage,'partial');
  assert.equal(f.windows[3].demand,38);
  assert.equal(f.qualifications[0].employee,'E106');
  assert.equal(forecast(s,r,now+480*60000).windows[0].coverage,'unknown');
  assert.equal(forecast(s,r,now-86400001).windows[2].coverage,'unknown');
  s.start='2027-03-13T18:00:00.000Z';
  const start=Date.parse(s.start);
  assert.equal(forecast(s,r,start,settings).windows[2].end-start,86400000);
});
test('outcome matching refuses leakage, changed orders, duplicate observations and cross-site data',()=>{
  const {s,r,now}=fixture(),m=forecast(s,r,now);
  const row={...m.orders[0],onTime:6};
  const actual={version:1,workspace:s.workspace,start:s.start,sample:true,observedAt:row.due,orders:[row]};
  assert.deepEqual(evaluateForecast(m,actual),{count:1,total:3,mae:2,bias:2});
  for(const patch of [{workspace:'other'},{sample:false},{observedAt:row.due-1},{orders:[row,row]},
    {orders:[{...row,onTime:100}]},{orders:[{...row,due:now}]}])
    assert.throws(()=>evaluateForecast(m,{...actual,...patch}));
});
test('90-day simulation conserves inventory and backlog, with forecast errors through the cursor only',()=>{
  const delayed=season(89,3,false);
  assert.equal(season(6).mae,null);
  assert.equal(season(7).n,1);
  assert.equal(delayed.n,83);
  assert.equal(season(89,3,true).first,null);
  assert.notEqual(delayed.first,null);
  for(const [i,daily] of [10,8,6].entries()) {
    let stock=daily*8,backlog=0;
    for(const row of delayed.series) {
      const x=row.sites[i];
      stock+=x.incoming-x.shipped;backlog+=x.demand-x.shipped;
      assert.deepEqual([stock,backlog],[x.stock,x.backlog]);
      assert.ok(stock>=0 && backlog>=0);
    }
  }
});
