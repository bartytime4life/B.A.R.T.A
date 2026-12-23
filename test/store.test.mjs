import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { Store } from '../lib/store.mjs';

const source = {
  id: 'ship:DS-1010', app: 'shipping', title: 'Pack the remaining kits', priority: 'medium',
  detail: 'Two kits left', action: 'Check the dock.', due: '2027-01-12', refs: ['DS-1010', 'SH-3030'],
  evidence: [{label: 'Ordered', value: '3'}, {label: 'Shipped', value: '1'}]
};
const manual = {
  app: 'sales', title: '  Check date with buyer  ', detail: 'Buyer called.\nNeeds a Friday delivery.',
  owner: 'Morgan', due: '2028-02-29', priority: 'high', refs: ['SO-1234', ' DS-1010 ', 'SO-1234']
};
function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  return {db, store: new Store(db, 'midwest')};
}
function edit({id, version, fingerprint, owner, status, due}, overrides = {}) {
  return {id, version, fingerprint, owner, status, due, note: '', ...overrides};
}

test('writes a manual handoff, trims and deduplicates references, and appends actor history', t => {
  const {store} = setup(t);
  const first = store.save([], manual, 'operator');
  assert.equal(first.title, 'Check date with buyer');
  assert.deepEqual(first.refs, ['SO-1234', 'DS-1010']);
  assert.equal(first.manual, true);
  assert.equal(first.status, 'todo');
  assert.deepEqual(store.list([]), [first]);
  const next = store.save([], edit(first, {
    owner: 'Alex', status: 'blocked', note: '  Waiting for reply  ', due: null,
    title: 'cannot change title', actor: 'cannot change actor'
  }), 'manager');
  assert.equal(next.title, first.title);
  assert.deepEqual(store.list([]), [next]);
  assert.deepEqual(store.history(first.id), [
    {at: next.updatedAt, actor: 'manager', version: 2, owner: 'Alex', status: 'blocked', note: 'Waiting for reply', due: null},
    {at: first.updatedAt, actor: 'operator', version: 1, owner: 'Morgan', status: 'todo', note: '', due: '2028-02-29'}
  ]);
});

test('source drift reopens reviewed work, but reordering equivalent records does not', t => {
  const {store} = setup(t);
  const [fresh] = store.list([source]);
  assert.equal(fresh.version, 0);
  assert.deepEqual(store.history(source.id), []);
  const finish = edit(fresh, {status: 'done', note: 'Checked with receiving'});
  const done = store.save([source], finish, 'operator');
  const reordered = {...source, evidence: source.evidence.toReversed(), refs: source.refs.toReversed()};
  assert.equal(store.list([reordered])[0].status, 'done');
  const changed = {...source, evidence: [{label: 'Ordered', value: '4'}, source.evidence[1]]};
  const [task] = store.list([changed]);
  assert.equal(task.status, 'todo');
  assert.equal(task.changed, true);
  assert.equal(task.reopened, true);
  assert.throws(() => store.save([changed], edit(done, {status:'doing'}), 'manager'), {status:409});
  assert.equal(store.history(task.id).length, 1);
  const saved = store.save([changed], edit(task, {status:'doing'}), 'manager');
  assert.equal(saved.version, 2);
  assert.equal(saved.changed, false);
  assert.equal(saved.reopened, false);
});

test('due dates follow source revisions unless explicitly overridden, with historical dates preserved', t => {
  const {store} = setup(t);
  const [fresh] = store.list([source]);
  store.save([source], edit(fresh), 'clerk');
  const updated = {...source, due:'2027-01-13'};
  const [task] = store.list([updated]);
  assert.equal(task.due, updated.due);
  store.save([updated], edit(task, {due:'2027-02-01'}), 'clerk');
  const [overridden] = store.list([source]);
  assert.equal(overridden.due, '2027-02-01');
  assert.equal(store.save([source], edit(overridden, {due:null}), 'clerk').due, source.due);
  assert.deepEqual(store.history(task.id).map(r => r.due), [source.due, '2027-02-01', source.due]);
});

