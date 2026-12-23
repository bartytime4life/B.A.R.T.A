import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuration } from '../lib/config.mjs';
import { buildServer } from '../server.mjs';

// Simulate just the reader and report interfaces. No sister checkouts or real site needed.
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-http-'));
  t.after(() => rmSync(dir, {recursive:true, force:true, maxRetries:4}));
  const root = join(dir, 'data'), operations = join(dir, 'Operations');
  const src = join(operations, 'src');
  mkdirSync(root);
  mkdirSync(src, {recursive:true});
  writeFileSync(join(src, 'reader.mjs'), `
    import { readFileSync } from 'node:fs';
    import { join } from 'node:path';
    export function readSnapshot(root) {
      return JSON.parse(readFileSync(join(root,'fixture.json'),'utf8'));
    }`);
  writeFileSync(join(src, 'report.mjs'), `
    export function buildReport({site,feeds}) {
      return {schema:'operations.report/1',site,feeds,today:'2026-12-22',checks:[],findings:[],dispatch:[],orders:[],returns:[]};
    }`);
  function publish(site = 'plant-a', state = 'missing') {
    writeFileSync(join(root,'fixture.json'), JSON.stringify({
      site:{site,name:'Confidential plant'}, feeds:{shipping:{state,types:[]}}, events:[]
    }));
  }
  publish();
  return {publish, config:configuration([], {
    WORKFLOW_DATA_ROOT:root, WORKFLOW_OPERATIONS:operations, WORKFLOW_HOME:join(dir, 'home')
  })};
}

