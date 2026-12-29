import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { configuration } from '../lib/config.mjs';
import { DatabaseSync } from 'node:sqlite';
import { readSnapshot } from '../lib/reader.mjs';
import { digestOf } from '../lib/report.mjs';
import { writeDemo } from '../lib/demo.mjs';
import { Accounts } from '../lib/accounts.mjs';
import { Board } from '../lib/board.mjs';
import { openBoard } from '../lib/storage.mjs';
import { buildServer } from '../server.mjs';

const manager = { login:'manager', password:'synthetic manager password' };
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-test-')), root = join(dir, 'site');
  writeDemo(root);
  const env = { WORKFLOW_HOME:join(dir, 'home'), WORKFLOW_DATA_ROOT:root };
  let server;
  const close = async () => { if (server) { const s = server; server = null; s.close(); s.closeAllConnections(); await once(s, 'close'); } };
  t.after(async () => { await close(); rmSync(dir, { recursive:true, force:true, maxRetries:4 }); });
  async function start(more = {}, demo = false, mail) {
    await close();
    const config = configuration({ ...env, ...more }, demo);
    if (mail) config.mail = mail;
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
        if(Array.isArray(status)) assert.ok(status.includes(res.statusCode),path+" "+res.statusCode);
        else assert.equal(res.statusCode, status, path + ' ' + text.slice(0,200));
        return { status:res.statusCode, body:res.headers['content-type'].startsWith('application/json') ? JSON.parse(text) : text, issued, headers:res.headers };
      };
    };
  }
  return { start, close, root, env };
}
// Save a summary the way Operations --watch does, with or without its findings.
function saveReport(root, change = r => r) {
  const report = change({ ...JSON.parse(readFileSync(new URL('../lib/demo-report.json', import.meta.url))), demo:false });
  report.digest = digestOf(report.site.site, report.today, readSnapshot(root));
  mkdirSync(join(root, 'reconcile'), { recursive:true });
  writeFileSync(join(root, 'reconcile', `operations-${report.today}-${report.digest}.json`), JSON.stringify(report));
}

