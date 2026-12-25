// The list of confirmed orders that Sales keeps in the shared folder.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { configuration } from '../lib/config.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { integrate } from '../lib/integration.mjs';
import { readWaiting } from '../lib/waiting.mjs';
import { buildReport } from '../src/report.mjs';

const site = demoSnapshot().site.site;
const one = { reference:'SO-1001-0a1b2c3d', stage:'confirmed', due_date:'2026-12-29', lines:2, accepted:0 };
const two = { reference:'SO-1002-0a1b2c3d', stage:'retry', due_date:'2026-12-28', lines:2, accepted:1 };
const list = (...orders) => ({ spec:'0.2.3', site, app:'sales', orders });

function folder(t) {
  const root = mkdtempSync(join(tmpdir(), 'workflow-waiting-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  return { root, put(value) {
    mkdirSync(join(root, 'sales'), { recursive:true });
    writeFileSync(join(root, 'sales', 'waiting.json'), typeof value === 'string' ? value : JSON.stringify(value));
  } };
}
function read(root, options = {}) {
  const snapshot = demoSnapshot();
  return integrate(snapshot, buildReport(snapshot, { demo:true }), { today:'2026-12-22', since:'2026-11-22', root, ...options });
}
const bookings = work => work.steps.filter(s => s.kind === 'booking');

test('confirmed orders become tasks until Sales takes them off its list', t => {
  const { root, put } = folder(t);
  put(list(one, two));
  const work = read(root), [first, second] = bookings(work);
  assert.equal(first.key, 'sales-file:SO-1001-0a1b2c3d');
  assert.equal(first.title, 'Send SO-1001 to Demand Desk');
  assert.deepEqual([first.duty, first.due, first.severity, first.confirm], ['requester','2026-12-29','medium',false]);
  assert.equal(second.title, 'Finish sending SO-1002 to Demand Desk');
  assert.match(second.detail, /1 of 2 lines/);
  assert.equal(second.severity, 'high');
  assert.equal(work.waiting.count, 2);
  put(list(two));
  const later = read(root);
  assert.equal(later.settled(first), true);
  assert.equal(later.settled(second), false);
});

test('a list that is missing or damaged proves nothing', t => {
  const { root, put } = folder(t);
  put(list(one));
  const [step] = bookings(read(root));
  for (const bad of ['', '{', list(one, one), { ...list(one), site:'other-site' }, { ...list(one), spec:'0.3.0' },
    list({ ...one, stage:'sent' }), list({ ...one, due_date:'2026-02-30' }), list({ ...one, accepted:3 }),
    list({ ...one, reference:'<b>SO-1001</b>' }), list(null)]) {
    put(bad);
    const work = read(root), repair = work.steps.find(s => s.key === 'feed:sales-waiting');
    assert.equal(repair.duty, 'site_admin');
    assert.equal(work.settled(step), false);
    assert.equal(work.settled(repair), false);
    assert.doesNotMatch(JSON.stringify(repair), new RegExp(root));
    put(list());
    assert.equal(read(root).settled(repair), true);
  }
  rmSync(join(root, 'sales'), { recursive:true });
  const gone = read(root);
  assert.equal(gone.waiting, null);
  assert.equal(gone.settled(step), false);
});

test('the list takes the place of an export', t => {
  const { root, put } = folder(t), salesFile = join(root, 'none.csv');
  const before = read(root, { salesFile }).steps.find(s => s.key === 'feed:sales-export');
  assert.ok(before);
  put(list(one));
  const work = read(root, { salesFile });
  assert.equal(work.steps.some(s => s.key === 'feed:sales-export'), false);
  assert.equal(work.settled(before), true);
});

test('a linked list is refused', t => {
  const { root, put } = folder(t);
  put(list(one));
  const other = folder(t).root;
  try { symlinkSync(join(root, 'sales'), join(other, 'sales'), 'dir'); }
  catch (error) { if (error.code === 'EPERM') return t.skip('Cannot create symlinks on this host.'); throw error; }
  assert.equal(readWaiting(other, site).state, 'invalid');
});

test('every B.A.R.T.A app has a link, and a team address shows only the ones that are set', () => {
  const base = { WORKFLOW_HOME:join(tmpdir(), 'none') };
  const { links } = configuration(base);
  assert.equal(Object.keys(links).length, 12);
  assert.equal(links.payroll, 'http://127.0.0.1:4420');
  assert.deepEqual(configuration({ ...base, WORKFLOW_ORIGIN:'https://work.example', WORKFLOW_TRAINING_URL:'https://train.example' }).links,
    { training:'https://train.example' });
});
