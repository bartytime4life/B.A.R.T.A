import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Accounts } from '../lib/accounts.mjs';
import { Board, nextDue } from '../lib/board.mjs';

const lead = { login:'lead', role:'manager' }, ann = { login:'ann', role:'member' }, bob = { login:'bob', role:'member' };
const step = extra => ({ key:'review:PR-0001', source:'step', kind:'review', title:'Review purchase request', detail:'5 × TUBE requested.',
  action:'Approve it.', app:'purchasing', duty:'purchase_approver', due:null, severity:'medium', confirm:false, refs:['PR-0001'], sales:[], waits:[], basis:'5', ...extra });
function setup(t, now) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const accounts = new Accounts(db), board = new Board(db, now);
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

test('changed evidence invalidates pending edits once even when the basis is unchanged', t => {
  const { sync, task, act, events } = setup(t);
  sync([step()]);
  act(ann, 'take');
  let current = step();
  for (const patch of [{ due:'2027-01-15' }, { refs:['PR-0001','MR-0004'] }, { detail:'New delivery date.' },
    { waits:['MR-0004'] }, { basis:'6', detail:'6 × TUBE requested.' }]) {
    const before = task(), logs = events();
    current = { ...current, ...patch };
    sync([current]);
    sync([current]);
    assert.equal(task().version, before.version + 1);
    assert.equal(task().assignee, ann.login);
    assert.throws(() => act(ann, 'close', { version:before.version, note:'Old decision' }), status(409));
    assert.throws(() => act(ann, 'note', { version:before.version, note:'Old count' }), status(409));
    assert.deepEqual(events(), ['Updated from the shared records', ...logs]);
  }
});

test('loss and return of a source each invalidate old versions and keep the assignment and history', t => {
  const { board, sync, task, act, events } = setup(t);
  const work = step({ confirm:true, due:'2027-01-05' });
  sync([work]);
  act(ann, 'take');
  act(ann, 'note', { note:'Asked the supplier' });
  const before = task(), history = board.history(before.id);
  sync([], false);
  sync([], false);
  assert.deepEqual(task(), { ...before, listed:false, version:before.version + 1 });
  const missing = task();
  assert.throws(() => act(ann, 'release', { version:before.version }), status(409));
  assert.throws(() => act(lead, 'close', { note:'No evidence' }), status(409));
  assert.throws(() => act(ann, 'close', { note:'No evidence' }), status(409));
  assert.deepEqual(task(), missing);
  sync([work]);
  sync([work]);
  assert.deepEqual(task(), { ...before, version:before.version + 2 });
  assert.throws(() => act(ann, 'close', { version:missing.version, note:'Old screen' }), status(409));
  assert.deepEqual(board.history(before.id).slice(2), history);
  sync([], false);
  sync([]);
  sync([]);
  assert.equal(task().state, 'done');
  assert.equal(task().version, before.version + 4);
  assert.equal(events().filter(e => /^Finished/.test(e)).length, 1);
  sync([work]);
  assert.equal(task().version, before.version + 5);
  assert.equal(task().state, 'open');
});

test('a source returning unchanged preserves a human closure and a changed basis reopens it once', t => {
  const { sync, task, act } = setup(t);
  sync([step()]);
  act(lead, 'close', { note:'Handled offline' });
  const closed = task();
  sync([], false);
  assert.equal(task().listed, false);
  sync([step()]);
  assert.deepEqual(task(), { ...closed, version:closed.version + 2 });
  sync([step({ basis:'6' })]);
  assert.equal(task().state, 'open');
  assert.equal(task().version, closed.version + 3);
});

test('after an outage, records confirm a human closure exactly once without replacing the original decision', t => {
  let now = new Date('2026-12-22T12:00:00Z');
  const { board, sync, task, act } = setup(t, () => now);
  sync([step()]);
  act(ann, 'take');
  act(ann, 'close', { note:'Rejected in Purchasing' });
  const closed = task();
  now = new Date('2026-12-22T13:00:00Z');
  sync([], false);
  const history = board.history(closed.id);
  assert.equal(history[0].event, 'Could not verify the shared records');
  now = new Date('2026-12-22T14:00:00Z');
  sync([]);
  sync([]);
  assert.deepEqual(task(), { ...closed, state:'done', version:closed.version + 2 });
  const [confirmation, ...previous] = board.history(closed.id);
  assert.deepEqual({ ...confirmation }, {
    at:now.toISOString(), actor:null, event:'Shared records now confirm this step is finished', note:null
  });
  assert.deepEqual(previous, history);
});

test('a repeated finding advances the observation date without invalidating an unchanged decision', t => {
  const { board, sync, task, events } = setup(t);
  const finding = step({ key:'finding:R07:PR-0001', source:'finding', kind:'R07', seen:'2026-12-22' });
  sync([finding]);
  const before = task();
  sync([{ ...finding, seen:'2026-12-23' }]);
  assert.equal(board.get(before.id).seen, '2026-12-23');
  assert.deepEqual(task(), before);
  assert.equal(events().length, 1);
});

test('create retries are scoped to the creator and reject different content without mutating history', t => {
  const { board, act } = setup(t);
  const input = { request:'request-1', title:' Count bikes ', duty:'shipper', detail:'Dock 1', due:'2027-01-05', ref:'ds-2002', urgent:true };
  const first = board.create(input, ann);
  act(lead, 'assign', { assignee:bob.login });
  const original = board.get(first.id), history = board.history(first.id);
  const again = new Board(board.db);
  assert.deepEqual(again.create({ ...input, title:'Count bikes', ref:'DS-2002' }, ann), original);
  for (const patch of [{ title:'Check stock' }, { duty:'planner' }, { detail:'Dock 2' }, { due:null }, { ref:'' }, { urgent:false }]) {
    assert.throws(() => again.create({ ...input, ...patch }, ann), status(409));
  }
  assert.deepEqual(again.get(first.id), original);
  assert.deepEqual(again.history(first.id), history);
  const other = again.create(input, bob);
  assert.notEqual(other.id, first.id);
  assert.deepEqual(again.create(input, bob), other);
  assert.equal(again.list().length, 2);
});