test('missing source work is inactive, visible only if edited, and cannot be edited until it returns', t => {
  const {store} = setup(t);
  const [fresh] = store.list([source, {...source,id:'other'}]);
  const saved = store.save([source], edit(fresh, {owner: 'Lee'}), 'operator');
  assert.deepEqual(store.list([]), [{...saved, inactive:true}]);
  assert.throws(() => store.save([], edit(saved), 'operator'), {status:409});
  assert.throws(() => store.save([], edit(saved, {id:'missing'}), 'operator'), {status:404});
  assert.deepEqual(store.list([source]), [saved]);
  assert.throws(() => store.list([source, source]), {status:409});
  assert.throws(() => store.save([source, source], edit(saved), 'operator'), {status:409});
});

test('separate database connections cannot overwrite a stale version or bind a second site', t => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-store-'));
  t.after(() => rmSync(dir, {recursive:true, force:true, maxRetries:3}));
  const file = join(dir, 'workflow.sqlite');
  const a = new DatabaseSync(file), b = new DatabaseSync(file);
  try {
    const one = new Store(a, 'site-a'), two = new Store(b, 'site-a');
    const [task] = one.list([source]);
    const saved = two.save([source], edit(task, {owner:'Casey'}), 'lead');
    assert.throws(() => one.save([source], edit(task, {owner:'Jess'}), 'lead'), {status:409});
    assert.throws(() => new Store(b, 'site-b'), {status:409});
    assert.deepEqual(one.list([source]), [saved]);
    assert.equal(two.history(task.id).length, 1);
  } finally { a.close(); b.close(); }
  const again = new DatabaseSync(file);
  try {
    assert.throws(() => new Store(again, 'site-b'), {status:409});
    assert.equal(new Store(again, 'site-a').list([source])[0].owner, 'Casey');
  } finally { again.close(); }
});

test('invalid input and missing outcomes never create a revision', t => {
  const {store} = setup(t);
  for (const input of [
    [], null, 'bad', {}, {app:'missing'}, {title:'  '}, {title:'a'.repeat(141)}, {owner:'A\0B'},
    {detail:'x'.repeat(2001)}, {refs:Array(21).fill('a')}, {refs:[5]}, {refs:'SO-1000'}, {priority:'urgent'},
    {due:'2027-02-29'}, {due:'2027-01-01T04:00:00Z'}, {due:3}, {id:null}
  ]) {
    const data = !input || Array.isArray(input) || typeof input !== 'object' || !Object.keys(input).length
      ? input : {...manual, ...input};
    assert.throws(() => store.save([], data, 'editor'), {status:400});
  }
  assert.deepEqual(store.list([]), []);
  const [task] = store.list([source]);
  for (const patch of [
    {status:'blocked'}, {status:'done',note:'  '}, {status:'posted'}, {note:'x'.repeat(2001)}, {owner:null}, {due:''}
  ]) assert.throws(() => store.save([source], edit(task, patch), 'editor'), {status:400});
  assert.throws(() => store.save([source], edit(task), ''), {status:400});
  assert.deepEqual(store.history(task.id), []);
});

test('failed writes roll back and keep SQLite diagnostics out of user messages', t => {
  const {db,store} = setup(t);
  db.exec("CREATE TRIGGER prevent_write AFTER INSERT ON workflow_revisions BEGIN SELECT RAISE(ABORT, 'private details'); END");
  assert.throws(() => store.save([], manual, 'operator'), e => e.status === 503 && !e.message.includes('private'));
  assert.equal(db.isTransaction, false);
  assert.deepEqual(store.list([]), []);
  db.exec('DROP TRIGGER prevent_write');
  assert.equal(store.save([], manual, 'operator').version, 1);
});
