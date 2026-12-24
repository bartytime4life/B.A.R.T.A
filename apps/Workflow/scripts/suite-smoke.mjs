// Opt-in only. Follow one purchase through the real Purchasing Manager and
// Operations code, using files that the real Demand Desk and Shipping published.
// node scripts/suite-smoke.mjs [parent-of-checkouts]
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mock } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildServer } from '../server.mjs';

const parent = resolve(process.argv[2] || join(import.meta.dirname, '../..'));
const folder = (...names) => {
  const name = names.find(n => existsSync(join(parent, n)));
  if (!name) throw Error('Missing checkout ' + names[0] + ' in ' + parent);
  return join(parent, name);
};
const purchasing = folder('purchasing-manager', 'Purchasing Manager'), operations = folder('Operations', 'operations');
const load = (dir, file) => import(pathToFileURL(join(dir, file)));
const text = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');

// operations-smoke compares all bundled reader modules with the pinned
// checkout. Here, verify the four producers share the same alignment set.
const shipping = folder('bartytime4life-Shipping---Receiving', 'Shipping---Receiving', 'Shipping & Receiving');
const set = dir => JSON.parse(text(join(dir, 'docs/alignment/CHECKSUMS.json'))).set;
for (const dir of [purchasing, operations, shipping, folder('Accounting', 'accounting'), folder('production-demand-desk')]) {
  assert.equal(set(dir), set(join(import.meta.dirname, '..')), 'Contract differs in ' + dir);
}

// The recorded need has to be ordered by January 11, 2027. Requests appear
// 14 days before, so the cycle starts a week ahead of it.
mock.timers.enable({ apis:['Date'], now:Date.parse('2027-01-04T15:00:00Z') });

const { initial, apply, reconcile } = await load(purchasing, 'workflow.mjs');
const { createOutbox, numberSuppliers } = await load(purchasing, 'outbox.mjs');
const { reader, requestNeeds } = await load(purchasing, 'needs.mjs');
const { buildReport } = await load(operations, 'src/report.mjs');
const { readSnapshot } = await load(operations, 'src/reader.mjs');
const { saveReport } = await load(operations, 'src/watch.mjs');

const dir = mkdtempSync(join(realpathSync(tmpdir()), 'workflow-suite-')), root = join(dir, 'site');
const sql = new DatabaseSync(':memory:');
let server;
const trail = [];
try {
  mkdirSync(join(root, 'outbox'), { recursive:true });
  cpSync(join(purchasing, 'docs/alignment/site.example.json'), join(root, 'site.json'));
  cpSync(join(purchasing, 'fixtures/desk'), join(root, 'outbox/desk'), { recursive:true });
  const site = JSON.parse(text(join(root, 'site.json')));
  const ana = { id:1, name:'Ana', role:'Admin' }, bo = { id:2, name:'Bo', role:'Admin' };
  const db = initial('blank');
  const outbox = createOutbox(sql, join(root, 'outbox/purchasing'), site);
  const act = (user, command) => {
    apply(db, user, command);
    reconcile(db);
    numberSuppliers(db);
    const held = outbox.stage(db, user);
    assert.ok(!held?.length, 'Purchasing held a record: ' + JSON.stringify(held));
    outbox.flush();
  };
  act(ana, { type:'vendor', data:{ name:'Example Rim Co.', category:'Parts', terms:'Net 30', email:'', contact:'', notes:'' } });
  act(ana, { type:'inventory', data:{ id:'WHEEL-26', name:'Wheel', supplier:'Example Rim Co.', unit:'ea', multiple:1,
    safety:0, point:0, target:50, lead:7, price:25, auto:false, onHand:0 } });

  server = buildServer({ root, home:join(dir, 'home'), links:{} });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  async function api(path, body) {
    const req = request(origin + '/api/' + path, { method:body ? 'POST' : 'GET', agent:false, headers:{ origin, cookie, 'content-type':'application/json' } });
    req.end(body && JSON.stringify(body));
    const [res] = await once(req, 'response');
    if (res.headers['set-cookie']) cookie = res.headers['set-cookie'][0].split(';')[0];
    let reply = '';
    for await (const part of res.setEncoding('utf8')) reply += part;
    assert.equal(res.statusCode, 200, reply);
    return JSON.parse(reply);
  }
  await api('setup', { login:'lead', password:'synthetic suite password' });
  // The step the named record needs now. Every earlier one must have finished.
  async function expect(kind, ref) {
    const { tasks, feeds } = await api('refresh');
    assert.equal(feeds.purchasing.state, 'verified', feeds.purchasing.issue);
    const open = tasks.filter(t => t.state === 'open' && t.refs[0] === ref);
    assert.deepEqual(open.map(t => t.kind), kind ? [kind] : [], ref);
    if (kind) trail.push(`${kind} ${ref}`);
    return open[0];
  }
  const need = await expect('request', 'MR-0002');
  await api('tasks', { action:'take', id:need.id, version:need.version });
  const needs = reader(join(root, 'outbox/desk'), site)();
  requestNeeds(db, ana, { ids:['MR-0002'] }, needs);
  const [asked] = db.requests;
  act(ana, { type:'vendor', data:{ name:'Tire Town', category:'Parts', terms:'Net 30', email:'', contact:'', notes:'' } });
  await expect(null, 'MR-0002');
  await expect('review', asked.id);
  act(bo, { type:'transition', kind:'PR', id:asked.id, status:'Approved' });
  await expect('order', asked.id);
  act(ana, { type:'document', kind:'PO', request:asked.id, data:{ supplier:asked.supplier, category:asked.category,
    due:asked.due, requester:asked.requester, lines:asked.lines } });
  await expect(null, asked.id);
  const [order] = db.orders;
  const move = (user, status) => act(user, { type:'transition', kind:'PO', id:order.id, status });
  await expect('submit', order.id);
  move(ana, 'Pending approval');
  await expect('approve', order.id);
  move(bo, 'Approved');
  await expect('issue', order.id);
  move(ana, 'Issued');
  await expect(null, order.id);
  const sale = async () => (await api('state')).sales.find(s => s.id === 'DS-0001');
  // The bike's other part, a tire, still has nobody working on it.
  assert.deepEqual((await sale()).stages.ordered, { done:1, total:2 });
  act(bo, { type:'receive', id:order.id, data:{ q0:asked.lines[0].qty } });
  await expect(null, order.id);
  assert.deepEqual((await sale()).stages.received, { done:1, total:2 });

  // Operations checks the same files, and Workflow picks up what it finds.
  const report = buildReport(readSnapshot(root), {});
  assert.ok(saveReport(root, report));
  const { feeds, tasks } = await api('refresh');
  assert.deepEqual([feeds.operations.state, feeds.operations.stale, feeds.operations.records], ['verified', false, report.findings.length]);
  // Operations checks existing manifests. Workflow also tracks the two
  // publishers deliberately absent in this Purchasing-only scenario.
  const findings = tasks.filter(t => t.source === 'finding' && t.state === 'open');
  assert.deepEqual(findings.filter(t => t.kind === 'R11').map(t => t.title).sort(),
    ['Ledger feed unavailable', 'Shipping feed unavailable']);
  assert.deepEqual([...new Set(findings.filter(t => t.kind !== 'R11').map(t => t.kind))].sort(),
    [...new Set(report.findings.map(f => f.code).filter(code => !['R02','R05','R15'].includes(code)))].sort());
  console.log('PASS • ' + trail.join(' → '));
} finally {
  if (server) await new Promise(done => server.close(done));
  sql.close();
  rmSync(dir, { recursive:true, force:true, maxRetries:4 });
}
