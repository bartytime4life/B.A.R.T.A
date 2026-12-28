import test from 'node:test';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {duties} from '../lib/steps.mjs';
import {taskResponses,taskView} from '../lib/task-view.mjs';

function sample(t){
 const db=openBoard(),board=new Board(db);
 t.after(()=>db.close());
 board.create({title:'Inspect mock invoice',request:'sample-id',duty:Object.keys(duties)[0]},{login:'owner'});
 const reply=taskResponses(taskView(db,board)),session={};
 const fields={user:{login:'viewer',role:'viewer',duties:[]},team:[],papers:[]};
 const get=(tag,options={})=>reply(options.fields??fields,session,tag,!!options.fresh);
 const first=get('initial');
 return {db,board,reply,session,fields,get,first};
}
test('unchanged response still carries current private fields and omits only tasks',t=>{
 const {get,first,fields}=sample(t);
 const response=get(first.tag,{fields:{...fields,papers:[42]}});
 assert.match(first.tag,/^[a-f0-9]{64}$/);
 assert.deepEqual(JSON.parse(response.payload),{...fields,papers:[42],tasksUnchanged:true});
});
test('legacy, explicit refresh and signed-out paths cannot reuse a task fragment',t=>{
 const {get,first,fields,reply}=sample(t);
 for(const x of [get(),get(first.tag,{fresh:true}),reply(fields,null,first.tag,false)]){
  assert.equal(x.tag,undefined);assert.equal(x.payload,first.payload);
 }
});
test('new sessions, changed roles, duties and identities receive a full response',t=>{
 const {get,first,fields,reply}=sample(t);
 for(const user of [{role:'manager'},{login:'other'},{duties:['buyer']}]){
  const next=get(first.tag,{fields:{...fields,user:{...fields.user,...user}}});
  assert.notEqual(next.tag,first.tag);assert.ok(JSON.parse(next.payload).tasks);
 }
 assert.notEqual(reply(fields,{},first.tag,false).tag,first.tag);
});
test('commit invalidates, rollback has no persistent projection and old tags cannot hide edits',t=>{
 const {get,first,db}=sample(t);
 db.exec("BEGIN; UPDATE tasks SET title='Tentative'");
 assert.equal(get(first.tag).tag,undefined);
 db.exec('ROLLBACK');
 assert.equal(get(first.tag).tag,first.tag);
 db.exec("UPDATE tasks SET title='Replacement'");
 assert.match(get(first.tag).payload,/Replacement/);
 assert.notEqual(get(first.tag).tag,first.tag);
});
test('recurrence before comparison and restart require another full payload',t=>{
 const {get,first,db,board,fields,session}=sample(t);
 const original=board.repeatFinished.bind(board);
 board.repeatFinished=()=>{board.repeatFinished=original;db.exec("UPDATE tasks SET title='Due'")};
 const next=get(first.tag);assert.match(next.payload,/Due/);
 const restarted=taskResponses(taskView(db,board));
 assert.ok(JSON.parse(restarted(fields,session,next.tag,false).payload).tasks);
});
test('large rows and unrecognized tags cannot suppress task bytes',t=>{
 const {get,first,db}=sample(t);
 assert.equal(get('anything').payload,first.payload);
 db.prepare('UPDATE tasks SET detail=?').run('a'.repeat(4194305));
 const r=get(first.tag);assert.equal(r.tag,undefined);
 assert.ok(JSON.parse(r.payload).tasks[0].detail.length>4194304);
});

test('only matching task and sales bytes permit a compact response',t=>{
 const {get,fields}=sample(t);
 const opts={fields:{...fields,sales:[{id:'SO-1',units:3}]}};
 const a=get('initial',opts);
 const b=JSON.parse(get(a.tag,opts).payload);
 assert.equal(b.salesUnchanged,true);assert.equal(b.sales,undefined);
 opts.fields.sales[0].units=4;
 const c=get(a.tag,opts);assert.notEqual(c.tag,a.tag);
 assert.equal(JSON.parse(c.payload).sales[0].units,4);
 opts.fields.sales=['x'.repeat(4194304)];
 assert.equal(get(c.tag,opts).tag,undefined);
});

import {sealSales} from '../lib/task-view.mjs';
test('published nested sales are immutable and a changed generation is never elided',t=>{
 const {get,fields}=sample(t);
 const sales=sealSales([{id:42,lines:[{units:3}]}]);
 assert.throws(()=>{sales[0].lines[0].units++},TypeError);
 const view={fields:{...fields,sales}};
 const first=get('start',view);
 assert.ok(JSON.parse(get(first.tag,view).payload).salesUnchanged);
 const next=sealSales([{id:42,lines:[{units:4}]}]);
 const x=get(first.tag,{fields:{...fields,sales:next}});
 assert.notEqual(first.tag,x.tag);
 assert.deepEqual(JSON.parse(x.payload).sales,next);
});
test('oversized sealed sales always return in full',t=>{
 const {get,fields}=sample(t);
 const sales=sealSales(['x'.repeat(4194304)]);
 const x=get('start',{fields:{...fields,sales}});
 assert.equal(x.tag,undefined);
 assert.deepEqual(JSON.parse(x.payload).sales,sales);
});
