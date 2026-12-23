import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { once } from 'node:events';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { configuration } from '../lib/config.mjs';
import { writeDemo } from '../lib/demo.mjs';
import { buildServer } from '../server.mjs';

const manager = { login:'manager', password:'synthetic manager password' };
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-test-')), root = join(dir, 'site');
  writeDemo(root);
  const env = { WORKFLOW_HOME:join(dir, 'home'), WORKFLOW_DATA_ROOT:root };
  let server;
  const close = async () => { if (server) { const s = server; server = null; s.close(); s.closeAllConnections(); await once(s, 'close'); } };
  t.after(async () => { await close(); rmSync(dir, { recursive:true, force:true, maxRetries:4 }); });
  async function start(more = {}, demo = false) {
    await close();
    const config = configuration({ ...env, ...more }, demo);
    server = buildServer(config);
    await once(server.listen(0, '127.0.0.1'), 'listening');
    const origin = config.origin ?? 'http://127.0.0.1:' + server.address().port, port = server.address().port;
    return () => {
      let cookie = '';
      return async (path, body, status = 200, { headers = {}, raw, bare } = {}) => {
        const req = request({ host:'127.0.0.1', port, path, method:body ? 'POST' : 'GET', agent:false,
          headers:{ host:new URL(origin).host, cookie, ...(body ? { 'content-type':'application/json' } : {}), ...(body && !bare ? { origin } : {}), ...headers } });
        req.end(raw ?? (body ? JSON.stringify(body) : undefined));
        const [res] = await once(req, 'response');
        const issued = res.headers['set-cookie']?.[0];
        if (issued) cookie = issued.split(';')[0];
        let text = '';
        for await (const part of res.setEncoding('utf8')) text += part;
        assert.equal(res.statusCode, status, path + ' ' + text.slice(0,200));
        return { body:res.headers['content-type'].startsWith('application/json') ? JSON.parse(text) : text, issued, headers:res.headers };
      };
    };
  }
  return { start, close, root, env };
}
// Save a summary the way Operations --watch does, with or without its findings.
function saveReport(root, change = r => r) {
  const report = change({ ...JSON.parse(readFileSync(new URL('../lib/demo-report.json', import.meta.url))), demo:false });
  mkdirSync(join(root, 'reconcile'), { recursive:true });
  writeFileSync(join(root, 'reconcile', `operations-${report.today}-${report.digest}.json`), JSON.stringify(report));
}

test('first account is created locally, then HTTPS sign-in protects every record', async t => {
  const { start, env } = workspace(t);
  const secure = { WORKFLOW_ORIGIN:'https://work.example.test' };
  assert.throws(() => buildServer(configuration({ ...env, ...secure })), /first manager/);
  const local = (await start())();
  assert.equal((await local('/api/session')).body.setup, true);
  for (const path of ['/api/state','/api/refresh','/api/history/1']) await local(path, undefined, 401);
  for (const path of ['/api/tasks','/api/team','/api/password']) await local(path, { action:'create' }, 401);
  await local('/api/setup', { ...manager, password:'short' }, 400);
  assert.match((await local('/api/setup', manager)).issued, /^workflow_local=/);
  await local('/api/setup', manager, 403);
  const page = (await start(secure))();
  await page('/api/setup', manager, 403);
  await page('/api/login', manager, 403, { headers:{ origin:'https://other.example.test' } });
  await page('/api/login', manager, 403, { bare:true });
  await page('/api/login', manager, 403, { headers:{ host:'other.example.test' } });
  await page('/api/login', { ...manager, password:'a wrong password' }, 401);
  const { issued, headers } = await page('/api/login', manager);
  for (const part of ['HttpOnly','SameSite=Strict','Path=/','Secure']) assert.ok(issued.split('; ').includes(part));
  assert.match(issued, /^__Host-workflow=/);
  assert.match(headers['content-security-policy'], /default-src 'self'/);
  const { body } = await page('/api/state');
  assert.deepEqual(body.links, {});
  assert.doesNotMatch(JSON.stringify(body), /password|"salt"|"key"|"basis"/);
  await page('/api/logout', {});
  await page('/api/state', undefined, 401);
});

