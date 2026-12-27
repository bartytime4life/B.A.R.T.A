import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executeDecision } from '../public/execution.js';

const now='2026-12-29T12:00:00Z',expires='2026-12-29T18:00:00Z';
const task=(id,minutes,depends=[])=>({id,minutes,depends,due:expires,team:'Maintenance',
  title:'Check '+id,facility:'SLN',owner:'pat'});
const plan={id:'D-7',title:'Restart',source:'WO-72',goal:14,expires,
  baselineUnits:4,marginCents:12500,projectedCents:54000,limitCents:65000,
  tasks:[task('dispatch',20,['repair','audit']),task('repair',90),task('audit',30)]};
function step(d,action,fields={},actor='alex',at=now) {
  return executeDecision(d,{id:plan.id,version:d?.version??0,action,...fields},actor,at);
}
const proposed=step(null,'propose',plan);
const approved=step(proposed,'approve',{},'sam');

test('nominal critical path, resource warnings and unforgeable transition inputs',()=>{
  assert.deepEqual(proposed.critical,['repair','dispatch']);
  assert.equal(proposed.criticalMinutes,110);
  assert.match(proposed.warnings.join(' '),/overlaps/);
  assert.equal(proposed.tasks.every(t=>t.state==='planned'),true);
  assert.deepEqual(approved.tasks.map(t=>t.state),['blocked','ready','ready']);
  assert.throws(()=>step(proposed,'approve',{actor:'sam'},'ALEX'),/different/);
  assert.throws(()=>step(approved,'approve',{version:1}),/Stale/);
  assert.throws(()=>step(approved,'cancel',{id:'other',reason:'bad'}),/Wrong/);
  assert.throws(()=>step(approved,'propose',plan),/exists/);
  assert.throws(()=>step(approved,'expire'),/not due/);
  assert.throws(()=>step(approved,'cancel',{reason:'bad'},'sam','2026-12-27T00:00:00Z'),/backwards/);
  assert.deepEqual(step(proposed,'approve',{limitCents:0,actor:'alex',tasks:[]},'sam'),approved);
});

test('cycles, silent scope changes, invalid counts and impossible dates fail before approval',()=>{
  for(const tasks of [
    [task('a',1,['b']),task('b',1,['a'])],[task('a',1,['missing'])],[task('a',1),task('a',2)],
    [task('a',0)],[task('a',1,['a'])],[],[{...task('a',1),due:'2026-02-30T00:00:00Z'}]
  ]) assert.throws(()=>step(null,'propose',{...plan,tasks}));
  for(const projectedCents of [null,-1,0.5,Infinity,NaN,'1'])
    assert.throws(()=>step(null,'propose',{...plan,projectedCents}));
  const expensive=step(null,'propose',{...plan,limitCents:50000});
  assert.throws(()=>step(expensive,'approve',{limitCents:99999},'sam'),/limit/);
  assert.throws(()=>step(null,'propose',{...plan,predictedMetrics:{overtimeMinutes:-1}}));
});

test('revise, reject, invalidate, expire, cancel and reassign preserve prior evidence',()=>{
  const rejection=step(proposed,'reject',{reason:'Check spare parts'},'sam');
  assert.throws(()=>step(rejection,'approve',{},'sam'));
  const reopened=step(rejection,'revise',{...plan,goal:10});
  assert.equal(reopened.history[0].plan.goal,14);
  assert.equal(reopened.history[2].plan.goal,10);
  assert.equal(reopened.state,'pending');
  const stale=step(approved,'invalidate',{reason:'Truck delayed'});
  assert.equal(stale.approver,null);
  assert.throws(()=>step(stale,'approve',{},'sam'));
  assert.throws(()=>step(approved,'complete',{task:'audit',evidence:'OK'},'pat',expires),/expired/);
  assert.equal(step(approved,'expire',{},'sam',expires).state,'expired');
  const moved=step(approved,'reassign',{task:'audit',owner:'chris',reason:'Shift relief'});
  assert.equal(moved.state,'pending');
  assert.equal(moved.approver,null);
  assert.equal(moved.tasks[2].owner,'chris');
  assert.equal(approved.tasks[2].owner,'pat');
  assert.throws(()=>step(moved,'complete',{task:'audit',evidence:'ok'},'chris'));
  assert.throws(()=>step(step(moved,'cancel',{reason:'Plant closed'}),'revise',plan),/final/);
});

test('only assigned work can be submitted and only independent verification releases dependent tasks',()=>{
  const fields={task:'dispatch',evidence:'Receipt'};
  assert.throws(()=>step(approved,'complete',fields,'pat'),/ready/);
  assert.throws(()=>step(approved,'complete',{...fields,task:'audit'},'sam'),/owner/);
  assert.throws(()=>step(approved,'complete',{task:'audit',evidence:'  '},'pat'));
  assert.throws(()=>step(approved,'close',{evidence:'premature'}),/Verify/);
  let d=approved;
  for(const task of ['audit','repair','dispatch']) {
    const submitted=step(d,'complete',{task,evidence:'work-'+task},'pat');
    assert.throws(()=>step(submitted,'verify',{task,evidence:'OK'},'PAT'),/Independent/);
    d=step(JSON.parse(JSON.stringify(submitted)),'verify',{task,evidence:'check-'+task});
  }
  assert.equal(step(d,'close',{evidence:'Unknown cost'}).actualCents,null);
  const closed=step(d,'close',{evidence:'Ledger 121',actualCents:52000,actualUnits:13,actualMetrics:{overtimeMinutes:15}});
  assert.equal(closed.state,'closed');
  assert.equal(closed.actualMetrics.overtimeMinutes,15);
  assert.equal(closed.history.at(-1).actualCents,52000);
  assert.deepEqual(closed.history.map(e=>e.version),[1,2,3,4,5,6,7,8,9]);
  assert.throws(()=>step(closed,'revise',plan),/final/);
});
