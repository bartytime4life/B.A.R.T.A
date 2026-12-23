// Opt-in only. Run with trusted sibling checkouts. Data lives in a new temp site.
// node scripts/suite-smoke.mjs [parent-of-checkouts]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { buildServer } from '../server.mjs';

const parent = resolve(process.argv[2] || join(import.meta.dirname, '../..'));
const dock = ['bartytime4life-Shipping---Receiving', 'Shipping---Receiving']
  .find(name => existsSync(join(parent, name, 'store.mjs')));
const repos = {
  desk: 'production-demand-desk', purchasing: 'purchasing-manager', ledger: 'Accounting',
  operations: 'Operations', shipping: dock || 'bartytime4life-Shipping---Receiving'
};
const required = {
  desk: ['server.cjs'], purchasing: ['workflow.mjs', 'outbox.mjs', 'needs.mjs'],
  ledger: ['src/app.py','src/shipping.py','src/sharing.py','src/publishing.py'],
  operations: ['src/reader.mjs','src/report.mjs','src/watch.mjs'], shipping: ['store.mjs','snapshot.mjs']
};
const missing = Object.keys(repos).flatMap(k => required[k].map(f => join(repos[k], f)))
  .filter(path => !existsSync(join(parent, path)));
if (missing.length) {
  console.error('Missing companion code in ' + parent + '\n  ' + missing.join('\n  '));
  console.error('Run node scripts/suite-smoke.mjs <parent-of-checkouts> with the runnable Shipping app.');
  process.exit(1);
}
const load = (app, file) => import(pathToFileURL(join(parent, repos[app], file)));
const { default: startDesk } = await load('desk', 'server.cjs');
const { initial, apply, reconcile } = await load('purchasing', 'workflow.mjs');
const { createOutbox, numberSuppliers } = await load('purchasing', 'outbox.mjs');
const { reader, outstanding, requestNeeds } = await load('purchasing', 'needs.mjs');
const { createStore } = await load('shipping', 'store.mjs');
const { place } = await load('shipping', 'snapshot.mjs');
const { readSnapshot } = await load('operations', 'src/reader.mjs');
const { buildReport } = await load('operations', 'src/report.mjs');
const { saveReport } = await load('operations', 'src/watch.mjs');

const site = {
  site: 'sales-smoke', name: 'Synthetic workshop', spec: '0.2.3', currency: 'USD',
  time_zone: 'America/Chicago', level: 1, suite: null,
  dropbox: { intake: false, exports: false, backup: false, bridge: false }
};
const root = mkdtempSync(join(realpathSync(tmpdir()), 'sales-suite-'));
const servers = [];
let inventory;

function ledger(action) {
  const python = process.env.SALES_SMOKE_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const args = ['-I', '-B', join(import.meta.dirname,'ledger-smoke.py'), join(parent, repos.ledger), action];
  try {
    return execFileSync(python, args, { cwd:root, encoding:'utf8', timeout:20000 });
  } catch (e) {
    if (e.code === 'ENOENT') throw Error('Set SALES_SMOKE_PYTHON to a Python 3.11+ executable.');
    throw e;
  }
}

async function client(server) {
  servers.push(server);
  await once(server, 'listening');
  assert.equal(server.address().address, '127.0.0.1');
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  return async (route, body) => {
    // Keep even a proxy-configured workstation's test requests on loopback.
    const res = await new Promise((accept,reject) => {
      const req = request(origin + '/api/' + route, {
        method:body ? 'POST' : 'GET', agent:false, signal:AbortSignal.timeout(10000),
        headers:{ origin, cookie, 'Content-Type':'application/json' }
      }, accept);
      req.on('error', reject);
      req.end(JSON.stringify(body));
    });
    if (res.headers['set-cookie']) cookie = res.headers['set-cookie'][0].split(';')[0];
    let text = '';
    for await (const part of res.setEncoding('utf8')) text += part;
    const data = JSON.parse(text);
    assert.equal(res.statusCode, 200, route + ' returned ' + res.statusCode + ' ' + (data.error || ''));
    return data;
  };
}

function purchasing(sql) {
  const actor = { id:1, name:'Test buyer', role:'Admin' };
  const db = initial('blank');
  reconcile(db);
  apply(db, actor, { type:'inventory', data:{
    id:'TUBE', name:'Tube', supplier:'Test parts', unit:'ea', price:1, auto:false,
    lead:1, multiple:1, point:0, target:10, safety:0, onHand:1
  } });
  const output = createOutbox(sql, join(root,'outbox','purchasing'), site);
  function publish() {
    reconcile(db);
    numberSuppliers(db);
    assert.ok(!output.stage(db,actor)?.length, 'Purchasing held records');
    output.flush();
  }
  publish();
  return () => {
    const needs = reader(join(root,'outbox','desk'), site)();
    const rows = outstanding(db, needs);
    assert.equal(rows.length, 1);
    const [need] = rows;
    assert.deepEqual([need.item, need.left, need.unaware], ['TUBE', 5, false]);
    requestNeeds(db, actor, { ids:[need.id] }, needs);
    publish();
    assert.equal(outstanding(db,needs)[0].left, 0);
    return need.id;
  };
}