test('members work, viewers read, managers run the team', async t => {
  const client = await workspace(t).start();
  const lead = client(), member = client(), viewer = client();
  await lead('/api/setup', manager);
  const casey = { login:'Casey', role:'member', password:'synthetic member password', duties:['buyer'] };
  const vic = { login:'vic', role:'viewer', password:'synthetic viewer password', duties:['buyer'] };
  await lead('/api/team', casey); await lead('/api/team', vic);
  await lead('/api/team', { ...casey, login:'other', duties:['king'] }, 400);
  await member('/api/login', casey); await viewer('/api/login', vic);
  await member('/api/team', { action:'duties', login:'casey', duties:[] }, 403);
  const state = (await member('/api/state')).body;
  assert.deepEqual([state.user.duties, state.team], [['buyer'], []]);
  assert.deepEqual(state.people.map(p => p.login), ['casey','manager']);
  const task = state.tasks.find(x => x.kind === 'request');
  await viewer('/api/tasks', { action:'take', id:task.id, version:task.version }, 403);
  await viewer('/api/tasks', { action:'create', request:'request-1', title:'x', duty:'buyer' }, 403);
  const { body:taken } = await member('/api/tasks', { action:'take', id:task.id, version:task.version });
  await lead('/api/tasks', { action:'release', id:task.id, version:task.version }, 409);
  await member('/api/tasks', { action:'note', id:task.id, note:'Asked for a quote' });
  assert.deepEqual((await viewer('/api/history/' + task.id)).body.map(h => [h.actor, h.event]),
    [['casey','Added a note'], ['casey','Took this task'], [null,'Added from the shared records']]);
  await lead('/api/team', { action:'duties', login:'casey', duties:['receiver'] });
  assert.deepEqual((await member('/api/state')).body.user.duties, ['receiver']);
  await lead('/api/team', { action:'toggle', login:'Casey', active:false });
  await member('/api/state', undefined, 401);
  const after = (await lead('/api/state')).body.tasks.find(x => x.id === task.id);
  assert.equal(after.assignee, null);
  assert.ok(after.version > taken.version);
});

test('malformed requests change nothing', async t => {
  const page = (await workspace(t).start())();
  await page('/api/setup', manager);
  const before = (await page('/api/state')).body.tasks;
  await page('/api/tasks', {}, 415, { headers:{ 'content-type':'text/plain' } });
  await page('/api/tasks', {}, 400, { raw:'{' });
  await page('/api/tasks', [], 400);
  await page('/api/tasks', { note:'x'.repeat(70000) }, 413);
  for (const id of [undefined, '1', -1, 1e9, { a:1 }]) await page('/api/tasks', { action:'take', id }, 404);
  await page('/api/tasks', { action:'constructor', id:before[0].id, version:before[0].version }, 400);
  await page('/api/tasks', { action:'note', id:before[0].id, note:{} }, 400);
  await page('/api/history/1%20OR%201', undefined, 404);
  await page('/../server.mjs', undefined, 404);
  assert.deepEqual((await page('/api/state')).body.tasks, before);
});

test('people and their work survive a restart, and the other apps\' files are never touched', async t => {
  const { start, root, env, close } = workspace(t);
  saveReport(root);
  const fingerprint = () => readdirSync(root, { recursive:true, withFileTypes:true }).filter(f => f.isFile())
    .map(f => join(f.parentPath, f.name)).sort().map(f => f + hash('sha256', readFileSync(f)));
  const files = fingerprint();
  const page = (await start())();
  await page('/api/setup', manager);
  const { body:first } = await page('/api/state');
  assert.equal(first.feeds.operations.state, 'verified');
  const finding = first.tasks.find(x => x.kind === 'R07');
  await page('/api/tasks', { action:'take', id:finding.id, version:finding.version });
  // A damaged batch leaves its tasks open, and says so.
  const batch = join(root, 'outbox', 'purchasing', 'purchasing.requisition.000001.jsonl'), good = readFileSync(batch);
  appendFileSync(batch, ' ');
  const { body:damaged } = await page('/api/refresh');
  assert.equal(damaged.feeds.purchasing.state, 'invalid');
  const review = damaged.tasks.find(x => x.kind === 'review');
  assert.deepEqual([review.state, review.listed], ['open', false]);
  writeFileSync(batch, good);
  assert.equal((await page('/api/refresh')).body.tasks.find(x => x.kind === 'review').listed, true);
  // A later check without the finding settles it.
  saveReport(root, r => ({ ...r, today:'2026-12-23', findings:r.findings.filter(f => f.code !== 'R07') }));
  assert.equal((await page('/api/refresh')).body.tasks.find(x => x.id === finding.id).state, 'done');
  rmSync(join(root, 'reconcile', readdirSync(join(root, 'reconcile')).at(-1)));
  assert.deepEqual(fingerprint(), files);
  const again = (await start())();
  await again('/api/login', manager);
  assert.equal((await again('/api/state')).body.tasks.length, first.tasks.length);
  await close();
  const other = JSON.parse(readFileSync(join(root, 'site.json')));
  writeFileSync(join(root, 'site.json'), JSON.stringify({ ...other, site:'another-site' }));
  assert.throws(() => buildServer(configuration(env)), /original WORKFLOW_DATA_ROOT/);
});