test('first account is created locally, then HTTPS sign-in protects every record', async t => {
  const { start, env } = workspace(t);
  const secure = { WORKFLOW_ORIGIN:'https://work.example.test' };
  assert.throws(() => buildServer(configuration({ ...env, ...secure })), /first manager/);
  const local = (await start())();
  assert.equal((await local('/api/session')).body.setup, true);
  for (const path of ['/api/state','/api/refresh','/api/history/1','/api/pulse','/api/executive','/api/execution','/api/forecasts','/api/history-ledger','/api/production-runs','/api/fabric']) await local(path, undefined, 401);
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
  await member('/api/pulse',undefined,403);
  await viewer('/api/pulse',undefined,403);
  await lead('/api/pulse',undefined,409);
  await member('/api/executive',undefined,403);
  await viewer('/api/executive',undefined,403);
  await member('/api/execution',undefined,403);
  await viewer('/api/execution',{action:'approve'},403);
  await member('/api/forecasts',undefined,403);
  await viewer('/api/forecasts',{action:'save'},403);
  assert.deepEqual((await lead('/api/forecasts')).body.history,[]);
  await member('/api/production-runs',undefined,403);
  await viewer('/api/production-runs',{action:'plan'},403);
  assert.deepEqual((await lead('/api/production-runs')).body.runs,[]);
  await lead('/api/production-runs',{login:'manager',site:'wrong'},409);
  await member('/api/fabric',undefined,403);
  await viewer('/api/fabric',{action:'stage'},403);
  const fabric=(await lead('/api/fabric')).body;
  assert.ok(fabric.pending>0);
  await lead('/api/fabric',{login:'manager',version:0,action:'stage',token:'wrong'},409);
  await member('/api/history-ledger',undefined,403);
  await viewer('/api/history-ledger',{action:'preview'},403);
  assert.deepEqual((await lead('/api/history-ledger')).body.events,[]);
  assert.equal((await lead('/api/history-ledger',{action:'preview',login:'manager'})).body.count,0);
  const desk=(await lead('/api/executive')).body;
  assert.equal(desk.demo,false);
  assert.equal(desk.records.length,62);
  assert.deepEqual(desk.tasks,[]);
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

test('a link from another website opens a page and nothing else', async t => {
  const page = (await workspace(t).start())();
  await page('/api/setup', manager);
  const from = (mode, dest) => ({ headers:{ 'sec-fetch-site':'cross-site', 'sec-fetch-mode':mode, 'sec-fetch-dest':dest } });
  const link = from('navigate', 'document');
  for (const path of ['/','/help']) assert.match((await page(path, undefined, 200, link)).body, /<title>/);
  for (const path of ['/api/session','/api/state','/api/refresh']) await page(path, undefined, 403, link);
  await page('/api/tasks', { action:'create' }, 403, link);
  await page('/', undefined, 403, from('navigate', 'iframe'));
  await page('/', undefined, 403, from('cors', 'empty'));
  await page('/app.js', undefined, 403, from('no-cors', 'script'));
  await page('/', undefined, 403, { headers:{ ...link.headers, host:'other.example.test' } });
});

test('the help page needs no sign-in and has all its files', async t => {
  const page = (await workspace(t).start())();
  const { body } = await page('/help');
  const parts = [...body.matchAll(/(?:src|href)="(?!https?:|#)([^"]+)"/g)].map(m => new URL(m[1], 'http://127.0.0.1/help').pathname);
  assert.ok(parts.length > 3);
  for (const path of new Set(parts)) assert.ok((await page(path)).body.length, path);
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
  const restored=(await again('/api/state')).body.tasks;
  assert.deepEqual(restored.map(t=>t.id).sort(), [...first.tasks.map(t=>t.id), ...damaged.tasks.filter(t=>t.kind==='R11').map(t=>t.id)].sort());
  assert.ok(restored.some(t=>t.kind==='R11' && t.state==='done'));
  assert.equal(restored.find(t=>t.id===finding.id).assignee,'manager');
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
  for (const path of ['/','/app.js','/style.css','/mark.svg','/help','/help.css']) assert.ok((await sample(path)).body.length);
  const task = (await sample('/api/state')).body.tasks[0];
  await sample('/api/tasks', { action:'take', id:task.id, version:task.version });
  await sample('/api/team', { login:'x' }, 404);
  const restarted = (await start({}, true))();
  assert.equal((await restarted('/api/state')).body.tasks[0].assignee, null);
});

test('starting Workflow twice opens the page that is already running', { skip:!['linux','freebsd'].includes(process.platform) }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-twice-')), opened = join(dir, 'opened');
  writeFileSync(join(dir, 'xdg-open'), `#!/bin/sh\necho "$1" >> '${opened}'\n`, { mode:0o700 });
  const env = { ...process.env, PATH:dir + ':' + process.env.PATH, WORKFLOW_HOME:join(dir, 'home'),
    WORKFLOW_PORT:'4379', CENTRAL_BACKUP_ON_START:'0' };
  for (const name of ['WORKFLOW_DATA_ROOT','WORKFLOW_ORIGIN','WORKFLOW_SALES_CSV']) delete env[name];
  const start = (...args) => {
    const child = spawn(process.execPath, [new URL('../server.mjs', import.meta.url).pathname, ...args], { env });
    child.text = '';
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', part => child.text += part);
    return child;
  };
  const first = start();
  t.after(async () => { first.kill(); await once(first, 'exit'); rmSync(dir, { recursive:true, force:true }); });
  await once(first.stdout, 'data');
  const second = start('--open');
  assert.equal((await once(second, 'close'))[0], 0, second.text);
  assert.match(second.text, /already running/);
  for (let i = 0; i < 50 && !existsSync(opened); i++) await setTimeout(50);
  assert.equal(readFileSync(opened, 'utf8'), 'http://127.0.0.1:4379\n');
  const third = start();
  assert.notEqual((await once(third, 'close'))[0], 0);
  assert.match(third.text, /database is locked/);
  // The same port with other data is somebody else's program.
  env.WORKFLOW_HOME = join(dir, 'other');
  const other = start('--open');
  assert.equal((await once(other, 'close'))[0], 1);
  assert.match(other.text, /^Error: Port 4379 is already in use\. .*WORKFLOW_PORT/);
  const sample = start('--demo');
  t.after(async () => { if (sample.exitCode === null) { sample.kill(); await once(sample, 'exit'); } });
  await Promise.race([once(sample.stdout, 'data'), once(sample, 'close')]);
  const again = start('--demo', '--open');
  assert.equal((await once(again, 'close'))[0], 0, again.text);
  assert.match(again.text, /already running/);
});

test('settings refuse unsafe addresses', () => {
  const home = { WORKFLOW_HOME:tmpdir() };
  assert.equal(configuration(home).port, 4370);
  for (const bad of [{ WORKFLOW_HOME:'data' }, { WORKFLOW_DATA_ROOT:' ' }, { WORKFLOW_PORT:'0' }, { WORKFLOW_BIND:'0.0.0.0' },
    { WORKFLOW_ORIGIN:'http://work.example.test' }, { WORKFLOW_ORIGIN:'https://work.example.test/' }, { WORKFLOW_SALES_URL:'javascript:alert(1)' }]) {
    assert.throws(() => configuration({ ...home, ...bad }), JSON.stringify(bad));
  }
});

test('all six connections work without a saved summary and a filtered Sales export cannot close a booking', async t => {
  const {start, root, env} = workspace(t);
  const csv = join(root,'..','orders.csv');
  const header = '"Order","Customer","Ledger ID","Customer PO","Due","Stage","USD before tax and freight","Desk reference","Demand signals","Dispatches","Material needs","Purchasing records","Review"\n';
  function publish(stage) {
    writeFileSync(csv, header + (stage ?
      '"SO-5001","Private CSV company","CUS-9001","Private CSV ref","2027-01-02","' + stage +
      '","97.62","SO-5001-abcd1234","","","","","No"\n' : ''));
  }
  assert.throws(()=>configuration({...env,WORKFLOW_SALES_CSV:'orders.csv'}), /absolute/);
  publish('confirmed');
  const page=(await start({WORKFLOW_SALES_CSV:csv}))();
  await page('/api/setup',manager);
  const initial=(await page('/api/state')).body;
  assert.equal(Object.keys(initial.feeds).length,6);
  assert.equal(initial.feeds.operations.computed,true);
  assert.equal(initial.feeds.sales.state,'exported');
  assert.ok(initial.tasks.some(t=>t.kind==='R07'));
  assert.doesNotMatch(JSON.stringify(initial), /Private CSV|97\.62|CUS-9001|abcd1234.*final/);
  const booking=initial.tasks.find(t=>t.kind==='booking');
  assert.equal(booking.duty,'requester');
  assert.deepEqual(booking.refs,['SO-5001-abcd1234']);
  assert.ok(initial.sales.some(s=>s.dispatch && Number.isSafeInteger(s.dispatch.packed)));
  publish(null);
  await page('/api/tasks',{action:'take',id:booking.id,version:booking.version},409);
  const current=async ()=>(await page('/api/refresh')).body;
  const task=async ()=>(await current()).tasks.find(x=>x.id===booking.id);
  assert.equal((await task()).listed,false);
  writeFileSync(csv,'incomplete');
  assert.equal((await current()).feeds.sales.state,'invalid');
  assert.equal((await task()).state,'open');
  publish('sent');
  assert.equal((await task()).state,'open','sent without a matching Desk reference');
  publish('cancelled');
  assert.equal((await task()).state,'done');
});

test('refuse an older database unchanged and keep Workspace storage out of site folders', t => {
  const {env,root}=workspace(t);
  const home=env.WORKFLOW_HOME;
  assert.throws(()=>buildServer(configuration({...env,WORKFLOW_HOME:join(root,'db')})),/WORKFLOW_HOME/);
  mkdirSync(home);
  const path=join(home,'workflow.sqlite');
  const db=new DatabaseSync(path);
  db.exec('CREATE TABLE workflow_site (singleton INTEGER PRIMARY KEY,site TEXT NOT NULL)');
  db.close();
  const before=readFileSync(path);
  assert.throws(()=>buildServer(configuration(env)),/Incompatible database/);
  assert.deepEqual(readFileSync(path),before);
});

for (const mode of ['matching','changed','expired','older than the books']) {
  test('Drive Operations summary with ' + mode + ' evidence', async t => {
    const {root,start}=workspace(t);
    saveReport(root);
    const dir=join(root,'reconcile'), source=join(dir,readdirSync(dir)[0]);
    const saved=JSON.parse(readFileSync(source));
    rmSync(source);
    saved.sourceDigest=mode==='changed' ? '0'.repeat(64) : saved.digest;
    saved.digest='2'.repeat(64);
    saved.controlsAsOf=mode==='expired' ? '2001-01-01' : null;
    writeFileSync(join(dir,'operations-'+saved.today+'-'+saved.digest+'.json'),JSON.stringify(saved));
    if (mode==='older than the books') writeFileSync(join(root,'outbox/ledger/books.json'),JSON.stringify({spec:'0.2.3',
      site:saved.site.site,module:'ledger',currency:'USD',payables:{difference:0,as_of:saved.today}}));
    const api=(await start())();
    await api('/api/setup',manager);
    const {body}=await api('/api/state');
    assert.equal(body.feeds.operations.stale,mode!=='matching');
  });
}

test('an Operations summary from older inputs cannot erase a current exception', async t => {
  const {root,start}=workspace(t);
  saveReport(root);
  const dir=join(root,'reconcile'), source=join(dir,readdirSync(dir)[0]);
  const saved=JSON.parse(readFileSync(source));
  rmSync(source);
  saved.digest='1'.repeat(64);
  saved.findings=[];
  writeFileSync(join(dir,'operations-'+saved.today+'-'+saved.digest+'.json'),JSON.stringify(saved));
  const api=(await start())();
  await api('/api/setup',manager);
  const {body}=await api('/api/state');
  assert.equal(body.feeds.operations.stale,true);
  assert.equal(body.feeds.operations.computed,true);
  assert.ok(body.tasks.some(row=>row.kind==='R07'));
});

test('Training checks use session-only boards and never change real tasks', async t => {
  const client = await workspace(t).start();
  const a = client(), b = client(), viewer = client();
  const path = '/api/training-test/';
  const site = 'smoky-hill-demo';
  await a(path+'open',{site},401);
  await a('/api/setup',manager);
  await b('/api/login',manager);
  const readOnly = {login:'reader',role:'viewer',password:'synthetic viewer pass'};
  await a('/api/team',readOnly);
  await viewer('/api/login',readOnly);
  await viewer(path+'open',{site},403);
  await a(path+'open',{site:'other'},409);
  const task = {action:'create',title:'Same label',duty:'site_admin',request:'training-test-111'};
  const before = (await a('/api/tasks',task)).body;
  await a(path+'open',{site});
  await a(path+'open',{site},409);
  assert.equal((await a(path+'tasks',task)).body.state,'open');
  await b(path+'state',undefined,410);
  await b(path+'close',{});
  assert.equal((await a(path+'state')).body.tasks.length,1);
  await a(path+'close',{});
  await a(path+'tasks',task,410);
  await a(path+'state',undefined,410);
  await a(path+'open',{site});
  assert.deepEqual((await a(path+'state')).body.tasks,[]);
  await a('/api/logout',{});
  assert.deepEqual((await b('/api/tasks',task)).body,before);
});

test('abandoned Training boards expire without a server restart', async () => {
  const {trainingTests} = await import('../lib/training-checks.mjs');
  const tests = trainingTests(10);
  tests.open('temporary');
  const board = tests.get('temporary');
  assert.equal(tests.busy(),true);
  await setTimeout(40);
  assert.equal(board.db.isOpen,false);
  assert.equal(tests.busy(),false);
  assert.throws(()=>tests.get('temporary'),/expired/);
  tests.dispose();
});

test('paperwork follows a suite task, keeps snapshots and restricts decisions', async t => {
  const { start } = workspace(t);
  const session = await start(), lead = session(), worker = session(), viewer = session();
  await lead('/api/setup', manager);
  for (const [client,role] of [[worker,'member'],[viewer,'viewer']]) {
    const account = { login:'test'+role, role, password:'synthetic password for '+role, duties:['buyer'] };
    await lead('/api/team', account);
    await client('/api/login', account);
  }
  const snapshot = async () => (await lead('/api/state')).body;
  const task = (await snapshot()).tasks.find(t => t.listed && t.refs.length && t.app);
  assert.ok(task);
  const id = task.id, path = '/api/tasks';
  const submit = { id, version:task.version, action:'submitPaper', evidence:'Checked delivery', outcome:'Call supplier' };
  await viewer(path, submit, 403);
  await worker(path, submit, 403);
  submit.version = (await worker(path, { id, version:task.version, action:'take' })).body.version;
  await worker(path, { ...submit, evidence:' ' }, 400);
  const sent = (await worker(path, { ...submit, title:'Ignore me' })).body;
  await worker(path, submit, 409);
  const paper = (await snapshot()).papers[0].id;
  const decision = { id, version:sent.version, paper, action:'signPaper', feedback:'Reviewed', signature:'Test Manager', consent:true };
  await worker(path, decision, 403);
  await lead(path, { ...decision, paper:999999 }, 409);
  submit.version = (await lead(path, { ...decision, action:'returnPaper' })).body.version;
  decision.version = (await worker(path, submit)).body.version;
  decision.paper = (await snapshot()).papers[0].id;
  await lead(path, decision);
  await lead(path, decision, 409);
  const restarted = (await start())();
  await restarted('/api/login', manager);
  const state = (await restarted('/api/state')).body;
  assert.deepEqual(state.papers.map(p => p.status), ['Signed off','Returned for changes']);
  assert.equal(state.tasks.find(t => t.id === id).state, 'open');
  const saved = (await restarted('/api/papers/'+decision.paper)).body;
  assert.deepEqual(saved.form.refs, task.refs);
  assert.equal(saved.form.title, task.title);
  assert.equal(saved.reviewer, manager.login);
  submit.version = state.tasks.find(t => t.id === id).version;
  decision.version = (await restarted(path, submit)).body.version;
  decision.paper = (await restarted('/api/state')).body.papers[0].id;
  await restarted(path, { id, version:decision.version, action:'release' });
  await restarted(path, decision, 409);
  assert.equal((await restarted('/api/papers/'+decision.paper)).body.status, 'Superseded');
});

test('a board from before paperwork keeps its history and gains review sheets', t => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-upgrade-'));
  t.after(() => rmSync(dir, { recursive:true, force:true, maxRetries:4 }));
  const user = { login:'lead', role:'manager' };
  let db = openBoard(dir);
  new Accounts(db);
  let board = new Board(db);
  const { id } = board.create({ request:'older-task', title:'Older task', duty:'buyer' }, user);
  db.exec('DROP INDEX paper_decision; DROP INDEX submissions;');
  for (const name of ['decision_for','paper','signature']) db.exec('ALTER TABLE events DROP COLUMN ' + name);
  const history = board.history(id);
  db.close();
  db = openBoard(dir);
  board = new Board(db);
  try {
    assert.deepEqual(board.history(id), history);
    assert.deepEqual(board.papers(), []);
    board.change({ id, version:1, action:'submitPaper', evidence:'Checked', outcome:'Go on' }, user);
    assert.equal(board.papers()[0].status, 'Awaiting review');
  } finally { db.close(); }
});

