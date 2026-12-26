import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {helpdesk} from '../lib/helpdesk.mjs';
import {apply,Invalid} from '../public/it-model.js';

const issue={title:'Example alert',requester:'Sample team',note:'Called security',due:'2026-12-25',priority:'Normal',category:'Cybersecurity',owner:'Sam'};
test('incident review and requester confirmation are separate steps',()=>{
  const row=apply(null,issue);
  assert.equal(row.priority,'High');
  assert.throws(()=>apply(row,{...issue,state:'Closed',confirm:true,review:true}),Invalid);
  assert.throws(()=>apply(row,{...issue,state:'Resolved'}),Invalid);
  const fixed=apply(row,{...issue,state:'Resolved',review:true});
  assert.throws(()=>apply(fixed,{...issue,state:'Closed',review:true}),Invalid);
  const closed=apply(fixed,{...issue,state:'Closed',review:true,confirm:true});
  assert.equal(closed.due,'');
  const reopened=apply(closed,{...issue,state:'In progress'});
  assert.equal(reopened.history.length,4);
  assert.equal(reopened.history.at(-1).review,false);
});
test('waiting requires an owner, note and real follow-up date',()=>{
  const row=apply(null,issue);
  for(const fields of [{owner:''},{note:' '},{due:''},{due:'2026-02-30'}])
    assert.throws(()=>apply(row,{...issue,state:'Waiting',...fields}),Invalid);
});
test('local records survive restart, reject stale edits and stay separate from samples',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'barta-it-'));
  let store=helpdesk(false,dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  async function request(body){
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);
    req.headers={'content-type':'application/json'};
    req.method=body?'POST':'GET';
    return store.handle(req,(status,data)=>({status,data}));
  }
  assert.equal((await request()).data.rows.length,0);
  const created=await request(issue);
  assert.equal(created.status,201);
  const edit={...issue,id:created.data.id,version:1,state:'Waiting'};
  assert.equal((await request(edit)).status,200);
  assert.equal((await request(edit)).status,409);
  store.close();store=helpdesk(true,dir);
  assert.equal((await request()).data.rows.length,4);
  store.close();store=helpdesk(false,dir);
  const rows=(await request()).data.rows;
  assert.equal(rows.length,1);
  assert.equal(rows[0].history.length,2);
});
