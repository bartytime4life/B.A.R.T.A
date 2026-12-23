import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { Accounts } from '../lib/accounts.mjs';
import { Board } from '../lib/board.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { integrate } from '../lib/integration.mjs';
import { buildReport } from '../src/report.mjs';

function workspace(t) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const accounts = new Accounts(db);
  const board = new Board(db);
  const member = {login:'reviewer', role:'member'};
  function refresh(states, invalidSummary=false) {
    const snapshot = demoSnapshot();
    for (const [app,state] of Object.entries(states)) {
      snapshot.events = snapshot.events.filter(row=>row.module !== app);
      snapshot.feeds[app] = {state, types:[], issues:state === 'invalid' ? ['Invalid checksum'] : []};
    }
    const live=buildReport(snapshot,{demo:true});
    board.sync(integrate(snapshot, live, {today:live.today, since:'2026-11-21',
      checkedReport:invalidSummary ? null : live}));
    return board.list().filter(t=>t.kind === 'R11' || t.kind === 'publication');
  }
  function take(row) {
    board.change({id:row.id,version:row.version,action:'take'},member,accounts);
  }
  return {board,refresh,take,db};
}

test('an existing feed assignment and its history survive the change to a shared incident key', t => {
  const {board,refresh,take,db} = workspace(t);
  const [first] = refresh({shipping:'missing'});
  take(first);
  db.prepare("UPDATE tasks SET key='feed:shipping',source='step',kind='publication' WHERE id=?").run(first.id);
  const history = board.history(first.id);
  const rows = refresh({shipping:'invalid'});
  assert.equal(rows.length,1);
  assert.deepEqual([rows[0].id,rows[0].assignee,rows[0].kind],[first.id,'reviewer','R11']);
  assert.deepEqual(board.history(first.id).slice(-history.length),history);
  assert.equal(refresh({})[0].state,'done');
});

test('a damaged feed cannot hide a missing feed from a different publisher', t => {
  const {refresh} = workspace(t);
  const rows = refresh({shipping:'invalid',ledger:'missing'});
  assert.equal(rows.length,2);
  assert.ok(rows.some(t=>/shipping/i.test(t.detail)));
  assert.ok(rows.some(t=>/ledger/i.test(t.detail)));
  const next=refresh({ledger:'missing'});
  assert.equal(next.filter(t=>t.state==='open').length,1);
  assert.match(next.find(t=>t.state==='open').detail,/ledger/i);
});

test('one incident survives a missing manifest, failed verification and retries until that publisher recovers', t => {
  const {board,refresh,take} = workspace(t);
  const [first]=refresh({shipping:'missing'});
  take(first);
  for (const [state,invalid] of [['invalid',false],['invalid',true],['missing',false],['invalid',false]]) {
    const rows=refresh({shipping:state},invalid);
    assert.equal(rows.length,1);
    assert.deepEqual([rows[0].id,rows[0].state,rows[0].assignee,rows[0].listed],[first.id,'open','reviewer',true]);
    assert.ok(!board.history(first.id).some(h=>h.event.startsWith('Finished')));
  }
  const [done]=refresh({});
  assert.deepEqual([done.id,done.state,done.assignee],[first.id,'done','reviewer']);
  refresh({});
  assert.equal(board.history(first.id).filter(h=>h.event.startsWith('Finished')).length,1);
});
