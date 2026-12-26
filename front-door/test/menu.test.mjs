import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { attention, summary } from '../lib/attention.mjs';
import { catalog } from '../lib/catalog.mjs';

const apps = join(import.meta.dirname, '..', '..', 'apps');
// Git writes some apps with Windows line endings on Windows.
const text = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const folderOf = app => app.folders.map(name => join(apps, name)).find(path => existsSync(join(path, app.entry)));
const homeOf = app => app.id === 'accounting' ? join(folderOf(app), 'src') : folderOf(app);

test('every app has the same menu', () => {
  const [first] = catalog;
  for (const app of catalog) for (const file of ['suite-menu.json', 'suite-menu.js', ...(app.id === 'accounting' ? [] : ['suite-menu.cjs'])])
    assert.equal(text(join(homeOf(app), file)), text(join(homeOf(first), file)), `${app.name}: ${file}`);
  // Only these files are copies. A new app must be added to the catalog too.
  const holders = readdirSync(apps).filter(name => existsSync(join(apps, name, 'suite-menu.cjs')));
  assert.equal(holders.length, catalog.length - 1);
});

test('the menu names and finds the apps as this page does', () => {
  const menu = JSON.parse(text(join(homeOf(catalog[0]), 'suite-menu.json')));
  assert.deepEqual(menu[0], { ...menu[0], id: 'barta', port: 4300, sample: 4301 });
  assert.deepEqual(menu.slice(1).map(app => app.id), catalog.map(app => app.id));
  for (const [at, app] of catalog.entries()) {
    const row = menu[at + 1], live = env => typeof app.live === 'function' ? app.live(env) : app.live;
    assert.deepEqual([row.name, row.about, row.port, row.sample, row.samplePath ?? '/'],
      [app.name, app.about, live({ LEDGER_DATA_ROOT: '/x' }).port, app.sample.port, app.sample.path ?? '/'], app.name);
    assert.equal(row.alone ?? row.port, live({}).port, app.name);
  }
});