test('mail settings are refused with a reason', () => {
  const mail = { WORKFLOW_MAIL_HOST:'smtp.example.test', WORKFLOW_MAIL_FROM:'work@example.test',
    WORKFLOW_MAIL_USER:'work', WORKFLOW_MAIL_PASSWORD:'fictional' };
  assert.equal(configuration({}).mail, null);
  assert.equal(configuration(mail).mail.external, false);
  assert.throws(() => configuration({ ...mail, WORKFLOW_MAIL_RECIPIENTS:'alex' }), /WORKFLOW_MAIL_RECIPIENTS as JSON/);
  assert.throws(() => configuration({ ...mail, WORKFLOW_MAIL_PORT:'25' }), /SMTP settings/);
});

test('custom suite document, signed review, notification retry and private invitation', async t => {
  const { start } = workspace(t);
  const setup = (await start())();
  await setup('/api/setup',manager);
  const member = { login:'buyer',role:'member',password:'synthetic worker password',duties:['buyer'] };
  await setup('/api/team',member);
  const messages = [];
  let offline = true;
  const mail = { recipients:{manager:'lead@example.test',buyer:'buyer@example.test'},external:true,
    async send(msg) { if (offline) throw Error('Offline'); messages.push(msg); } };
  const session = await start({WORKFLOW_ORIGIN:'https://work.example.test'},false,mail);
  const lead = session(), buyer = session(), outside = session();
  await lead('/api/login',manager);
  await buyer('/api/login',member);
  const state = async () => (await lead('/api/state')).body;
  const template = { name:'Supplier follow-up', body:'{{title}} / {{refs}} / {{author}} / {{outcome}}' };
  await buyer('/api/templates',template,403);
  await lead('/api/templates',{...template,body:'{{missing}}'},400);
  await lead('/api/templates',template);
  const first = await state(), t1 = first.templates[0];
  const {id,version,title,refs} = first.tasks.find(t => t.app && t.refs.length && t.listed);
  const tasks = '/api/tasks';
  const taken = (await buyer(tasks,{id,version,action:'take'})).body;
  const submit = {id,version:taken.version,action:'submitPaper',template:t1.id,revision:t1.revision,evidence:'Private check',outcome:'Please confirm'};
  await buyer(tasks,{...submit,revision:'old'},409);
  const sent = (await buyer(tasks,submit)).body;
  const paper = (await state()).papers[0].id;
  assert.equal((await state()).notifications.failed,1);
  offline = false;
  await lead('/api/retry-mail',{});
  assert.equal(messages[0].to,mail.recipients.manager);
  assert.ok(!messages[0].text.includes('Private check'));
  await lead('/api/templates',{...t1,body:'Updated'});
  await lead('/api/templates',{...t1,remove:true},409);
  await lead('/api/templates',{...(await state()).templates[0],remove:true});
  const decision = {id,version:sent.version,paper,action:'signPaper',feedback:'Approved',signature:'Sam Lead',consent:true};
  await lead(tasks,{...decision,consent:false},400);
  await lead(tasks,decision);
  assert.equal(messages[1].to,mail.recipients.buyer);
  const detail = async () => (await lead('/api/papers/'+paper)).body;
  const saved = await detail();
  assert.equal(saved.signature.name,'Sam Lead');
  assert.equal(saved.form.document.text,[title,refs.join(', '),'buyer','Please confirm'].join(' / '));
  const invitation = {paper,to:'vendor@example.test',share:true};
  await buyer('/api/invite',invitation,403);
  await lead('/api/invite',{...invitation,share:false},400);
  await lead('/api/invite',invitation);
  const revoked = messages.at(-1).text.split('#')[1];
  await lead('/api/revoke',{paper});
  await outside('/api/sign',{link:revoked,action:'view'},403);
  await lead('/api/invite',invitation);
  const old = messages.at(-1).text.split('#')[1];
  await lead('/api/invite',invitation);
  const link = messages.at(-1).text.split('#')[1];
  const sign = '/api/sign';
  await outside(sign,{link:old,action:'view'},403);
  const preview = (await outside(sign,{link,action:'view'})).body;
  assert.deepEqual(preview,{paper,name:template.name,text:saved.form.document.text});
  const consent = {action:'sign',link,signature:'Pat Signer',consent:true};
  await outside(sign,{...consent,consent:false},400);
  await outside(sign,consent);
  await outside(sign,consent,403);
  await lead('/api/invite',invitation,409);
  assert.equal((await detail()).external.signed.name,'Pat Signer');
  assert.equal(messages.at(-1).to,mail.recipients.buyer);
});

