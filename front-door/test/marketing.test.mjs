import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, examples, Invalid } from '../public/campaign-model.js';
import { marketing } from '../lib/helpdesk.mjs';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('validate integer cents, calendar dates, counts and copy',()=>{
  const campaign=examples()[0];
  for(const fields of [{budget:0.1},{spend:-1},{leads:1.1},{date:'2027-02-29'},{message:' '},{channel:'Unknown'}])
    assert.throws(()=>apply(null,{...campaign,...fields}),Invalid);
  assert.equal(apply(campaign,{...campaign,spend:campaign.budget+1}).history.length,2);
});
test('campaigns survive restarts and detect stale edits',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'barta-marketing-'));
  let store=marketing(false,dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  async function request(body){
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);
    req.headers={'content-type':'application/json'};
    req.method=body?'POST':'GET';
    return store.handle(req,(status,data)=>({status,data}));
  }
  const {id,...sample}=examples()[0];
  const created=await request(sample);
  assert.equal(created.status,201);
  const change={...sample,id:created.data.id,version:1,leads:42};
  assert.equal((await request(change)).status,200);
  assert.equal((await request(change)).status,409);
  store.close();store=marketing(true,dir);
  assert.equal((await request()).data.rows.length,2);
  store.close();store=marketing(false,dir);
  const {rows}= (await request()).data;
  assert.equal(rows.length,1);
  assert.equal(rows[0].leads,42);
});