test('the menu lists open and closed apps, and requires explicit shared links', async t => {
  const suiteMenu = createRequire(import.meta.url)(join(homeOf(catalog[0]), 'suite-menu.cjs'));
  let options = {};
  const server = createServer((req, res) => { if (!suiteMenu(req, res, 'sales', options)) { res.writeHead(404); res.end('app'); } });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const here = `http://127.0.0.1:${server.address().port}`;
  const list = async () => Object.fromEntries((await (await fetch(here + '/api/suite-menu')).json()).apps.map(app => [app.id, app]));

  options = { env: { SALES_WORKFLOW_URL: here, SALES_LEDGER_URL: 'https://books.example.test', SALES_PAYROLL_URL: 'javascript:alert(1)' } };
  let found = await list();
  assert.deepEqual([found.sales.here, found.sales.open], [true, true]);
  assert.deepEqual([found.workflow.url, found.workflow.open], [here, true]);
  assert.deepEqual([found.accounting.url, found.accounting.open], ['https://books.example.test', null]);
  assert.deepEqual([found.payroll.url, found.payroll.open], [null, false]);
  assert.equal(found.barta.url, 'http://127.0.0.1:4300');

  options = { demo: true, env: { SALES_WORKFLOW_URL: here } };
  found = await list();
  assert.equal(found.workflow.url, 'http://127.0.0.1:4371', 'a sample leads only to samples');
  assert.equal(found.accounting.url, 'http://127.0.0.1:8770/demo');

  assert.match(await (await fetch(here + '/suite-menu.js')).text(), /customElements\.define\('suite-menu'/);
  assert.equal((await fetch(here + '/api/suite-menu', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal(await (await fetch(here + '/other')).text(), 'app');
  assert.equal((await fetch(here + '/api/suite-menu', { method: 'POST' })).status, 404);

  options = { origin: 'https://sales.example.test', env: {} };
  assert.equal((await fetch(here + '/api/suite-menu')).status, 404);
  assert.doesNotMatch(await (await fetch(here + '/suite-menu.js')).text(), /customElements/);
});

test('shared navigation lists only configured peers and never offers launcher controls', async t => {
  const menu = createRequire(import.meta.url)(join(homeOf(catalog[0]), 'suite-menu.cjs'));
  const env = { BARTA_MENU_BARTA_URL: 'https://home.example.test', SALES_DESK_URL: 'https://desk.example.test' };
  const options = { origin: 'https://sales.example.test', env };
  const server = createServer((req, res) => menu(req, res, 'sales', options));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const get = (path = '/api/suite-menu', headers = {}) => fetch('http://127.0.0.1:' + server.address().port + path, { headers });
  for (const url of ['http://192.168.1.3', 'https://127.0.0.1', 'https://a.localhost', 'https://user@a.test', 'https://a.test/x', 'https://a.test:99999', 'https://8.8.8.8']) {
    env.BARTA_MENU_WORKFLOW_URL = url;
    assert.equal((await get()).status, 404, url);
  }
  env.BARTA_MENU_WORKFLOW_URL = 'https://tasks.example.test';
  env.BARTA_MENU_ACCOUNTING_URL = 'https://10.2.3.4:8443';
  assert.match(await (await get('/suite-menu.js')).text(), /customElements/);
  const { shared, apps } = await (await get()).json();
  assert.equal(shared, true);
  assert.deepEqual(apps.map(a => [a.id, a.url, a.open]), [
    ['sales', null, true], ['accounting', env.BARTA_MENU_ACCOUNTING_URL, null], ['workflow', env.BARTA_MENU_WORKFLOW_URL, null],
  ]);
  assert.equal((await get('/api/suite-menu', { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  options.demo = true;
  assert.equal((await get()).status, 404);
  assert.doesNotMatch(await (await get('/suite-menu.js')).text(), /customElements/);
});

const report = (more = {}) => ({
  demo: false, today: '2026-12-22', metrics: { dock: ['AV-1'] }, findings: [{}, {}], feeds: { desk: { state: 'verified' }, ledger: { state: 'invalid' } },
  orders: [{ po: 'PO-1', active: true, due: '2026-12-18' }, { po: 'PO-1', active: true, due: '2026-12-19' },
    { po: 'PO-2', active: true, due: '2026-12-22' }, { po: 'PO-3', active: false, due: '2026-12-01' }],
  dispatch: [{ status: 'confirmed', due: '2026-12-20', remaining: null }, { status: 'confirmed', due: '2026-12-20', remaining: 0 },
    { status: 'fulfilled', due: '2026-12-01', remaining: 3 }], ...more,
});

test('late and waiting work is counted once, and zero counts are left out', () => {
  const { items } = summary(report(), 'http://127.0.0.1:4350/');
  assert.deepEqual(items.map(item => [item.count, item.text, new URL(item.url).hash]), [
    [1, 'sale line past due', '#dispatch'], [1, 'purchase order past due', '#orders'],
    [1, 'delivery without a receipt', '#overview'], [2, 'records to put right', '#overview'], [1, 'app whose shared files can’t be read', '#checks'],
  ]);
  assert.deepEqual(summary(report({ orders: [], dispatch: [], findings: [], metrics: { dock: null }, feeds: {} }), 'http://127.0.0.1:4350/').items, []);
});

test('counts come only from a running Operations, and sample counts never pass for real ones', async () => {
  const running = [{ id: 'operations', state: 'running', url: 'http://127.0.0.1:4350/' }];
  const settle = () => new Promise(done => setImmediate(done));
  let asked = 0, answer = report();
  const look = attention({ every: 60_000, ask: async () => { asked++; return answer; } });
  assert.equal(await look([{ id: 'operations', state: 'stopped' }], false), null);
  assert.equal(asked, 0);
  assert.equal(await look(running, false), null, 'the page never waits');
  await settle();
  assert.equal((await look(running, false)).items.length, 5);
  assert.equal(asked, 1);
  await look([{ id: 'operations', state: 'stopped' }], false);
  answer = report({ demo: true });
  await look(running, false);
  await settle();
  assert.equal(await look(running, false), null);
  const broken = attention({ ask: async () => { throw Error('closed'); } });
  await broken(running, false);
  await settle();
  assert.equal(await broken(running, false), null);
});

test('a delayed Operations report cannot repopulate counts after a restart', async () => {
  const running = [{ id: 'operations', state: 'running', url: 'http://127.0.0.1:4350/' }];
  const requests = [];
  const look = attention({ ask: (_url, signal) => {
    const request = Promise.withResolvers();
    requests.push({ ...request, signal });
    return request.promise;
  } });
  assert.equal(await look(running, false), null);
  assert.equal(await look([], false), null);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(await look(running, false), null);
  requests[0].resolve(report());
  await new Promise(done => setImmediate(done));
  assert.equal(await look(running, false), null);
  assert.equal(requests.length, 2);
  requests[1].resolve(report({ findings: [] }));
  await new Promise(done => setImmediate(done));
  assert.equal((await look(running, false)).items.length, 4);
  assert.equal(requests.length, 2);
});

test('changing the report address or sample mode clears counts immediately', async () => {
  const running = port => [{ id: 'operations', state: 'running', url: 'http://127.0.0.1:' + port + '/' }];
  const look = attention({ ask: async () => report() });
  await look(running(4350), false);
  await new Promise(done => setImmediate(done));
  assert.equal(await look(running(4351), false), null);
  await new Promise(done => setImmediate(done));
  assert.equal(await look(running(4351), true), null);
});

test('a report without an explicit mode is ignored', async () => {
  const running = [{ id: 'operations', state: 'running', url: 'http://127.0.0.1:4350/' }];
  const look = attention({ ask: async () => report({ demo: undefined }) });
  await look(running, false);
  await new Promise(done => setImmediate(done));
  assert.equal(await look(running, false), null);
});

test('packed is not shipped and today follows the site date', () => {
  const line = (due, remaining, packed, status = 'confirmed') => ({ due, remaining, packed, status });
  const dispatch = [
    line('2026-12-21', 0, 4), line('2026-12-21', 0, 0),
    line('2026-12-22', 2, 3), line('2026-12-22', 0, 1), line('2026-12-22', null, null),
    line('2026-12-22', 0, 0), line('2026-12-22', 1, 0, 'cancelled'),
    line('2026-12-23', 1, 0), line(null, 1, 0),
  ];
  const check = today => summary(report({ today, dispatch }), 'http://127.0.0.1:4350/').items
    .filter(item => new URL(item.url).hash === '#dispatch').map(({count, urgent}) => [count, urgent]);
  assert.deepEqual(check('2026-12-22'), [[1, true], [3, false]]);
  assert.deepEqual(check('2026-12-23'), [[4, true], [1, false]]);
});
