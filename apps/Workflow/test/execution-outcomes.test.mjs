import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateExecutionMetrics, outcomeReport, decisionLessons, askExecution, searchExecutions} from '../public/execution-outcomes.js';

function sample(id='DEC-01') {
  return {id,source:'Incident-'+id,title:'Press breakdown',state:'closed',
    goal:14,baselineUnits:4,projectedCents:54000,marginCents:12500,limitCents:65000,
    actualUnits:12,actualCents:66000,evidence:'Closure-'+id,
    history:[{action:'propose',at:'2026-12-29T01:30Z'},{action:'approve',at:'2026-12-29T01:55Z'}],
    tasks:[{id:'inspect',owner:'leo',title:'Inspect rig',team:'Maintenance',facility:'HUT',
      state:'verified',worker:'leo',verifier:'jan',verification:'Verified-'+id,evidence:'Work-'+id,depends:[],due:'2026-12-29T12:00Z'}],
    predictedMetrics:{downtimeMinutes:60},actualMetrics:{downtimeMinutes:90,revenueCents:0}};
}
test('integer optional measures distinguish zero and missing without accepting unknown fields',()=>{
  assert.deepEqual(validateExecutionMetrics({materialUnits:null,commitmentsMet:0}),{materialUnits:null,commitmentsMet:0});
  for(const x of [null,[],{revenueCents:-10},{throughput:0.1},{overtimeMinutes:'5'},{profit:40},{throughput:Infinity}])
    assert.throws(()=>validateExecutionMetrics(x));
});
test('compare closed performance to a counterfactual and keep financial entries distinct',()=>{
  const report=outcomeReport(sample());
  assert.equal(report.verified,true);
  assert.match(report.summary,/Goal missed.*exceeds.*reported only/);
  const [units,cost,modeled,delay,downtime]=report.metrics;
  assert.equal(units.delta,'-2');
  assert.equal(cost.delta,'$120.00');
  assert.deepEqual([modeled.forecast,modeled.actual,modeled.delta],['$710.00','$340.00','-$370.00']);
  assert.equal(delay.actual,'25');
  assert.equal(downtime.delta,'30');
  assert.equal(report.metrics.at(-1).actual,'$0.00');
  assert.equal(report.metrics.at(-1).delta,'Unknown');
});
test('unverified work never supplies actuals and unsafe or missing assumptions do not produce modeled figures',()=>{
  const d=sample();
  for(const marginCents of [null,Number.MAX_SAFE_INTEGER,-1])
    assert.equal(outcomeReport({...d,marginCents}).metrics[2].actual,'Unknown');
  d.tasks[0].verifier='leo';
  assert.equal(outcomeReport(d).verified,false);
  assert.equal(outcomeReport(d).metrics[0].actual,'Unknown');
  assert.equal(outcomeReport(d).metrics.at(-1).actual,'Unknown');
});
test('comparable history excludes duplicate receipts, same incident, missing observations and different facilities',()=>{
  const base=sample(),a=sample('A'),b=sample('B'),c=sample('C'),other=sample('O');
  other.tasks[0].facility='EMP';
  const cases=[base,a,b,c,other,{...sample('D'),source:base.source},{...sample('E'),actualUnits:null}];
  assert.equal(decisionLessons(cases,base).count,3);
  assert.match(decisionLessons(cases,base).summary,/Review missed/);
  const lessons=decisionLessons([...cases,{...sample('F'),evidence:a.evidence}],base);
  assert.deepEqual(lessons.ids,['B','C']);
  assert.match(lessons.summary,/Insufficient/);
  assert.deepEqual(searchExecutions(cases,'emp LEO'),[other]);
});
test('answers cite authorized rows and abstain on realized savings and predictions',()=>{
  const d=sample(),pending={...sample('DEC-02'),state:'pending',expires:'2026-12-30T06:00Z'},active=sample('DEC-03');
  active.state='approved';active.tasks[0].state='blocked';active.tasks[0].depends=['check'];
  const ask=q=>askExecution([d,pending,active],q,'2026-12-29T13:00Z');
  assert.deepEqual(ask('Waiting for approval').ids,['DEC-02']);
  assert.match(ask('Which tasks are overdue?').text,/leo.*needs check/);
  assert.match(ask('Who is responsible for DEC-03?').text,/leo/);
  assert.equal(ask('Who is responsible for DEC-01?').status,'ABSTAIN');
  assert.match(ask('Results').text,/Closure-DEC-01/);
  for(const q of ['Who owns DEC-42?','Savings?','What if we wait four hours?','Who will be late next week?','???'])
    assert.equal(ask(q).status,'ABSTAIN');
});
