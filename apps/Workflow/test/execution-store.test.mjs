import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backup, DatabaseSync } from 'node:sqlite';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executionRegister,executionBasis,closedContext } from '../lib/execution-store.mjs';
import { Board } from '../lib/board.mjs';
import { Accounts } from '../lib/accounts.mjs';
import { openBoard } from '../lib/storage.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { executionStory,offlineRegister } from '../public/execution-replay.js';
import { outcomeReport } from '../public/execution-outcomes.js';

const env={site:'demo',basis:'a',people:['alex','robin'],login:'alex',demo:false,now:'2026-12-29T12:00:00Z'};
const proposal={id:'A',action:'propose',version:0,basis:'a',title:'Inspect press',source:'WO-62',
  expires:'2026-12-30T18:00:00Z',goal:10,projectedCents:30000,limitCents:31000,tasks:[
    {id:'safe',title:'Check safety',owner:'alex',team:'Safety',due:'2026-12-30T13:00:00Z',minutes:30,depends:[]}]};
const approve={action:'approve',id:'A',version:1,basis:'a'};
function harness(db) {
  new Accounts(db);
  const board=new Board(db);
  return (command,login='alex',extra={})=>board.transaction(()=>executionRegister(db,{...env,login,...extra},command)).decisions;
}
test('retry, stale reviewer, delegation and competing reservations',t=>{
  const db=openBoard();t.after(()=>db.close());const run=harness(db);
  assert.throws(()=>run({...proposal,simulate:'robin'}),/Simulation/);
  assert.throws(()=>run({...proposal,basis:'b'}),/Evidence/);
  assert.throws(()=>run({...proposal,tasks:[{...proposal.tasks[0],owner:'casey'}]}),/active manager/);
  assert.deepEqual(run(),[]);
  assert.deepEqual(run(proposal),run(proposal));
  assert.throws(()=>run(approve),/different/);
  assert.deepEqual(run(approve,'robin'),run(approve,'robin'));
  assert.throws(()=>run({action:'reject',id:'A',version:1,reason:'duplicate'}),/Version/);
  run({...proposal,id:'B'});
  assert.throws(()=>run({...approve,id:'B'},'robin'),/reserves/);
  assert.equal(run()[1].conflicts.length,1);
  assert.equal(run(null,'alex',{basis:'b'})[0].state,'invalidated');
  assert.equal(run(null,'alex',{people:['alex']})[0].state,'invalidated');
  assert.equal(run(null,'alex',{now:proposal.expires})[0].state,'expired');
  const done={action:'complete',id:'A',version:2,task:'safe',evidence:'inspection'};
  assert.throws(()=>run(done,'alex',{basis:'b'}),/Source records/);
  assert.equal(run(done)[0].tasks[0].state,'submitted');
  assert.throws(()=>run({...done,version:3,action:'verify'}),/Independent/);
  assert.equal(run({...done,version:3,action:'verify'},'robin')[0].tasks[0].state,'verified');
  const [closed]=run({action:'close',id:'A',version:4,actualUnits:9,actualCents:32000,evidence:'dispatch'});
  assert.ok(outcomeReport(closed).verified);
  assert.deepEqual(closedContext(db,env.site,[{basis:'b'}]),[]);
  assert.equal(closedContext(db,env.site,[{basis:'a'}])[0].cost,32000);
  assert.equal(db.prepare('SELECT count(*) n FROM tasks').get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM settings WHERE key GLOB 'execution:v1:revision:*'").get().n,6);
});
test('restart and SQLite backup preserve the same receipt and stale commands stay stale',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'exec-reg-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  let db=openBoard(dir);
  const run=harness(db);run(proposal);const expected=run(approve,'robin');
  const path=join(dir,'copy.sqlite');
  await backup(db,path);db.close();
  for(db of [openBoard(dir),new DatabaseSync(path)]) {
    try {
      const read=harness(db);
      assert.deepEqual(read(),expected);
      assert.throws(()=>read(proposal),/Version/);
      db.exec("UPDATE settings SET value=json_set(value,'$.decision.goal',11) WHERE key='execution:v1:head:A'");
      assert.throws(()=>read(),/history/);
    } finally {db.close();}
  }
});
test('changes to each evidence stream invalidate authorization',()=>{
  const s=demoSnapshot(),basis=executionBasis(s,[],null);
  assert.notEqual(basis,executionBasis(s,[{seq:1}],null));
  assert.notEqual(basis,executionBasis(s,[],{events:[{down:true}]}));
  assert.notEqual(basis,executionBasis({...s,events:s.events.slice(1)},[],null));
});
test('guided exercise reauthorizes changed scope, offline register stays separate',async()=>{
  const stages=executionStory();
  assert.equal(stages.length,15);
  assert.equal(stages[9].decision.state,'invalidated');
  const d=stages.at(-1).decision;
  assert.deepEqual([d.goal,d.projectedCents,d.actualUnits,d.actualCents],[10,30000,9,32000]);
  assert.equal(d.history.filter(h=>h.action==='approve').length,2);
  assert.ok(outcomeReport(d).verified);
  assert.equal(executionStory(0).at(-1).decision.projectedCents,0);
  const send=offlineRegister();
  const item={...proposal,expires:'2099-01-01T00:00:00Z',tasks:[{...proposal.tasks[0],due:'2098-12-31T18:00:00Z'}]};
  await send(item);await assert.rejects(send(approve),/different/);
  assert.equal((await send({...approve,simulate:'robin'})).decisions[0].state,'approved');
  assert.deepEqual((await offlineRegister()()).decisions,[]);
});
