import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleNetwork } from '../public/twin-sample.js';
import { scheduleTwin, validateTwin, twinAt } from '../public/twin.js';
import { demoSnapshot } from '../lib/demo.mjs';
import { integrate } from '../lib/integration.mjs';
import { buildReport } from '../src/report.mjs';

test('sample orders stay tied to the confirmed dispatch snapshot and local deadline',()=>{
  const s=sampleNetwork(), snapshot=demoSnapshot();
  const {sales}=integrate(snapshot,buildReport(snapshot,{demo:true}),{today:s.asOf,since:'2026-11-22'});
  const w={site:snapshot.site,sales,today:s.asOf,demo:true,feeds:{desk:{state:'sample'},shipping:{state:'sample'}}};
  assert.ok(validateTwin(s,w));
  for (const patch of [{demo:false},{today:'2026-12-23'},{site:{site:'wrong'}},{feeds:{}},{sales:[]}])
    assert.throws(()=>validateTwin(s,{...w,...patch}));
  for (const patch of [{item:'wrong'},{qty:9},{due:1440}])
    assert.throws(()=>validateTwin({...s,orders:[{...s.orders[0],...patch}]},w));
  sales.find(l=>l.id==='DS-2003').dispatch.remaining=null;
  assert.throws(()=>validateTwin(s,w));
});