const maintenance=new URL('../../Maintenance/server.mjs',import.meta.url);
test('authenticated Maintenance outage and return reach Workflow without task creation',
  {skip:!existsSync(maintenance)},async t=>{
    const {build}=await import(maintenance);
    const {start,root}=workspace(t);
    const home=mkdtempSync(join(tmpdir(),'pulse-owner-'));
    const password='synthetic operator password';
    const desk=build({CMMS_HOME:home,CMMS_USERS:JSON.stringify({pat:password}),CMMS_PULSE_USERS:'pat'});
    await once(desk.listen(0,'127.0.0.1'),'listening');
    t.after(async()=>{
      await new Promise(resolve=>desk.close(resolve));
      rmSync(home,{recursive:true,force:true,maxRetries:3});
    });
    const origin='http://127.0.0.1:'+desk.address().port;
    let cookie='';
    async function requestDesk(route,p) {
      const res=await fetch(origin+'/'+route,{method:p?'POST':'GET',
        headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(p)});
      if(route==='login') cookie=res.headers.get('set-cookie').split(';')[0];
      const body=await res.json();
      assert.equal(res.status,200,body.error);
      return body;
    }
    await requestDesk('login',{user:'pat',password});
    const owner=await requestDesk('state');
    await requestDesk('change',{rev:owner.rev,action:'asset',id:'AX1',name:'Pump',zone:'West',
      x:10,y:15,limit:5,interval:20,next:owner.today,plan:'Inspect'});
    const site=readSnapshot(root).site.site;
    const client=(await start({WORKFLOW_PULSE:JSON.stringify({source:owner.site,site,
      path:join(home,'desk.sqlite'),assets:{AX1:'SLN-A'}})}))();
    await client('/api/setup',manager);
    const tasks=(await client('/api/state')).body.tasks;
    assert.equal((await client('/api/pulse')).body.feed.through,0);
    for(const down of [true,false]) {
      const {rev}=await requestDesk('state');
      await requestDesk('change',{rev,action:'availability',asset:'AX1',down});
      const {body}=await client('/api/pulse');
      assert.equal(body.feed.events.at(-1).down,down);
      assert.equal(body.workflow.site.site,site);
    }
    assert.deepEqual((await client('/api/state')).body.tasks.map(x=>x.id),tasks.map(x=>x.id));
  });

