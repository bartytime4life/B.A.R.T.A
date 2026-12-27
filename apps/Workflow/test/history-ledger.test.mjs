import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backup,DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {historyLedger} from '../lib/history-ledger.mjs';
import {historyAt,historyAnswer,historyComparison} from '../public/history-model.js';
import {historySample} from '../public/history-sample.js';
import {reliabilityScore} from '../public/reliability.js';

test('preview, stale approval, atomic acceptance, re-import, correction and restore',async t=>{
  const db=openBoard(),board=new Board(db);
  t.after(()=>db.close());
  const issue='2025-01-01T00:00:00.000Z',due='2025-01-02T00:00:00.000Z';
  const f={site:'abc',id:'S1',qty:10,issued:issue,due,forecast:4,actual:6,observed:due,
    evidence:'dock',facility:'HUT',noticeSeq:[1]};
  const put=db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)');
  put.run('pulse:supply:v1',JSON.stringify([{site:'abc',po:'P1',line:1,rev:2,v:1,at:Date.parse(issue)-1000,eta:null,seq:1}]));
  const run=(action,params={})=>board.transaction(()=>historyLedger(db,'abc','lead',action?{action,login:'lead',...params}:null));
  const stale=run('preview');
  put.run('forecast:v1:S1',JSON.stringify(f));
  assert.throws(()=>run('accept',{token:stale.token}),/changed/);
  assert.equal(run().events.length,0);
  const {token,count}=run('preview');
  assert.equal(count,4);
  assert.throws(()=>run('accept',{token,login:'other'}),/Session/);
  const before=run('accept',{token});
  assert.deepEqual(before.events.find(e=>e.kind==='forecast').refs,['Notice/1']);
  assert.equal(run('preview').duplicates,4);
  const c={id:'Outcome/S1',rev:1,evidence:'signed',actual:3};
  assert.throws(()=>run('correct',{...c,actual:11}),/quantity/);
  const after=run('correct',c);
  assert.equal(after.events.length,5);
  assert.throws(()=>run('correct',c),/Refresh/);
  assert.equal(JSON.parse(db.prepare("SELECT value FROM settings WHERE key='forecast:v1:S1'").get().value).actual,6);
  const actual=known=>reliabilityScore(historyAt(after.events,due,known).forecasts).scored[0].actual;
  assert.equal(actual(due),6);assert.equal(actual(new Date().toISOString()),3);
  const dir=mkdtempSync(join(tmpdir(),'history-')),file=join(dir,'copy.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  await backup(db,file);
  const copy=new DatabaseSync(file);
  try {
    const restored=historyLedger(copy,'abc','lead');
    assert.deepEqual(restored.events.sort((a,b)=>a.id.localeCompare(b.id)),after.events.sort((a,b)=>a.id.localeCompare(b.id)));
    assert.throws(()=>historyLedger(copy,'other','lead'),/integrity/);
    copy.exec("UPDATE settings SET value=json_set(value,'$.event.label','bad') WHERE key GLOB 'history:v1:*'");
    assert.throws(()=>historyLedger(copy,'abc','lead'),/integrity/);
  } finally {copy.close();}
});
test('as-known and corrected questions never expose later records',()=>{
  const events=historySample(),at='2026-07-16T23:59:59.999Z';
  const then=historyAt(events,at,at),today=historyAt(events,at,'2027-01-01T00:00:00.000Z');
  const lookup=report=>report.rows.find(e=>e.id==='OUT-HUT-07-2');
  assert.equal(lookup(then).actual,6);assert.equal(lookup(today).actual,3);
  assert.ok(today.rows.every(r=>r.effective<=at));
  assert.equal(historyAnswer(then.rows,'what changed?').status,'ABSTAIN');
  assert.equal(historyAnswer(today.rows,'what changed?').status,'ANSWER');
  assert.equal(historyAnswer(today.rows,'payroll').status,'DENY');
  assert.equal(historyAnswer(today.rows,'').status,'ERROR');
  assert.ok(historyAt([...events,lookup(then)],at,at).issues.some(s=>s.includes('Quarantined')));
});
test('historical comparisons use unique reports with explicit purchase links',()=>{
  const end='2027-01-01T00:00:00.000Z';
  const {rows}=historyAt(historySample(),end,end);
  const result=historyComparison(rows,end);
  assert.equal(result.actions.length,2);
  assert.equal(new Set(result.actions.flatMap(a=>a.ids)).size,12);
  assert.equal(result.periods[0].n,8);
  assert.deepEqual(historyComparison(rows.filter(r=>r.kind!=='purchase'),end).actions,[]);
});
