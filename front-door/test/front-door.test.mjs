import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { catalog, groups, repository } from '../lib/catalog.mjs';
import { connection } from '../lib/connection.mjs';
import { find, places } from '../lib/find.mjs';
import { probe } from '../lib/probe.mjs';
import { Refused, Supervisor } from '../lib/supervisor.mjs';
import { buildServer } from '../server.mjs';

const work = mkdtempSync(join(tmpdir(), 'barta-test-'));
after(() => rmSync(work, { recursive: true, force: true, maxRetries: 4 }));

const listen = server => new Promise(done => server.listen(0, '127.0.0.1', () => done(server.address().port)));
async function freePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise(done => server.close(done));
  return port;
}
async function until(check, limit = 10_000) {
  const end = Date.now() + limit;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) assert.fail('Timed out waiting.');
    await new Promise(done => setTimeout(done, 50));
  }
}

let number = 0;
async function pretend(source, extra = {}) {
  const id = 'app' + String.fromCharCode(97 + number++), port = await freePort();
  mkdirSync(join(work, id));
  writeFileSync(join(work, id, 'server.mjs'), source);
  const mode = { args: ['server.mjs'], port };
  return { id, group: 'order', name: 'Test ' + id, about: '', folders: [id], entry: 'server.mjs', title: /^Pretend$/, live: mode, sample: mode, portSetting: 'PORT', ...extra };
}
const good = `import { createServer } from 'node:http';
  console.log(JSON.stringify(process.env));
  createServer((q, s) => { s.setHeader('Content-Type', 'text/html'); s.end('<title>Pretend</title>'); }).listen(process.env.PORT, '127.0.0.1');`;
const state = async (supervisor, id) => (await supervisor.status()).find(app => app.id === id);

test('the catalog has no clashes', () => {
  assert.equal(new Set(catalog.map(app => app.id)).size, catalog.length);
  const modes = catalog.flatMap(app => [app.sample, ...(typeof app.live === 'function'
    ? [app.live({}), app.live({ LEDGER_DATA_ROOT: '/x' })] : [app.live])]);
  assert.equal(new Set(modes.map(mode => mode.port)).size, modes.length);
  for (const app of catalog) assert.ok(groups.some(group => group.id === app.group), app.id);
});

test('an app starts, is recognised and stops', async () => {
  const app = await pretend(good);
  const supervisor = new Supervisor({ apps: [app], parents: [work] });
  assert.equal((await state(supervisor, app.id)).state, 'stopped');
  await Promise.all([supervisor.start(app.id), supervisor.start(app.id)]);
  const row = await until(async () => { const row = await state(supervisor, app.id); return row.state === 'running' && row; });
  assert.equal(row.ours, true);
  assert.equal(row.url, `http://127.0.0.1:${app.live.port}/`);
  await supervisor.stop(app.id);
  assert.equal((await state(supervisor, app.id)).state, 'stopped');
  assert.equal(await probe(app.live.port, app.title), 'free');
  await supervisor.close();
  await assert.rejects(supervisor.start(app.id), Refused);
});

test('a sample never sees the settings for real records', async () => {
  const app = await pretend(good.replace("'<title>", "JSON.stringify(process.env) + '<title>"));
  const env = { ...process.env, SALES_DATA_ROOT: '/real', DESK_DB: '/real', PAYROLL_HOME: '/real',
    PORTAL_HOME: '/real', SUPPORT_HOME: '/real', WF_URL: '/real', SUITE_HOME: '/real', CENTRAL_HOME: '/real', DB_HOST: '/real', PUBLIC_ORIGIN: 'https://real.example', PORT: '1' };
  const supervisor = new Supervisor({ demo: true, env, apps: [app], parents: [work] });
  await supervisor.start(app.id);
  await until(async () => (await state(supervisor, app.id)).state === 'running');
  const page = await (await fetch(`http://127.0.0.1:${app.sample.port}/`)).text();
  assert.doesNotMatch(page, /real/);
  assert.match(page, /"CENTRAL_BACKUP_ON_START":"0"/);
  await supervisor.close();
});

test('an app that fails says why and can be tried again', async () => {
  const app = await pretend('console.error("No records folder."); process.exit(3);');
  const supervisor = new Supervisor({ apps: [app], parents: [work] });
  await supervisor.start(app.id);
  const row = await until(async () => { const row = await state(supervisor, app.id); return row.state === 'failed' && row; });
  assert.match(row.reason, /code 3/);
  assert.match(row.output, /No records folder/);
  writeFileSync(join(work, app.id, 'server.mjs'), good);
  await supervisor.start(app.id);
  await until(async () => (await state(supervisor, app.id)).state === 'running');
  await supervisor.close();
});