test('manager supplier notice survives restart and leaves Purchasing records unchanged',async t=>{
  const {start,root}=workspace(t);
  const options={WORKFLOW_SUPPLY:'1'};
  const client=await start(options),lead=client(),member=client();
  await lead('/api/setup',manager);
  const user={login:'casey',role:'member',password:'synthetic password casey',duties:['buyer']};
  await lead('/api/team',user);
  await member('/api/login',user);
  const before=readSnapshot(root);
  const {workflow}= (await lead('/api/pulse')).body;
  const line=workflow.inbound.lines.find(l=>l.po==='PO-4002');
  assert.equal(line.remaining,12);
  const notice={site:workflow.site.site,po:line.po,line:line.line,rev:line.rev,through:0,eta:Date.now()+259200000};
  await member('/api/pulse-supply',notice,403);
  await lead('/api/pulse-supply',notice);
  await lead('/api/pulse-supply',notice,409);
  const reopened=(await start(options))();
  await reopened('/api/login',manager);
  assert.equal((await reopened('/api/pulse')).body.workflow.inbound.history[0].eta,notice.eta);
  await reopened('/api/pulse-supply',{...notice,eta:null,through:1});
  assert.equal((await reopened('/api/pulse')).body.workflow.inbound.history.at(-1).eta,null);
  assert.deepEqual(readSnapshot(root).events,before.events);
});