test('compare network, home and on-hand scenarios without mutating the input',()=>{
  const s=sampleNetwork(), before=structuredClone(s);
  const plan=scheduleTwin(s);
  assert.equal(plan.onTime,32);
  assert.equal(plan.moved,18);
  assert.equal(plan.unplanned,6);
  assert.equal(scheduleTwin(s,{network:false}).onTime,6);
  assert.equal(scheduleTwin(s,{inbound:false}).onTime,22);
  assert.deepEqual(s,before);
  for (const key of ['orders','machines','people','lots','sites']) s[key].reverse();
  assert.deepEqual(scheduleTwin(s),plan);
});
test('expiry blocks the final step even if the shift continues',()=>{
  const s=sampleNetwork();
  s.people[5].skills[0].until=3360;
  assert.equal(scheduleTwin(s).onTime,38);
  s.people[5].skills[0].passed=false;
  assert.ok(scheduleTwin(s).jobs.every(j=>j.site!=='EMP'));
  s.people[2].shifts=[];
  assert.ok(scheduleTwin(s).jobs.every(j=>j.site==='SLN'));
});
test('failed inspections and exhausted routes cannot leak stock or capacity',()=>{
  const s=sampleNetwork();
  for (const p of s.people) p.skills=p.skills.filter(q=>q.id!=='Quality');
  const plan=scheduleTwin(s);
  assert.equal(plan.jobs.length,0);
  assert.equal(plan.unplanned,38);
  assert.ok(plan.orders[0].failures.some(f=>f.includes('qualified')));
  assert.ok(plan.lots.every(l=>l.used===0));
  assert.ok(plan.lanes.every(r=>r.used===0));
  const t=sampleNetwork();
  t.routes[0].limit=1;
  t.routes[1].confirmed=false;
  assert.equal(scheduleTwin(t).moved,0);
});
test('bookings, overlapping outages, exact skill boundaries and a shared operator',()=>{
  const s=sampleNetwork();
  s.orders=[{...s.orders[0],qty:4,due:300}];
  s.people=[s.people[0]];
  s.people[0].skills.push({id:'Quality',passed:true,from:0,until:212});
  s.people[0].reserved=[[90,100]];
  s.machines[0].down=[[0,60],[10,65],[40,90]];
  const plan=scheduleTwin(s);
  assert.deepEqual(plan.jobs.map(j=>j.steps.map(r=>[r.start,r.end])),[[[100,140],[140,156]],[[156,196],[196,212]]]);
  s.people[0].skills[1].until=211;
  assert.equal(scheduleTwin(s).unplanned,2);
});
test('material released after the last shift, quarantined lots and missing supplier data',()=>{
  const s=sampleNetwork();
  s.lots.find(l=>l.id==='L-51').at+=3000;
  assert.equal(scheduleTwin(s).onTime,22);
  for(const lot of s.lots) if(lot.part==='Wheel') lot.state='hold';
  assert.equal(scheduleTwin(s).unplanned,38);
  assert.ok(scheduleTwin(s).lots.every(l=>!l.used));
  const bad=sampleNetwork();
  delete bad.lots.find(l=>l.state==='confirmed').vendor;
  assert.throws(()=>scheduleTwin(bad));
});
test('invalid calendars, counts and duplicates fail closed',()=>{
  for(const edit of [s=>s.orders.push(s.orders[0]),s=>s.people.push(s.people[0]),s=>s.machines.push(s.machines[0]),
    s=>s.lots.push(s.lots[0]),s=>s.orders[0].parts.push(s.orders[0].parts[0]),s=>s.lots[0].reserved=999,
    s=>s.orders[0].batch=0,s=>s.orders[0].qty=10000,s=>s.people[0].shifts=[[450,440]],
    s=>s.machines[0].minutes=1.5,s=>s.routes[0].from='missing',s=>s.zone='invalid',s=>s.version=9]) {
    const s=sampleNetwork(); edit(s); assert.throws(()=>scheduleTwin(s));
  }
});
test('200 seeded disruption combinations preserve time, location, qualification, lanes and stock',()=>{
  let seed=741;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  for(let i=0;i<200;i++) {
    const s=sampleNetwork();
    s.machines[random(6)].down.push([0,1+random(3300)]);
    s.people[random(6)].reserved.push([100,101+random(3000)]);
    s.lots.find(l=>l.id==='L-51').at=random(3400);
    s.routes[0].limit=random(16);
    s.people[5].skills[0].until=1+random(3359);
    const r=scheduleTwin(s);
    const calendars=new Map(), draws=new Map();
    for (const j of r.jobs) {
      const o=s.orders.find(x=>x.id===j.order);
      assert.deepEqual(j.steps.map(x=>x.operation),o.steps);
      let end=o.release;
      for(const x of j.steps){
        const m=s.machines.find(a=>a.id===x.machine), p=s.people.find(a=>a.id===x.employee);
        assert.ok(m.site===j.site && p.site===j.site && x.start>=end && x.end-x.start===j.qty*m.minutes);
        assert.ok(p.shifts.some(([a,b])=>a<=x.start && b>=x.end));
        assert.ok(p.skills.some(q=>q.id===m.skill && q.passed && q.from<=x.start && q.until>=x.end));
        for(const a of [m,p]){
          const occupied=calendars.get(a)??[...a.reserved,...(a.down??[])];
          assert.ok(occupied.every(([start,stop])=>stop<=x.start || start>=x.end));
          occupied.push([x.start,x.end]); calendars.set(a,occupied);
        }
        end=x.end;
      }
      assert.equal(j.arrival,end+(j.lane?s.routes.find(l=>l.id===j.lane).minutes:0));
      for(const part of o.parts) assert.equal(j.draws.filter(d=>d.part===part.id).reduce((t,d)=>t+d.qty,0),part.each*j.qty);
      for(const d of j.draws){
        const lot=s.lots.find(l=>l.id===d.lot);
        assert.ok(lot.at<=j.steps[0].start && lot.site===j.site && ['stock','confirmed'].includes(lot.state));
        draws.set(d.lot,(draws.get(d.lot)||0)+d.qty);
      }
    }
    for(const lot of r.lots) {
      assert.equal(lot.used,draws.get(lot.id)||0);
      assert.ok(lot.free>=0 && lot.free+lot.used+lot.reserved===lot.qty);
    }
    for(const lane of r.lanes) assert.ok(lane.used<=lane.limit);
    assert.equal(r.late+r.onTime+r.unplanned,38);
  }
});
test('time replay accounts for material issues, transfer and exact arrival boundaries',()=>{
  const s=sampleNetwork(), p=scheduleTwin(s);
  const first=p.jobs[0];
  assert.ok(twinAt(s,p,first.steps.at(-1).end).transit>=first.qty);
  assert.ok(twinAt(s,p,first.arrival).arrived>=first.qty);
  for(let t=0;t<=s.horizon;t+=15) {
    const snap=twinAt(s,p,t);
    assert.equal(snap.arrived+snap.work+snap.transit+snap.waiting,38);
    assert.ok(snap.lotState.every(l=>l.available>=0));
    if(t<120) assert.equal(snap.lotState.find(l=>l.id==='L-51').available,0);
  }
  const end=twinAt(s,p,s.horizon);
  assert.equal(end.arrived,32);
  assert.equal(end.waiting,6);
  assert.throws(()=>twinAt(s,p,-1));
});