test('an app that throws gives its own message as the reason, not only a code', async () => {
  const app = await pretend('throw new Error("Cannot open the shared folder. Check site.json.");');
  const quiet = await pretend('process.exit(2);');
  const supervisor = new Supervisor({ apps: [app, quiet], parents: [work] });
  await supervisor.start(app.id);
  await supervisor.start(quiet.id);
  const failed = id => until(async () => { const row = await state(supervisor, id); return row.state === 'failed' && row; });
  const row = await failed(app.id);
  assert.equal(row.reason, 'It stopped with an error (code 1). It said: Cannot open the shared folder. Check site.json.');
  assert.match(row.output, /at /, 'the whole output stays available underneath');
  assert.equal((await failed(quiet.id)).reason, 'It stopped with an error (code 2).');
  await supervisor.close();
});

test('an app that never opens is stopped', async () => {
  const app = await pretend('setInterval(() => {}, 1000);');
  const supervisor = new Supervisor({ apps: [app], parents: [work], startLimit: 300 });
  await supervisor.start(app.id);
  assert.equal((await state(supervisor, app.id)).state, 'starting');
  const row = await until(async () => { const row = await state(supervisor, app.id); return row.state === 'failed' && row; });
  assert.match(row.reason, /in time/);
  await supervisor.close();
});

test('an app that opens without its page is stopped, but not one that was open before', async () => {
  const server = body => `import { createServer } from 'node:http';
    createServer((q, s) => { ${body} }).listen(process.env.PORT, '127.0.0.1');`;
  const broken = await pretend(server("s.statusCode = 500; s.end('Error');"));
  const busy = await pretend(server("s.end(globalThis.seen ? 'Busy' : '<title>Pretend</title>'); globalThis.seen = true;"));
  const supervisor = new Supervisor({ apps: [broken, busy], parents: [work], startLimit: 1500, retry: 20 });
  await supervisor.start(broken.id);
  const row = await until(async () => { const row = await state(supervisor, broken.id); return row.state === 'failed' && row; });
  assert.match(row.reason, /didn’t show its page/);
  assert.equal(await probe(broken.live.port, broken.title), 'free');
  await supervisor.start(busy.id);
  await until(async () => (await state(supervisor, busy.id)).state === 'running');
  await new Promise(done => setTimeout(done, 2000));
  assert.equal(await probe(busy.live.port, busy.title), 'other');
  await supervisor.close();
});

test('an app stopped from outside says so', { skip: process.platform === 'win32' && 'Windows has no signals' }, async () => {
  const app = await pretend('process.kill(process.pid, "SIGKILL");');
  const supervisor = new Supervisor({ apps: [app], parents: [work] });
  await supervisor.start(app.id);
  const row = await until(async () => { const row = await state(supervisor, app.id); return row.state === 'failed' && row; });
  assert.match(row.reason, /outside B.A.R.T.A.*SIGKILL/);
  await supervisor.close();
});

test('programs opened elsewhere are left alone', async () => {
  const mine = await pretend(good), taken = await pretend(good);
  const same = createServer((q, s) => s.end('<title>Pretend</title>')).listen(mine.live.port, '127.0.0.1');
  const other = createServer((q, s) => s.end('<title>Something else</title>')).listen(taken.live.port, '127.0.0.1');
  const supervisor = new Supervisor({ apps: [mine, taken], parents: [work] });
  const row = await state(supervisor, mine.id);
  assert.deepEqual([row.state, row.ours], ['running', false]);
  await assert.rejects(supervisor.stop(mine.id), /outside B.A.R.T.A/);
  assert.equal((await state(supervisor, taken.id)).state, 'blocked');
  await assert.rejects(supervisor.start(taken.id), /Another program/);
  await supervisor.startAll();
  await supervisor.close();
  assert.equal(await probe(mine.live.port, mine.title), 'app');
  same.close(); other.close();
});

test('apps are found by either name, and missing ones say where to get them', async () => {
  const sales = catalog.find(app => app.id === 'sales'), purchasing = catalog.find(app => app.id === 'purchasing');
  const parent = join(work, 'found');
  mkdirSync(join(parent, 'purchasing-manager'), { recursive: true });
  writeFileSync(join(parent, 'purchasing-manager', 'server.mjs'), '');
  assert.equal(find(purchasing, [parent]), join(parent, 'purchasing-manager'));
  assert.equal(find(sales, [parent]), null);
  const missing = { ...sales, live: { ...sales.live, port: await freePort() } };
  const row = await state(new Supervisor({ env: {}, apps: [missing], parents: [parent] }), 'sales');
  assert.deepEqual([row.state, row.repository], ['absent', 'https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Sales']);
});

