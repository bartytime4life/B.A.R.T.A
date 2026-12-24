import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../server.mjs';
import { configuration } from '../lib/config.mjs';
import { ordersCsv } from '../public/orders-csv.js';
import illustratedOrders from '../.github/art/demo-data.json' with { type: 'json' };

const manager = { login: 'Manager', password: 'synthetic manager password' };
const quote = { action: 'create', request: 'test-01', customer: 'Fixture buyer', dueDate: '2027-01-20',
  lines: [{ item: 'Sample', qty: 3, price: 1250 }] };
const origin = 'https://sales.example.test';

// Exercise the real HTTP boundary using only ephemeral loopback sockets. In
// proxy mode the host and origin reflect the private HTTPS front end.
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'sales-test-'));
  const env = { SALES_HOME: join(root, 'home'), SALES_DATA_ROOT: root };
  function writeSite(site) {
    writeFileSync(join(root, 'site.json'), JSON.stringify({
      site, spec: '0.2.3', name: 'Fixture company', currency: 'USD', time_zone: 'UTC', level: 1, suite: null,
      dropbox: { intake: false, exports: false, backup: false, bridge: false }
    }));
  }
  writeSite('sales-fixture');
  let server;
  async function close() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
  t.after(async () => { await close(); rmSync(root, { recursive: true, force: true }); });
  async function start(extra = {}, demo = false) {
    await close();
    const config = configuration({ ...env, ...extra }, demo);
    server = buildServer(config);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = server.address().port;
    const url = config.origin || 'http://127.0.0.1:' + port;
    return function client() {
      let cookie;
      return async function call(path, input, status = 200, options = {}) {
        const method = input === undefined ? 'GET' : 'POST';
        const headers = { host: new URL(url).host, ...(cookie && { cookie }),
          ...(method === 'POST' && { origin: url, 'content-type': 'application/json' }), ...options.headers };
        if (options.omitOrigin) delete headers.origin;
        const req = request({ host: '127.0.0.1', port, method, path, headers, agent: false });
        req.end(options.raw ?? JSON.stringify(input));
        const [res] = await once(req, 'response');
        let raw = '';
        res.setEncoding('utf8');
        for await (const chunk of res) raw += chunk;
        assert.equal(res.statusCode, status, method + ' ' + path);
        assert.equal(res.headers['cache-control'], 'no-store');
        const issued = res.headers['set-cookie']?.[0];
        if (issued) cookie = issued.split(';')[0];
        const body = res.headers['content-type'].startsWith('application/json') ? JSON.parse(raw) : raw;
        if (status >= 400) assert.equal(typeof body.error, 'string');
        return { body, headers: res.headers, issued };
      };
    };
  }
  return { env, start, close, writeSite };
}

test('the browser and Workflow share the same 13-column export without private notes or addresses', async t => {
  const { start } = workspace(t);
  const page = (await start())();
  const script = await page('/orders-csv.js');
  assert.match(script.headers['content-type'], /^text\/javascript/);
  assert.match(script.body,/export function ordersCsv/);
  const csv = ordersCsv([{ id:'SO-1001', reference:'SO-1001-abcdef12', stage:'sent',
    customer:'Buyer, "North"', customerId:'CUS-0001', po:'=test', notes:'Private', shipTo:'Private address',
    total:12345, dueDate:'2027-01-01', signals:[{id:'DS-0001'}], shipments:[{id:'SH-0001'}],
    materials:[{id:'MR-0001', documents:[{id:'PR-0001'}]}], review:true }]);
  const [header,row,end] = csv.split('\r\n');
  assert.equal(header.split(',').length,13);
  assert.ok(header.startsWith('\uFEFF"Order"'));
  assert.equal(row, `"SO-1001","Buyer, ""North""","CUS-0001","'=test","2027-01-01","sent","123.45","SO-1001-abcdef12","DS-0001","SH-0001","MR-0001","PR-0001","Yes"`);
  assert.equal(end,'');
  assert.doesNotMatch(csv,/Private/);
});