test('only a separate authenticated manager can approve and history survives restart',async t=>{
  const {start}=workspace(t),client=await start(),lead=client(),second=client();
  await lead('/api/setup',manager);
  const robin={role:'manager',login:'robin',password:'separate synthetic reviewer',duties:[]};
  await lead('/api/team',robin);
  await second('/api/login',robin);
  const api='/api/execution', {basis}= (await lead(api)).body;
  const expires=new Date(Date.now()+86400000).toISOString();
  const plan={action:'propose',id:'A',version:0,basis,expires,goal:11,title:'Review',source:'TEST',
    projectedCents:200,limitCents:300,tasks:[{id:'A1',title:'Review',team:'Operations',depends:[],owner:'manager',minutes:1,due:expires}]};
  await lead(api,{...plan,simulate:'robin'},403);
  await lead(api,plan);
  const approval={action:'approve',id:'A',version:1,basis};
  await lead(api,approval,409);
  const [a,b]=await Promise.all([second(api,approval),second(api,approval)]);
  assert.deepEqual(a.body,b.body);
  assert.equal(a.body.decisions[0].approver,'robin');
  const next=(await start())();
  await next('/api/login',manager);
  assert.deepEqual((await next(api)).body.decisions,a.body.decisions);
});

test('reviewed batches survive a session restart and stale retries cannot deliver twice',async t=>{
  const {start}=workspace(t),client=(await start())(),api='/api/fabric';
  await client('/api/setup',manager);
  const post=(action,version)=>({action,version,login:'manager'});
  const {body:p}=await client(api,post('preview',0));
  assert.ok(p.pending>0);
  await client(api,{...post('stage',0),token:p.token});
  await client(api,post('pause',1));
  const restored=(await start())();await restored('/api/login',manager);
  assert.ok((await restored(api)).body.paused);
  await restored(api,post('resume',2));
  const {body:sent}=await restored(api,post('advance',3));
  assert.ok(sent.current);
  await restored(api,post('advance',3),409);
  assert.equal((await restored(api)).body.pending,0);
});

