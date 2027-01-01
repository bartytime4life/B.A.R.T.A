import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../server.mjs';
import { configuration } from '../lib/config.mjs';
import { together } from '../lib/customers.mjs';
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

test('sales staff can add one customer by hand, and an import undo leaves it', async t => {
  const { start } = workspace(t);
  const client = await start();
  const boss = client(), clerk = client(), reader = client();
  await boss('/api/setup', manager);
  for (const [login, role, who] of [['clerk','sales',clerk],['reader','viewer',reader]]) {
    await boss('/api/team', { action:'add', login, role, password:'synthetic team password' });
    await who('/api/login', { login, password:'synthetic team password' });
  }
  const held = async () => (await clerk('/api/state')).body.customers;
  await reader('/api/customers', { action:'add', name:'Dune Works' }, 403);
  await clerk('/api/customers', { action:'add', name:'' }, 400);
  assert.deepEqual((await clerk('/api/customers', { action:'add', name:' Dune  Works ', email:'dune@example.com', terms:'Net 15' })).body, { id:'own-0-1' });
  await clerk('/api/customers', { action:'add', name:'dune works' }, 409);
  assert.deepEqual((await clerk('/api/customers', { action:'add', name:'Elm Yard' })).body, { id:'own-0-2' });
  assert.deepEqual((await held()).map(c => [c.id, c.name, c.email, c.terms]), [['own-0-1','Dune Works','dune@example.com','Net 15'], ['own-0-2','Elm Yard','','']]);
  // It can be corrected like an imported one, and it fills in a quote.
  const [dune] = await held();
  await clerk('/api/customers', { action:'correct', id:dune.ownId, was:dune.own, ...dune.own, phone:'555 0100' });
  assert.equal((await held())[0].phone, '555 0100');
  // An import that is taken back removes only what it added.
  const row = name => ({ name, email:'', phone:'', address:'', terms:'' });
  const customers = [row('Fir Co'), row('Dune Works')];
  const { expect } = (await boss('/api/customers', { action:'plan', source:'Spreadsheets', customers })).body;
  const { last } = (await boss('/api/customers', { action:'import', source:'Spreadsheets', customers, expect })).body;
  assert.equal((await held()).length, 3);
  await boss('/api/customers', { action:'undo', number:last.number });
  assert.deepEqual((await held()).map(c => c.name), ['Dune Works', 'Elm Yard']);
});