test('legacy request keys still follow the creator after another member takes the task and Workflow restarts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-legacy-'));
  t.after(() => rmSync(dir, { recursive:true, force:true, maxRetries:4 }));
  const path = join(dir, 'workflow.sqlite');
  const input = { request:'legacy-1234', title:'Count bikes', duty:'shipper' };
  const db = new DatabaseSync(path);
  let saved, history;
  try {
    const board = new Board(db);
    const { id, version } = board.create(input, ann);
    // Reproduce the key shape used in existing Workflow files.
    db.prepare('UPDATE tasks SET key=? WHERE id=?').run('manual:' + input.request, id);
    saved = board.change({ id, version, action:'take' }, bob);
    history = board.history(id);
  } finally { db.close(); }
  const reopened = new DatabaseSync(path);
  try {
    const again = new Board(reopened);
    const other = again.create(input, bob);
    assert.notEqual(other.id, saved.id);
    assert.deepEqual(again.create(input, ann), saved);
    assert.throws(() => again.create({ ...input, title:'Other' }, ann), status(409));
    assert.deepEqual(again.get(saved.id), saved);
    assert.deepEqual(again.history(saved.id), history);
  } finally { reopened.close(); }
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

test('work that is too early waits, unless somebody is already on it', t => {
  const { board, sync, task, act } = setup(t);
  const early = step({ early:true });
  sync([early]);
  assert.equal(board.list().length, 0);
  // A list from an earlier version drops what nobody touched.
  sync([step()]); sync([early]);
  assert.equal(board.list().length, 0);
  sync([step()]);
  act(ann, 'take');
  sync([{ ...early, detail:'6 × TUBE requested.' }]);
  assert.deepEqual([task().state, task().assignee, task().detail], ['open', 'ann', '6 × TUBE requested.']);
  act(ann, 'close', { note:'Bought early' });
  sync([early]);
  assert.equal(task().state, 'closed');
});

test('splitting a vendor return keeps what a buyer already decided', t => {
  const { board, sync, act } = setup(t);
  const stock = step({ key:'return:SH-0001:1', kind:'vendor_return', duty:'buyer', confirm:true });
  const credit = step({ key:'return-credit:SH-0001:1', kind:'vendor_credit', duty:'payables_clerk', confirm:true, splitFrom:stock.key });
  sync([stock]);
  act(lead, 'close', { note:'Credit received' });
  for (let i = 0; i < 2; i++) sync([{ ...stock, duty:'receiver' }, credit]);
  assert.deepEqual(board.list().map(x => [x.state, x.reason]), Array(2).fill(['closed', 'Credit received']));
  // A return decided after the split still needs its credit checked.
  const next = { ...stock, key:'return:SH-0002:1', duty:'receiver' };
  sync([next, { ...credit, key:'return-credit:SH-0002:1', splitFrom:next.key }]);
  assert.equal(board.list().filter(x => x.state === 'open').length, 2);
});

test('a repeating task returns 14 days before its next date, once, for the same person', t => {
  let now = '2026-12-30T12:00:00Z';
  const { board, accounts, task, act } = setup(t, () => new Date(now));
  const input = { request:'request-1', title:'Reconcile the bank', duty:'payables_clerk', due:'2026-12-31', repeat:'monthly' };
  board.create(input, ann);
  assert.equal(task().next, '2027-01-31');
  act(ann, 'take');
  act(ann, 'close', { note:'Done' });
  assert.equal(board.list().length, 1);
  now = '2027-01-17T12:00:00Z';
  for (let i = 0; i < 2; i++) assert.equal(board.list().length, 2);
  assert.deepEqual([task().state, task().due, task().next, task().assignee], ['open', '2027-01-31', '2027-02-28', 'ann']);
  // The day returns after a shorter month.
  now = '2027-02-20T12:00:00Z';
  act(ann, 'close', { note:'Done' });
  assert.deepEqual([task().due, task().next], ['2027-02-28', '2027-03-31']);
  assert.throws(() => act(bob, 'stop'), status(403));
  act(ann, 'stop');
  assert.throws(() => act(ann, 'stop'), status(409));
  act(ann, 'close', { note:'Done' });
  now = '2027-06-01T12:00:00Z';
  assert.equal(board.list().filter(x => x.state === 'open').length, 0);
  for (const bad of [{ due:'' }, { repeat:'daily' }, { repeat:'constructor' }]) {
    assert.throws(() => board.create({ ...input, request:'request-2', ...bad }, ann), status(400));
  }
  // Nobody gets work while their account is off.
  now = '2027-06-02T12:00:00Z';
  board.create({ ...input, request:'request-3', due:'2027-06-04', repeat:'weekly' }, bob);
  act(bob, 'take');
  act(bob, 'close', { note:'Done' });
  accounts.toggle({ login:'bob', active:false }, lead);
  assert.deepEqual([task().due, task().assignee], ['2027-06-11', null]);
});

test('yearly dates survive a leap day', () => {
  assert.equal(nextDue('2028-02-29', 'yearly', 29), '2029-02-28');
  assert.equal(nextDue('2031-02-28', 'yearly', 29), '2032-02-29');
  assert.equal(nextDue('2026-12-28', 'weekly', 28), '2027-01-04');
});
