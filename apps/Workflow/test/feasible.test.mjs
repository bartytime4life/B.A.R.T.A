import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan } from '../public/feasible.js';
import { scheduleTwin } from '../public/twin.js';
import { sampleNetwork } from '../public/twin-sample.js';

test('independent plan check accepts all policies with partial batches and shuffled ledgers',()=>{
  for(const network of [true,false]) for(const inbound of [true,false]) for(const balance of [true,false]) {
    const s=sampleNetwork();
    s.orders[0].qty=7;
    const plan=scheduleTwin(s,{network,inbound,balance});
    plan.jobs.reverse();
    plan.lots.reverse();
    const before=structuredClone({s,plan});
    assert.equal(validatePlan(s,plan),true);
    assert.deepEqual({s,plan},before);
  }
});

function reject(change,why) {
  const s=sampleNetwork(),plan=scheduleTwin(s);
  const job=plan.jobs.find(j=>j.lane);
  const step=job.steps[0];
  change({s,plan,job,step,m:s.machines.find(m=>m.id===step.machine),p:s.people.find(p=>p.id===step.employee),
    lot:s.lots.find(l=>l.id===job.draws[0].lot),lane:s.routes.find(l=>l.id===job.lane)});
  assert.throws(()=>validatePlan(s,plan),why);
}

test('independent plan check catches employee and machine conflicts, expiry, hours and precedence',()=>{
  reject(({p,step})=>p.reserved.push([step.start,step.end]),/resource conflict/);
  reject(({m,step})=>m.down.push([step.start,step.end]),/resource conflict/);
  reject(({p,step})=>p.skills[0].until=step.end-1,/qualification/);
  reject(({p})=>p.shifts=[],/outside shift/);
  reject(({job,step})=>job.steps[1].start=step.end-1,/operation time/);
  reject(({step})=>step.end++,/operation time/);
  reject(({plan,job})=>plan.jobs.unshift(structuredClone(job)),/resource conflict/);
});

test('independent plan check refuses invented stock, excess transfers and changed ledgers',()=>{
  reject(({lot})=>lot.state='hold',/unavailable lot/);
  reject(({lot})=>lot.reserved=lot.qty,/capacity exceeded/);
  reject(({job})=>job.draws.pop(),/missing component/);
  reject(({lane})=>lane.confirmed=false,/transfer lane/);
  reject(({lane})=>lane.limit=0,/capacity exceeded/);
  reject(({job})=>job.arrival--,/arrival/);
  reject(({plan})=>plan.lots[0].free++,/ledger mismatch/);
  reject(({plan})=>plan.lanes[0].used++,/ledger mismatch/);
  reject(({plan})=>plan.orders[0].onTime++,/ledger mismatch/);
  reject(({plan})=>plan.lots[0]=plan.lots[1],/ledger coverage/);
  reject(({plan})=>plan.onTime++,/total onTime/);
});