test('a manager can bring in customers, bring them again, correct one and take the import back', async t => {
  const { start } = workspace(t);
  const client = await start();
  const boss = client(), clerk = client(), reader = client();
  await boss('/api/setup', manager);
  for (const [login, role, who] of [['clerk','sales',clerk],['reader','viewer',reader]]) {
    await boss('/api/team', { action:'add', login, role, password:'synthetic team password' });
    await who('/api/login', { login, password:'synthetic team password' });
  }
  const row = (name, more = {}) => ({ name, email:'', phone:'', address:'', terms:'', ...more });
  const list = [row('Ash Farm', { email:'ash@example.com', terms:'Net 30' }), row('Birch Co', { address:'1 Example Road' }), row('Cedar Shop')];
  const plan = async customers => (await boss('/api/customers', { action:'plan', source:'QuickBooks Online', customers })).body;
  const bring = async (customers, status) => (await boss('/api/customers', { action:'import', source:'QuickBooks Online', customers, expect:(await plan(customers)).expect }, status)).body;
  const held = async () => (await clerk('/api/state')).body.customers;

  await clerk('/api/customers', { action:'plan', source:'x', customers:list }, 403);
  await reader('/api/customers', { action:'correct', id:'own-1-1' }, 403);
  await boss('/api/customers', { action:'plan', source:'x', customers:[row('Ash Farm'), row('ash  farm')] }, 400);
  await boss('/api/customers', { action:'plan', source:'x', customers:[row('')] }, 400);
  await boss('/api/customers', { action:'import', source:'x', customers:list, expect:'an older review' }, 409);
  assert.equal((await held()).length, 0);

  const done = await bring(list);
  assert.deepEqual(done.names, ['Ash Farm','Birch Co','Cedar Shop']);
  assert.equal(done.last.added, 3);
  assert.deepEqual({ ...await plan(list), expect:0 }, { add:0, same:3, kept:[], change:[], expect:0 });
  assert.equal((await bring(list)).last.number, 1, 'a second import adds nothing and leaves nothing to undo');

  const birch = (await held()).find(c => c.name === 'Birch Co');
  assert.equal(birch.own.address, '1 Example Road');
  await clerk('/api/customers', { action:'correct', id:birch.ownId, was:birch.own, ...birch.own, phone:'555-0100' });
  await clerk('/api/customers', { action:'correct', id:birch.ownId, was:birch.own, ...birch.own }, 409);
  const newer = [row('Ash Farm', { email:'new@example.com' }), row('Birch Co', { phone:'555-0199' }), row('Dune Ltd')];
  const next = await plan(newer);
  assert.deepEqual([next.add, next.same, next.kept], [1, 1, ['Birch Co']]);
  assert.deepEqual(next.change, ['Ash Farm: email ash@example.com becomes new@example.com']);
  await bring(newer);

  // A wrong detail that someone cleared doesn't come back with the same list.
  const ash = (await held()).find(c => c.name === 'Ash Farm');
  await clerk('/api/customers', { action:'correct', id:ash.ownId, was:ash.own, ...ash.own, email:'' });
  assert.deepEqual((await plan(newer)).change, []);
  await clerk('/api/customers', { action:'correct', id:ash.ownId, was:{ ...ash.own, email:'' }, ...ash.own });
  // Every address that is accepted here fits on a quote.
  await boss('/api/customers', { action:'plan', source:'x', customers:[row('Elm', { address:'x'.repeat(301) })] }, 400);

  // An order for a customer that only Sales knows keeps that customer through an undo.
  await clerk('/api/orders', { ...quote, customer:'Dune Ltd', shipTo:'x'.repeat(300) });
  assert.deepEqual((await boss('/api/customers', { action:'undo', number:2 })).body, { removed:0, kept:['Dune Ltd'] });
  assert.equal((await held()).find(c => c.name === 'Ash Farm').email, 'ash@example.com');
  await boss('/api/customers', { action:'undo', number:2 }, 409);
  assert.deepEqual((await boss('/api/customers', { action:'undo', number:1 })).body, { removed:2, kept:['Birch Co'] });
  assert.deepEqual((await held()).map(c => c.name), ['Birch Co','Dune Ltd']);
});

test('Accounting’s customers come first, and Sales adds only what they lack', () => {
  const shared = [{ id:'CUS-0001', name:'Ash Farm', address:'2 Ledger Lane', termsDays:30 }, { id:'CUS-0002', name:'Elm', address:null, termsDays:null }];
  const own = [{ id:'own-1-1', name:'ash farm', email:'ash@example.com', phone:'', address:'1 Old Road', terms:'Net 15' }, { id:'own-1-2', name:'Birch Co', email:'', phone:'', address:'', terms:'' }];
  const rows = together(shared, own);
  assert.deepEqual(rows.map(c => c.id), ['CUS-0001','CUS-0002','own-1-2']);
  assert.deepEqual([rows[0].name, rows[0].address, rows[0].email, rows[0].termsDays, rows[0].own.address], ['Ash Farm','2 Ledger Lane','ash@example.com',30,'1 Old Road']);
  assert.equal(rows[1], shared[1]);
});

test('the practice copy starts empty and lets its visitor import', async t => {
  const server = buildServer(configuration({ SALES_HOME:'/never/used' }, true, true));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const state = await (await fetch(url + '/api/state')).json();
  assert.deepEqual([state.practice, state.orders.length, state.customers.length, state.site.name], [true, 0, 0, 'Practice copy']);
  const reply = await fetch(url + '/api/customers', { method:'POST', headers:{ origin:url, 'content-type':'application/json' },
    body:JSON.stringify({ action:'plan', source:'x', customers:[{ name:'Ash Farm' }] }) });
  assert.equal((await reply.json()).add, 1);
});