test('a damaged or foreign Operations summary is refused', async t => {
  const { start, root } = workspace(t);
  saveReport(root, r => ({ ...r, site:{ ...r.site, site:'another-site' } }));
  const page = (await start())();
  await page('/api/setup', manager);
  const { body } = await page('/api/state');
  assert.equal(body.feeds.operations.state, 'invalid');
  assert.ok(!body.tasks.some(x => x.source === 'finding'));
});

test('Workflow is useful alone, and the sample resets', async t => {
  const { start, env } = workspace(t);
  delete env.WORKFLOW_DATA_ROOT;
  const alone = (await start())();
  await alone('/api/setup', manager);
  await alone('/api/tasks', { action:'create', request:'request-1', title:'Order labels', duty:'buyer' });
  const { body } = await alone('/api/state');
  assert.deepEqual([body.site, body.tasks.length], [null, 1]);
  const sample = (await start({}, true))();
  for (const path of ['/','/app.js','/style.css','/mark.svg']) assert.ok((await sample(path)).body.length);
  const task = (await sample('/api/state')).body.tasks[0];
  await sample('/api/tasks', { action:'take', id:task.id, version:task.version });
  await sample('/api/team', { login:'x' }, 404);
  const restarted = (await start({}, true))();
  assert.equal((await restarted('/api/state')).body.tasks[0].assignee, null);
});

test('a Sales export adds its orders, and a bad one leaves the other apps alone', async t => {
  const { start, root } = workspace(t);
  const file = join(root, '..', 'Sales-orders.csv');
  const head = ['Order','Customer','Ledger ID','Customer PO','Due','Stage','USD before tax and freight','Desk reference','Demand signals','Dispatches','Material needs','Purchasing records','Review'];
  const save = stage => writeFileSync(file, [head, ['SO-1009','Secret customer','','','2027-01-08',stage,'10.00','SO-1009-5e1f0a09','','','','','No']]
    .map(r => r.map(c => `"${c}"`).join(',')).join('\r\n'));
  save('confirmed');
  const page = (await start({ WORKFLOW_SALES_CSV:realpathSync(file) }))();
  await page('/api/setup', manager);
  const handoff = body => body.tasks.find(x => x.kind === 'handoff');
  const { body:first } = await page('/api/state');
  assert.deepEqual([first.feeds.sales.state, handoff(first).refs], ['verified', ['SO-1009-5e1f0a09']]);
  assert.doesNotMatch(JSON.stringify(first), /Secret customer/);
  writeFileSync(file, 'broken');
  const { body:bad } = await page('/api/refresh');
  assert.deepEqual([bad.feeds.sales.state, bad.feeds.purchasing.state], ['invalid', 'verified']);
  assert.deepEqual([handoff(bad).state, handoff(bad).listed, bad.tasks.length], ['open', false, first.tasks.length]);
  save('sent');
  assert.equal(handoff((await page('/api/refresh')).body).state, 'done');
});

test('settings refuse unsafe addresses', () => {
  const home = { WORKFLOW_HOME:tmpdir() };
  assert.equal(configuration(home).port, 4370);
  for (const bad of [{ WORKFLOW_HOME:'data' }, { WORKFLOW_DATA_ROOT:' ' }, { WORKFLOW_SALES_CSV:'orders.csv' }, { WORKFLOW_SALES_CSV:join(tmpdir(), 'orders.csv') }, { WORKFLOW_PORT:'0' }, { WORKFLOW_BIND:'0.0.0.0' },
    { WORKFLOW_ORIGIN:'http://work.example.test' }, { WORKFLOW_ORIGIN:'https://work.example.test/' }, { WORKFLOW_SALES_URL:'javascript:alert(1)' }]) {
    assert.throws(() => configuration({ ...home, ...bad }), JSON.stringify(bad));
  }
});