test('default is local, private configuration requires HTTPS and the demo ignores live settings', () => {
  const config = configuration({});
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 4360);
  assert.equal(config.links.desk, 'http://127.0.0.1:4387');
  assert.equal(config.links.workflow, 'http://127.0.0.1:4370');
  assert.deepEqual(configuration({ SALES_ORIGIN: origin }).links, {});
  assert.throws(() => configuration({ SALES_WORKFLOW_URL:'http://work.example.test' }));
  for (const settings of [
    { SALES_ORIGIN: 'http://sales.example.test' }, { SALES_ORIGIN: origin + '/sales' },
    { SALES_BIND: '192.168.1.5', SALES_ORIGIN: origin }, { SALES_BIND: '0.0.0.0' },
    { SALES_PORT: '0' }, { SALES_HOME: 'relative' }, { SALES_DATA_ROOT: ' ' },
    { SALES_DESK_ID: 'team' }, { SALES_PURCHASING_URL: 'http://purchasing.example.test' }
  ]) assert.throws(() => configuration(settings));
  const sample = configuration({ SALES_BIND: '192.168.1.5', SALES_ORIGIN: origin,
    SALES_DESK_ID: 'team', DESK_POS_TOKEN: 'test-only' }, true);
  assert.equal(sample.host, '127.0.0.1');
  assert.equal(sample.home, undefined);
  assert.equal(sample.desk, undefined);
  assert.equal(sample.root, undefined);
});

test('first manager signs in locally, proxy preserves HTTPS origin and private links after restart', async t => {
  const { start, env } = workspace(t);
  const proxy = { SALES_ORIGIN: origin, SALES_OPERATIONS_URL: 'https://operations.example.test',
    SALES_WORKFLOW_URL:'https://work.example.test', SALES_DESK_ID: 'team', DESK_POS_TOKEN: 'fixture-token-only' };
  assert.throws(() => buildServer(configuration({ ...env, ...proxy })), /manager/);
  const local = (await start())();
  assert.equal((await local('/api/session')).body.setup, true);
  await local('/api/state', undefined, 401);
  for (const path of ['/tour.js', '/tour.css', '/insights-tour.js']) await local(path, undefined, 401);
  await local('/api/setup', { ...manager, password: 'short' }, 400);
  const setup = await local('/api/setup', manager);
  assert.deepEqual(setup.body.user, { login: 'manager', role: 'manager' });
  assert.match(setup.issued, /^sales_local=/);
  await local('/api/setup', manager, 403);
  await local('/api/orders', quote);
  const privatePage = (await start(proxy))();
  assert.equal((await privatePage('/api/session')).body.setup, false);
  await privatePage('/api/setup', manager, 403);
  await privatePage('/api/login', manager, 403, { headers: { origin: 'https://other.example.test' } });
  await privatePage('/api/login', manager, 403, { omitOrigin: true });
  await privatePage('/api/login', manager, 403, { headers: { host: 'other.example.test' } });
  const login = await privatePage('/api/login', manager);
  assert.match(login.issued, /^__Host-sales=/);
  for (const attribute of ['HttpOnly','SameSite=Strict','Path=/','Secure']) assert.ok(login.issued.split('; ').includes(attribute));
  const { body } = await privatePage('/api/state');
  assert.deepEqual(body.links, { operations: proxy.SALES_OPERATIONS_URL, workflow:proxy.SALES_WORKFLOW_URL });
  assert.equal(body.setup.mode,'proxy');
  assert.equal(body.deskId, 'team');
  assert.equal(body.orders[0].total, 3750);
  assert.doesNotMatch(JSON.stringify(body), /fixture-token-only|password|"salt"|"key"/);
  await privatePage('/api/logout', {});
  await privatePage('/api/state', undefined, 401);
});

test('manager grants roles, sales can write, viewer can only read, disabled members lose access', async t => {
  const client = await workspace(t).start();
  const lead = client(), agent = client(), reader = client();
  await lead('/api/setup', manager);
  const clerk = { login: 'Clerk', role: 'sales', password: 'synthetic clerk password' };
  const viewer = { login: 'Viewer', role: 'viewer', password: 'synthetic viewer password' };
  await lead('/api/team', clerk);
  await lead('/api/team', viewer);
  await lead('/api/team', { action: 'toggle', login: manager.login, active: false }, 400);
  await agent('/api/login', clerk);
  await reader('/api/login', viewer);
  await agent('/api/team', viewer, 403);
  await reader('/api/orders', quote, 403);
  const { body: saved } = await agent('/api/orders', quote);
  assert.equal(saved.stage, 'quote');
  assert.deepEqual((await agent('/api/orders', quote)).body, saved);
  await agent('/api/orders', { ...quote, customer: 'Different buyer' }, 409);
  const command = { ...saved, action: 'confirm' };
  await reader('/api/orders', command, 403);
  assert.equal((await agent('/api/orders', command)).body.stage, 'confirmed');
  await agent('/api/orders', command, 409);
  const { body } = await reader('/api/state');
  assert.deepEqual(body.team, []);
  assert.equal(body.orders.length, 1);
  assert.equal(body.orders[0].stage, 'confirmed');
  const history = (await reader('/api/history/' + saved.id)).body;
  assert.deepEqual(history.map(row => row.actor), ['clerk','clerk']);
  await lead('/api/team', { action: 'toggle', login: clerk.login, active: false });
  await agent('/api/state', undefined, 401);
  await reader('/api/password', { current: viewer.password, password: 'updated fixture password' });
  await reader('/api/state', undefined, 401);
  await reader('/api/login', { login: viewer.login, password: 'updated fixture password' });
});