test('manager register binds a published Sales reference and survives a retried plan after restart',async t=>{
  const {root,start}=workspace(t),api='/api/production-runs';
  const dir=join(root,'outbox','desk'),path=join(dir,'manifest.json');
  const manifest=JSON.parse(readFileSync(path));
  for(const item of manifest.files) {
    const file=join(dir,item.name);
    const lines=readFileSync(file,'utf8').trim().split('\n').map(line=>{
      const event=JSON.parse(line);
      if(event.id==='DS-2002') event.record.order_reference='SO-1234-abc01234';
      return JSON.stringify(event);
    });
    const content=lines.join('\n')+'\n';
    writeFileSync(file,content);item.bytes=Buffer.byteLength(content);item.sha256=hash('sha256',content);
  }
  writeFileSync(path,JSON.stringify(manifest));
  const client=(await start())();
  await client('/api/setup',manager);
  const {site,orders}= (await client(api)).body;
  const order=orders.find(o=>o.demand==='DS-2002');
  assert.equal(order?.sale,'SO-1234-abc01234');
  const cmd={site,login:'manager',version:0,id:'RUN-1',key:'initial',reason:'Confirmed',action:'plan',
    fields:{facility:'F1',job:1,units:order.units,sale:order.sale,demand:order.demand,operator:'OP-5',skill:'LATHE',asset:'LATHE-3'}};
  assert.equal((await client(api,cmd)).body.version,1);
  const again=(await start())();
  await again('/api/login',manager);
  assert.equal((await again(api,cmd)).body.runs[0].logs.length,1);
  await again(api,{...cmd,reason:'Changed'},409);
});

test('two managers compete for the same checkpoint and read one consistent result',async t=>{
  const open=await workspace(t).start(),a=open(),b=open(),api='/api/fabric';
  const other={login:'second',password:'another synthetic password'};
  await a('/api/setup',manager);
  await a('/api/team',{...other,role:'manager',duties:[]});
  await b('/api/login',other);
  const entries=[[a,manager.login],[b,other.login]];
  const requests=await Promise.all(entries.map(async ([client,login])=>{
    const {body:v}=await client(api,{action:'preview',login,version:0});
    return {action:'stage',token:v.token,login,version:0};
  }));
  const responses=await Promise.all(entries.map(([client],i)=>client(api,requests[i],[200,409])));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const winner=requests[responses.findIndex(r=>r.status===200)].login;
  const samples=[];
  for(let i=0;i<25;i++) await Promise.all([a,b,a,b].map(async client=>{
    const start=performance.now(),{body:v}=await client(api);
    samples.push(performance.now()-start);
    assert.equal(v.queue.reviewer,winner);
    assert.equal(v.version,1);
  }));
  samples.sort((a,b)=>a-b);
  console.log('SYNC HTTP 100 demo reads, concurrency 4, p50/p95 ms',samples[49],samples[94]);
});

test('publisher observation is manager only, opt-in, conflict checked and stopped on restart',async t=>{
  const {start}=workspace(t),open=await start(),lead=open(),viewer=open(),api='/api/observer';
  await viewer(api,undefined,401);
  await lead('/api/setup',manager);
  const account={login:'auditor',role:'viewer',password:'synthetic viewer password',duties:[]};
  await lead('/api/team',account);await viewer('/api/login',account);
  await viewer(api,undefined,403);
  const startWatch={action:'start',version:0,login:'manager',interval:60000};
  await viewer(api,startWatch,403);
  assert.equal((await lead(api)).body.running,false);
  assert.equal((await lead(api,startWatch)).body.running,true);
  await lead(api,startWatch,409);
  assert.equal((await lead(api,{...startWatch,action:'stop',version:1})).body.running,false);
  await lead(api,{...startWatch,version:2});
  const next=(await start())();await next('/api/login',manager);
  const {body:v}=await next(api);
  assert.equal(v.running,false);assert.ok(v.feeds[0].count>0);
});