test('real records never run from the copy in apps/', () => {
  const repository = join(work, 'B.A.R.T.A'), installed = join(work, 'Programs', 'Business Suite');
  assert.deepEqual(places({ LOCALAPPDATA: work }, false, repository), [installed, work]);
  assert.deepEqual(places({ LOCALAPPDATA: work }, true, repository), [join(repository, 'apps'), installed]);
  // Setup keeps an app that was already somewhere else.
  mkdirSync(join(installed, 'Updates'), { recursive: true });
  const kept = join(work, 'kept');
  writeFileSync(join(installed, 'Updates', 'installed.json'), JSON.stringify({ apps: { Sales: { root: join(installed, 'Sales') }, Workflow: { root: join(kept, 'Workflow') } } }));
  assert.deepEqual(places({ LOCALAPPDATA: work }, false, repository), [installed, kept, work]);
  assert.deepEqual(places({ BARTA_APPS: work }, false, repository), [work]);
  assert.deepEqual(places({ MAINSPRING_APPS: work }, false, repository), [work]);
});

test('apps that need something first explain it', () => {
  const ask = (id, env) => catalog.find(app => app.id === id).blocked({ env, demo: false, folder: work });
  assert.match(ask('maintenance', {}), /password/);
  assert.ok(!ask('maintenance', { CMMS_USERS: '{}' }));
  writeFileSync(join(work, 'accounts.mjs'), '');
  assert.ok(!ask('maintenance', {}));
  assert.match(ask('operations', {}), /shared folder/);
  assert.ok(!ask('operations', { OPERATIONS_DATA_ROOT: work }));
});

test('the shared folder is described', () => {
  const names = ['SALES', 'DESK', 'PURCHASING', 'SHIPPING', 'LEDGER', 'OPERATIONS', 'WORKFLOW'].map(name => name + '_DATA_ROOT');
  const all = Object.fromEntries(names.map(name => [name, work]));
  assert.equal(connection({}).state, 'none');
  assert.equal(connection(all).state, 'connected');
  assert.deepEqual(connection({ ...all, SALES_DATA_ROOT: undefined }).unset, ['Sales']);
  assert.equal(connection({ ...all, SALES_DATA_ROOT: tmpdir() }).state, 'mixed');
  assert.equal(connection({ SALES_DATA_ROOT: join(work, 'gone') }).state, 'missing');
});

test('only B.A.R.T.A’s own page can start or stop apps', async () => {
  const app = await pretend(good);
  const supervisor = new Supervisor({ apps: [app], parents: [work] });
  const server = buildServer(supervisor, { env: {} });
  const port = await listen(server);
  const ask = (method, path, headers = {}) => new Promise((done, fail) => {
    request({ host: '127.0.0.1', port, method, path, headers }, reply => {
      let body = '';
      reply.on('data', chunk => { body += chunk; }).on('end', () => done({ code: reply.statusCode, body, headers: reply.headers }));
    }).on('error', fail).end();
  });
  const origin = `http://127.0.0.1:${port}`, start = '/api/start/' + app.id;
  assert.equal((await ask('POST', start)).code, 403);
  assert.equal((await ask('POST', start, { Origin: 'http://127.0.0.1:4360' })).code, 403);
  assert.equal((await ask('POST', start, { Origin: origin, 'Sec-Fetch-Site': 'cross-site' })).code, 403);
  assert.equal((await ask('POST', start, { Host: 'evil.example', Origin: 'http://evil.example' })).code, 421);
  assert.equal((await ask('GET', '/api/status', { 'Sec-Fetch-Site': 'same-site' })).code, 403);
  assert.equal((await ask('GET', start)).code, 404);
  assert.equal((await ask('GET', '/../package.json')).code, 404);
  assert.equal((await state(supervisor, app.id)).state, 'stopped');

  const page = await ask('GET', '/');
  assert.match(page.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(page.headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
  assert.equal((await ask('POST', '/api/start/nothing', { Origin: origin })).code, 409);
  assert.equal((await ask('POST', start, { Origin: origin })).code, 200);
  await until(async () => JSON.parse((await ask('GET', '/api/status')).body).apps[0].state === 'running');
  assert.equal((await ask('POST', '/api/stop/all', { Origin: origin })).code, 200);
  assert.equal((await state(supervisor, app.id)).state, 'stopped');
  server.close();
  await supervisor.close();
});

test('all Get it links lead to the production suite folder for that app', () => {
  for (const app of catalog) {
    const folder = app.folders.at(-1);
    assert.equal(repository(app), 'https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/' + folder, app.id);
  }
});