// Each client tracks its own session. All network traffic goes to the temporary loopback listener.
async function serve(config, run) {
  const server = await buildServer(config);
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const port = server.address().port;
  const origin = config.origin || 'http://127.0.0.1:' + port;
  function client() {
    let cookie = '';
    return async (route, body, expected = 200, extra = {}) => {
      const method = body === undefined ? 'GET' : 'POST';
      const headers = {host:new URL(origin).host, cookie, origin, 'content-type':'application/json', ...extra};
      const req = request({host:'127.0.0.1',port,method,headers,path:'/api/'+route,agent:false});
      const response = once(req, 'response');
      req.end(JSON.stringify(body));
      const [res] = await response;
      let raw = '';
      res.setEncoding('utf8');
      for await (const chunk of res) raw += chunk;
      assert.equal(res.statusCode, expected, method+' '+route);
      assert.equal(res.headers['cache-control'], 'no-store');
      const issued = res.headers['set-cookie']?.[0];
      if (issued) {
        assert.match(issued, /HttpOnly; SameSite=Strict/);
        if (config.origin) {
          assert.match(issued, /^__Host-workflow=/);
          assert.match(issued, /; Secure/);
        } else assert.match(issued, /^workflow_local_/);
        cookie = issued.split(';')[0];
      }
      return JSON.parse(raw);
    };
  }
  try { await run(client); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const manual = {title:'Check the parts list',app:'purchasing',owner:'staff',refs:['MR-9001']};
const credentials = login => ({login,password:randomUUID()});

test('configuration keeps sample, local and proxy settings separate', () => {
  const env = {WORKFLOW_DATA_ROOT:tmpdir(), WORKFLOW_ORIGIN:'https://workflow.example.test',
    WORKFLOW_SALES_URL:'https://sales.example.test'};
  const shared = configuration([], env);
  assert.deepEqual(shared.links, {sales:env.WORKFLOW_SALES_URL});
  assert.equal(shared.port, 4370);
  assert.equal(configuration(['--root',tmpdir()],{}).links.ledger, 'http://127.0.0.1:8766');
  const demo = configuration(['--demo'], env);
  assert.deepEqual(demo.links, {});
  assert.equal(demo.port, 4371);
  assert.equal(demo.root, undefined);
  assert.throws(() => configuration([], {}), /DATA_ROOT/);
  assert.throws(() => configuration(['--demo','--root',tmpdir()], {}), /Demo/);
  assert.throws(() => configuration(['--port','65536'], env), /port/);
  for (const url of ['http://workflow.example.test','https://workflow.example.test/site']) {
    assert.throws(() => configuration([], {...env, WORKFLOW_ORIGIN:url}), /HTTPS/);
  }
});

test('demo rejects wrong host, origin and invalid input, tracks decisions and resets on restart', async () => {
  const config = configuration(['--demo'], {});
  await serve(config, async client => {
    const api = client();
    assert.equal((await api('session')).demo, true);
    await api('board', undefined, 403, {host:'wrong.example.test'});
    await api('tasks', manual, 403, {origin:'https://other.example.test'});
    await api('tasks', manual, 403, {origin:''});
    await api('tasks', manual, 415, {'content-type':'text/plain'});
    await api('tasks', [], 400);
    await api('tasks', {detail:'x'.repeat(33000)}, 413);
    const board = await api('board');
    assert.ok(board.tasks.length && board.orders.length);
    const task = await api('tasks', manual);
    const edit = {...task,status:'done',note:'Compared both lists.'};
    await api('tasks', edit);
    await api('tasks', edit, 409);
    const log = await api('history', {id:task.id});
    assert.deepEqual(log.map(row=>[row.version,row.status,row.actor]), [[2,'done','alex'],[1,'todo','alex']]);
  });
  await serve(config, async client => {
    assert.ok(!(await client()('board')).tasks.some(t=>t.title === manual.title));
  });
});

test('live workspace protects business data, enforces permissions and revokes sessions', async t => {
  const {config} = workspace(t);
  await serve(config, async client => {
    const lead = client(), staff = client(), viewer = client();
    const admin = credentials('lead');
    assert.deepEqual(await lead('session'), {setup:true,demo:false,user:null});
    assert.deepEqual(Object.keys(await viewer('board',undefined,401)), ['error']);
    await viewer('history',{id:'feed:shipping'},401);
    await viewer('tasks',manual,401);
    assert.equal((await lead('setup', admin)).user.role, 'admin');
    await staff('setup', credentials('another'), 403);
    for (const [login,role,api] of [['staff','operator',staff],['reader','viewer',viewer]]) {
      const user = credentials(login);
      await lead('team', {...user,action:'add',role});
      assert.equal((await api('login', user)).user.role, role);
      await api('team', {action:'add'}, 403);
    }
    const task = await staff('tasks', manual);
    assert.equal((await viewer('history', {id:task.id}))[0].actor, 'staff');
    await viewer('tasks', manual, 403);
    await viewer('tasks', {...task,status:'doing'}, 403);
    const board = await viewer('board');
    assert.equal(board.site.name,'Confidential plant');
    assert.ok(board.team.every(row => !('verifier' in row || 'salt' in row)));
    await lead('team',{action:'toggle',login:'reader',active:false});
    await viewer('board',undefined,401);
    await staff('logout',{});
    await staff('board',undefined,401);
    await lead('password',{current:admin.password,password:randomUUID()});
    assert.equal((await lead('session')).user,null);
  });
});

test('live saves recheck source evidence and stop when a different site appears', async t => {
  const {config,publish} = workspace(t);
  await serve(config, async client => {
    const api = client();
    await api('setup',credentials('lead'));
    const task = (await api('board')).tasks.find(t=>t.id==='feed:shipping');
    assert.ok(task);
    publish('plant-a','invalid');
    await api('tasks',{...task,status:'doing'},409);
    const diagnostics = t.mock.method(console,'error',() => {});
    publish('plant-b');
    const failure = await api('board',undefined,503);
    assert.deepEqual(Object.keys(failure),['error']);
    assert.ok(!failure.error.includes(config.root));
    await api('tasks',manual,503);
    assert.ok(diagnostics.mock.calls.every(c => !c.arguments.join(' ').includes(config.root)));
    diagnostics.mock.restore();
    publish();
    assert.ok(!(await api('board')).tasks.some(t=>t.manual));
    publish('plant-b');
  });
  await assert.rejects(buildServer(config), /different site/);
});

test('private origin requires local bootstrap and preserves work across a server restart', async t => {
  const {config} = workspace(t);
  const privateConfig = {...config,origin:'https://workflow.example.test',links:{}};
  const admin = credentials('lead');
  await assert.rejects(buildServer({...config,home:join(config.root,'home')}), /WORKFLOW_HOME/);
  assert.equal(existsSync(join(config.root,'home')),false);
  await assert.rejects(buildServer(privateConfig), /first admin locally/);
  await serve(config, async client => {
    const api = client();
    await api('setup',admin);
    await api('tasks',manual);
  });
  await serve(privateConfig, async client => {
    const api = client();
    assert.deepEqual(await api('session'), {setup:false,demo:false,user:null});
    await api('board',undefined,401);
    await api('login',admin);
    assert.ok((await api('board')).tasks.some(t=>t.manual && t.title === manual.title));
    await api('logout',{});
    await api('board',undefined,401);
  });
});