test('malformed requests and invalid orders leave the book unchanged', async t => {
  const page = (await workspace(t).start())();
  await page('/api/setup', manager);
  await page('/api/orders', {}, 415, { headers: { 'content-type': 'text/plain' } });
  await page('/api/orders', {}, 400, { raw: '{' });
  await page('/api/orders', [], 400);
  await page('/api/orders', { ...quote, notes: 'x'.repeat(65536) }, 413);
  for (const fields of [{ lines: [] }, { lines: [{ item: 'a', qty: 1.5, price: 2 }] },
    { lines: [{ item: 'a', qty: 1, price: -1 }] }, { dueDate: '2027-02-29' }, { customer: '' }]) {
    await page('/api/orders', { ...quote, ...fields }, 400);
  }
  await page('/api/orders', { ...quote, customerId: 'CUS-0001' }, 409);
  assert.deepEqual((await page('/api/state')).body.orders, []);
});

test('changing the configured site blocks refresh, writes and restart until restored', async t => {
  const { start, env, writeSite, close } = workspace(t);
  const page = (await start())();
  await page('/api/setup', manager);
  await page('/api/state');
  writeSite('different-site');
  await page('/api/refresh', undefined, 503);
  await page('/api/orders', quote, 503);
  await close();
  assert.throws(() => buildServer(configuration(env)), /SALES_DATA_ROOT/);
  writeSite('sales-fixture');
  const restored = (await start())();
  await restored('/api/login', manager);
  assert.deepEqual((await restored('/api/state')).body.orders, []);
});

test('demo provides the documented partial dispatch, matching materials and isolated editing', async t => {
  const { start } = workspace(t);
  const sample = (await start({}, true))();
  for (const path of ['/', '/app.js', '/style.css', '/mark.svg', '/tour.js', '/tour.css', '/insights-tour.js']) assert.ok((await sample(path)).body.length);
  const { body: data } = await sample('/api/state');
  assert.equal(data.demo, true);
  const guides=(await sample('/api/guides')).body;
  assert.match(guides['Quick-Reference'],/Before you promise/);
  assert.match(guides.Troubleshooting,/An order will not send/);
  assert.equal(data.orders.length, 8);
  assert.deepEqual(data.orders.map(({id, customer, stage, total, lines, signals}) => ({
    id, customer, stage, total, units: lines.reduce((sum, line) => sum + line.qty, 0),
    item: lines[0].item, balance: signals[0]?.balance ?? null
  })), illustratedOrders, 'Refresh the illustrated demo records with .github/art/capture.py');
  assert.ok(!data.orders.some(o => o.review));
  const [partial] = data.orders;
  assert.equal(partial.id, 'SO-1008');
  assert.equal(partial.shipments[0].lines[0].qty, 4);
  assert.equal(partial.signals[0].fulfilledQty, 4);
  assert.equal(partial.filled, false);
  assert.equal(partial.materials[0].documents[1].id, 'PO-4001');
  assert.equal(data.orders.filter(o => o.filled).length, 1);
  assert.equal('customerReturns' in data,false);
  const returned = data.orders.find(o=>o.id==='SO-1004');
  assert.equal(returned.returns[0].id,'AV-0001');
  assert.equal(returned.signals[0].balance.remaining,11);
  await sample('/api/orders', { ...data.orders.find(o => o.stage === 'confirmed'), action: 'send' }, 409);
  await sample('/api/orders', quote);
  assert.equal((await sample('/api/state')).body.orders.length, 9);
  const restarted = (await start({}, true))();
  assert.equal((await restarted('/api/state')).body.orders.length, 8);
});