function dispatch(signal) {
  const store = createStore(place({ SHIPPING_DATA_ROOT:root, SHIPPING_DB:join(root,'shipping','shipping.sqlite') }));
  try {
    const token = store.first({ login:'test-dock', name:'Test shipper', password:randomUUID() });
    const user = store.who(token);
    const { shipping, today } = store.state(user);
    const sale = shipping.sales.find(s => s.lines.some(l => l.demand_signal === signal));
    assert.equal(sale?.customer, 'CUS-0001');
    assert.equal(sale.ship_to, '1 Test Lane');
    return store.act(user,'shipment',{
      key:randomUUID(), sale:sale.id, customer:sale.customer, ship_to:sale.ship_to,
      sent:true, date:today, carrier:'Test carrier', lines:[{ demand_signal:signal, qty:2 }]
    },token).id;
  } finally { store.close(); }
}

async function run() {
  writeFileSync(join(root, 'site.json'), JSON.stringify(site), { flag:'wx' });
  ledger('seed');
  inventory = new DatabaseSync(':memory:');
  const requestParts = purchasing(inventory);

  const token = randomUUID(), id = 'sales';
  mkdirSync(join(root,'desk'));
  const desk = startDesk(join(root,'desk','desk.sqlite'), 0, token, {
    root, dataRoot:root, backups:join(root,'snapshots','desk'), env:{}
  });
  const plan = await client(desk);
  // Week 1 begins next Monday. Delivery in Week 5 leaves time for both lead times.
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() + 7 - (monday.getUTCDay() + 6) % 7);
  const week = index => new Date(monday.getTime() + index * 7 * 86400000).toISOString().slice(0,10);
  const config = {
    name:'Test', unit:'unit', profile:'manufacture', stocked:true, currency:'USD', observed:4, threshold:1.5,
    weekStart:week(0), timeZone:site.time_zone, strategy:'MTO', approved:true,
    budget:1000000, rate:6000, forecast:Array(12).fill(0), capacity:{ Shop:1000 },
    items:[{ name:'Kit', lead:1, minutes:10, center:'Shop', parts:{ Tube:2 } }, { name:'Tube', lead:1, cost:100 }]
  };
  await plan('desks', { id, version:0, action:{ type:'create', config } });
  await plan('outbox', { command:'enable', id });
  await plan('desks', { id, version:1, action:{ type:'purchasing', connect:true } });

  const sales = buildServer({ root, home:join(root,'sales'), desk:{ deskId:id, token, port:desk.address().port } });
  const api = await client(sales.listen(0, '127.0.0.1'));
  await api('setup', { login:'sales-team', password:randomUUID() });
  const before = await api('refresh');
  const [buyer] = before.customers;
  assert.deepEqual([buyer.id, buyer.name], ['CUS-0001','Prairie Bench']);
  assert.equal(before.items.find(i => i.id === 'TUBE')?.available, 1);
  const quote = await api('orders', {
    action:'create', request:randomUUID(), customer:buyer.name, customerId:buyer.id, shipTo:buyer.address,
    dueDate:week(4), po:'QA-80', lines:[{ item:'Kit', qty:3, price:12345 }]
  });
  const order = await api('orders', { ...quote, action:'confirm' });
  const sent = await api('orders', { ...order, action:'send' });
  assert.equal(sent.stage, 'sent', sent.issue);
  await plan('outbox', { command:'publish' });
  const [booked] = (await api('refresh')).orders;
  assert.equal(booked.review, false);
  assert.equal(booked.signals.length, 1);
  const [signal] = booked.signals;
  assert.deepEqual([signal.item,signal.qty,signal.price,signal.dueDate], ['KIT',3,12345,week(4)]);

  const need = requestParts();
  const shipment = dispatch(signal.id);
  const report = buildReport(readSnapshot(root));
  const [line] = report.dispatch;
  assert.deepEqual([line.id,line.shipped,line.remaining], [signal.id,2,1]);
  assert.ok(line.refs.includes(shipment));
  const request = report.records.find(r => r.type === 'requisition');
  const [part] = request.versions[0].values.lines;
  assert.deepEqual([part.mr,part.item,part.qty], [need,'TUBE',5]);
  saveReport(root,report);

  const preview = JSON.parse(ledger('read'));
  assert.deepEqual(preview.problems, []);
  const [bill] = preview.shipments;
  assert.deepEqual([bill.id,bill.party,bill.reference,bill.to_invoice], [shipment,buyer.name,booked.reference,2]);
  assert.deepEqual([bill.lines[0].sale,bill.lines[0].price], [signal.id,'12345']);
  const final = await api('refresh');
  for (const name of Object.keys(repos)) assert.equal(final.feeds[name].state, 'verified', name);
  assert.equal(final.operations.findings, report.findings.length);
  assert.equal(final.orders[0].review, false);
  const [material] = final.orders[0].materials;
  assert.deepEqual([material.id, material.item, material.qty, material.documents[0].id], [need, 'TUBE', 5, request.id]);
  const [departure] = final.orders[0].shipments;
  assert.deepEqual([departure.id,departure.lines[0].qty], [shipment,2]);
  return [booked.id,signal.id,need,request.id,shipment].join(' → ');
}

let trace;
try {
  trace = await run();
} finally {
  await Promise.all(servers.map(server => new Promise(done => server.close(done))));
  inventory?.close();
  rmSync(root, { recursive:true, force:true, maxRetries:4 });
}
console.log('PASS • Six apps • ' + trace);
console.log('3 kits sold, 5 tubes requested, 2 kits shipped, 1 left. Ledger shows 2 to invoice at $123.45 each.');
