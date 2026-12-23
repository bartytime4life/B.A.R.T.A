import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Accounts } from '../lib/accounts.mjs';
import { Board } from '../lib/board.mjs';

const lead = { login:'lead', role:'manager' }, ann = { login:'ann', role:'member' }, bob = { login:'bob', role:'member' };
const step = extra => ({ key:'review:PR-0001', source:'step', kind:'review', title:'Review purchase request', detail:'5 × TUBE requested.',
  action:'Approve it.', app:'purchasing', duty:'purchase_approver', due:null, severity:'medium', confirm:false, refs:['PR-0001'], sales:[], waits:[], basis:'5', ...extra });
function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const accounts = new Accounts(db), board = new Board(db);
  for (const { login, role } of [lead, ann, bob, { login:'eve', role:'viewer' }]) {
    db.prepare("INSERT INTO users(login,role,salt,password) VALUES(?,?,'',x'')").run(login, role);
  }
  const sync = (steps, settled = true) => board.sync({ steps, settled:() => settled });
  const task = () => board.list()[0];
  const act = (user, action, more = {}) => board.change({ id:task().id, version:task().version, action, ...more }, user, accounts);
  return { board, accounts, sync, task, act, events:() => board.history(task().id).map(e => e.event) };
}
const status = code => error => error.status === code;

test('a step is added once, follows its record and finishes by itself', t => {
  const { board, sync, task, act, events } = setup(t);
  sync([step()]); sync([step()]);
  assert.equal(board.list().length, 1);
  act(ann, 'take');
  sync([step({ detail:'6 × TUBE requested.', basis:'6' })]);
  assert.deepEqual([task().detail, task().assignee, task().state], ['6 × TUBE requested.', 'ann', 'open']);
  sync([], false);
  assert.deepEqual([task().state, task().listed], ['open', false]);
  sync([step({ basis:'6' })]);
  assert.equal(task().listed, true);
  sync([]);
  assert.equal(task().state, 'done');
  sync([]);
  assert.equal(events().filter(e => /^Finished/.test(e)).length, 1);
  sync([step({ basis:'6' })]);
  assert.deepEqual([task().state, task().assignee], ['open', 'ann']);
  assert.match(events()[0], /needed again/);
});

test('a task closed by a person stays closed until its facts change', t => {
  const { sync, task, act } = setup(t);
  sync([step()]);
  assert.throws(() => act(ann, 'close', { note:'Handled' }), status(403));
  act(ann, 'take');
  assert.throws(() => act(ann, 'close', { note:'  ' }), /Enter a reason/);
  act(ann, 'close', { note:'Duplicate request' });
  sync([step()]);
  assert.deepEqual([task().state, task().reason], ['closed', 'Duplicate request']);
  sync([step({ basis:'7' })]);
  assert.deepEqual([task().state, task().reason], ['open', null]);
  act(ann, 'close', { note:'Again' });
  act(bob, 'reopen');
  assert.equal(task().state, 'open');
});

test('only the holder or a manager can hand over, release or close', t => {
  const { sync, task, act } = setup(t);
  sync([step()]);
  act(ann, 'take');
  for (const [action, more] of [['take', {}], ['release', {}], ['assign', { assignee:'bob' }], ['close', { note:'x' }]]) {
    assert.throws(() => act(bob, action, more), e => [403,409].includes(e.status), action);
  }
  assert.throws(() => act(ann, 'assign', { assignee:'eve' }), /active team member/);
  assert.throws(() => act(ann, 'assign', { assignee:'nobody' }), /active team member/);
  act(ann, 'assign', { assignee:'bob' });
  assert.equal(task().assignee, 'bob');
  act(lead, 'release');
  assert.equal(task().assignee, null);
});

test('two people changing the same task cannot overwrite each other', t => {
  const { board, accounts, sync, task } = setup(t);
  sync([step()]);
  const { id, version } = task();
  board.change({ id, version, action:'take' }, ann, accounts);
  assert.throws(() => board.change({ id, version, action:'take' }, lead, accounts), status(409));
});

test('disabling an account returns its work, including work that reopens later', t => {
  const { board, accounts, sync, task, act } = setup(t);
  sync([step()]);
  act(ann, 'take');
  sync([]);
  accounts.toggle({ login:'ann', active:false }, lead);
  board.releaseAll('ann', 'lead');
  sync([step()]);
  assert.deepEqual([task().state, task().assignee], ['open', null]);
});

test('manual tasks are checked, saved once and left alone by the records', t => {
  const { board, sync, task } = setup(t);
  const input = { request:'request-1', title:' Count bikes ', duty:'shipper', due:'2027-01-05', ref:'ds-2002', urgent:true };
  board.create(input, ann); board.create(input, ann);
  sync([]);
  assert.equal(board.list().length, 1);
  assert.deepEqual([task().title, task().refs, task().severity, task().state], ['Count bikes', ['DS-2002'], 'high', 'open']);
  for (const bad of [{ title:'' }, { duty:'boss' }, { duty:'constructor' }, { due:'2027-02-30' }, { ref:'<b>' }, { title:'x'.repeat(121) }, { request:'' }, { title:5 }]) {
    assert.throws(() => board.create({ ...input, request:'request-2', ...bad }, ann), status(400));
  }
});

test('a blocked task keeps its reason until it is unblocked or finished', t => {
  const { sync, task, act, events } = setup(t);
  sync([step()]);
  assert.throws(() => act(ann, 'block', { note:'Waiting' }), status(403));
  act(ann, 'take');
  assert.throws(() => act(ann, 'block', { note:' ' }), /Enter a reason/);
  act(ann, 'block', { note:' Waiting for a quote ' });
  assert.deepEqual([task().state, task().blocked], ['open', 'Waiting for a quote']);
  sync([step({ basis:'6' })]);
  assert.equal(task().blocked, 'Waiting for a quote');
  assert.throws(() => act(bob, 'unblock'), status(403));
  act(ann, 'unblock');
  assert.equal(task().blocked, null);
  assert.equal(events()[0], 'No longer blocked');
  act(ann, 'block', { note:'Again' });
  sync([]);
  assert.deepEqual([task().state, task().blocked], ['done', null]);
  sync([step()]);
  act(ann, 'block', { note:'Again' });
  act(ann, 'close', { note:'Not needed' });
  assert.deepEqual([task().blocked, task().reason], [null, 'Not needed']);
});

test('a database made before tasks could be blocked is upgraded and keeps its tasks', t => {
  const { board, sync, task } = setup(t);
  sync([step()]);
  board.db.exec('ALTER TABLE tasks DROP COLUMN blocked');
  new Board(board.db); new Board(board.db);
  assert.deepEqual([task().title, task().blocked], ['Review purchase request', null]);
});
