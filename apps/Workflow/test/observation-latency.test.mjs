import test from 'node:test';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {duties} from '../lib/steps.mjs';
import {taskView,stateText} from '../lib/task-view.mjs';
import {budget} from '../lib/observer-budget.mjs';
function sample(t) {
  const db=openBoard(),board=new Board(db);
  t.after(()=>db.close());
  const make=n=>board.create({request:'example-'+n,title:'Check "parts" '+n,duty:Object.keys(duties)[0]},{login:'test'});
  const id=make(1).id;
  let calls=0;
  const list=board.list.bind(board);
  board.list=()=>{calls++;return list()};
  const view=taskView(db,board);
  return {db,board,list,make,id,view,calls:()=>calls};
}
test('state view serializes tasks only and keeps account data request-local',t=>{
  const {view,list,calls}=sample(t);
  const a=JSON.parse(stateText({user:'first',team:['one']},view,false));
  const b=JSON.parse(stateText({user:'second',team:[]},view,false));
  assert.equal(calls(),1);assert.equal(a.user,'first');
  assert.deepEqual(b,{user:'second',team:[],tasks:list()});
  assert.equal(view(true),JSON.stringify(list()));assert.equal(calls(),2);
});
test('a warm view follows commits and never leaks a rolled-back change',t=>{
  const {view,db,list,make}=sample(t);
  const prior=view();
  db.exec('BEGIN');
  db.exec("UPDATE tasks SET title='uncommitted'");
  assert.notEqual(view(),prior);db.exec('ROLLBACK');
  assert.equal(view(),prior);make(2);
  assert.equal(view(),JSON.stringify(list()));assert.notEqual(view(),prior);
});
test('time-driven recurrence is checked before a view hit',t=>{
  const {view,board,db,list}=sample(t);
  view();
  let replay=true;
  board.repeatFinished=()=>{if(replay){replay=false;db.exec("UPDATE tasks SET title='Scheduled today'")}};
  const current=view();
  assert.match(current,/Scheduled today/);
  assert.equal(current,JSON.stringify(list()));
});
test('payload above 4 MiB is never retained',t=>{
  const {view,db,calls}=sample(t);
  db.prepare('UPDATE tasks SET detail=?').run('A'.repeat(4194305));
  assert.ok(view().length>4194304);view();assert.equal(calls(),2);
});
test('inactive and damaged publisher signals remain visible under pressure',()=>{
  const f={oldestCheck:5,batches:800,state:'observed',pending:1};
  const plan=budget({minDelay:1500}),metrics={cpu:.3,lag:0,freeMiB:2048,msPerFile:30};
  const a=plan([f],100,metrics);
  const b=plan([{...f,pending:42}],100,metrics);
  assert.equal(a.margin-b.margin,41);
  const c=plan([f],100,{...metrics,responseMs:200});
  assert.equal(c.pressure,'resource');assert.equal(c.overBudget,true);
  assert.equal(plan([{...f,state:'quarantined'}],100,metrics).warning,'RECOVERY REQUIRED');
});