test('manager-only staged delivery uses the same approval and current checkpoint gates',async t=>{
  const {transfer}=await import('../public/order-review.js');
  const {start}=workspace(t),open=await start({WORKFLOW_ORDER_RECOVERY:'1'}),lead=open(),viewer=open(),api='/api/ledger-upload',journal='/api/order-journal';
  await lead('/api/setup',manager);
  const person={login:'audit',role:'viewer',duties:[],password:'fictional audit password'};
  await lead('/api/team',person);await viewer('/api/login',person);
  await viewer(api,undefined,403);await viewer(journal,{action:'history'},403);
  const login='manager',demand='DS-2002';
  const ar={version:2,site:'smoky-hill-demo',currency:'USD',rows:[{invoice:'INV-1',issued:'2026-01-01',
    due:'2026-02-01',totalCents:10000,void:null,payments:[],credits:[],links:[{shipment:'SH-8001',line:1,units:6}]}]};
  const s=await transfer(new Blob([' '.repeat(75000),JSON.stringify(ar)]),0,
    async cmd=>(await lead(api,{login,...cmd})).body,()=>{});
  const base={login,version:0,upload:s.id},url='/api/fabric';
  await lead(journal,{login,demand,action:'inspect'},409);
  const {body:p}=await lead(url,{...base,action:'preview'});
  await lead(url,{...base,action:'stage',token:p.token});
  assert.equal((await lead(api)).body,null);
  await lead(url,{login,version:1,action:'advance'});
  const {body:v}=await lead(journal,{login,demand,action:'inspect'});
  assert.equal(v.evidence.balance,10000);
  const {body:r}=await lead(journal,{login,demand,action:'record',token:v.token});
  const channel='/api/order-delivery',payload={login,demand,action:'status'};
  await viewer(channel,payload,403);
  if(existsSync(new URL('../../Operations/order-inbox.mjs',import.meta.url))) {
    const {body:before}=await lead(channel,payload);
    assert.equal(before.mode,'Awaiting approval');
    const queue={...payload,action:'queue',token:before.token};
    const competing=await Promise.all([lead(channel,queue,[200,409]),lead(channel,queue,[200,409])]);
    assert.deepEqual(competing.map(x=>x.status).sort(),[200,409]);
    const {body:queued}=await lead(channel,payload);
    const {body:sent}=await lead(channel,{...payload,action:'deliver',token:queued.token});
    assert.equal(sent.mode,'Acknowledged');
    const fresh=(await start({WORKFLOW_ORDER_RECOVERY:'1'}))();
    await fresh('/api/login',manager);
    assert.deepEqual((await fresh(channel,payload)).body,sent);
    for(const concurrent of [1,5,10,25,50,100]) {
      const samples=await Promise.all(Array.from({length:concurrent},async()=>{
        const start=performance.now();
        assert.equal((await fresh(channel,payload)).body.ack,sent.ack);
        return performance.now()-start;
      }));
      samples.sort((a,b)=>a-b);
      console.log('Recovery status requests',concurrent,'p50 p95 p99 ms',...[.5,.95,.99].map(p=>samples[Math.ceil(concurrent*p)-1]));
    }
  }
  assert.equal(r.history.length,1);
});

test('adaptive observation requires a manager start and respects fixed choices',async t=>{
  const {start}=workspace(t);
  const lead=(await start({WORKFLOW_ADAPTIVE_OBSERVER:'1',WORKFLOW_REPORT_AHEAD:'1'}))();
  await lead('/api/setup',manager);
  const api='/api/observer';
  const request={action:'start',login:'manager',version:0,interval:5000};
  assert.equal((await lead(api)).body.running,false);
  assert.ok((await lead(api,request)).body.policy);
  await lead(api,{...request,action:'stop',version:1});
  const fixed=await lead(api,{...request,interval:15000,version:2});
  assert.equal(fixed.body.policy,undefined);
});

test('the publisher monitor keeps a database that earlier versions can open',async t=>{
  const {start,close,env}=workspace(t);
  const inspect=async (entry,more)=>{
    const lead=(await start(more))();
    await lead(entry,manager);
    const {version}=(await lead('/api/observer')).body;
    const {feeds}=(await lead('/api/observer',{action:'inspect',id:'desk',login:'manager',version})).body;
    await close();
    const db=new DatabaseSync(join(env.WORKFLOW_HOME,'workflow.sqlite'),{readOnly:true});
    try { return {desk:feeds.find(f=>f.id==='desk'),table:!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='observer_heads'").get()}; }
    finally { db.close(); }
  };
  const first=await inspect('/api/setup');
  assert.ok(first.desk.count>0);
  assert.equal(first.table,false);
  // An existing history stays as it is, even when the new layout is turned on.
  const next=await inspect('/api/login',{WORKFLOW_COMPACT_OBSERVER:'1'});
  assert.ok(next.desk.count>first.desk.count);
  assert.equal(next.table,false);
});
