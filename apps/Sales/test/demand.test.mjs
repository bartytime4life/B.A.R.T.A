import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { demandPayloads, sendSale } from '../lib/demand.mjs';

const order = {
  id: 'SO-000001', key: '227957e9-0996-48e2-a08c-e630eb10e3fa',
  customer: 'Test shop', customerId: 'CUS-0001', shipTo: 'Unit 3, Café Street',
  dueDate: '2027-02-01',
  lines: [{ item: 'Kit', qty: 3, price: 25001 }, { item: 'Bottle', qty: 1, price: 0 }]
};
const [first, second] = demandPayloads(order, 'shop-1');

test('POS export preserves cents, delivery details and stable, distinct receipt-line keys', () => {
  assert.deepEqual(first, {
    id: 'shop-1',
    action: {
      id: order.key + '-1', source: 'Sales', item: 'Kit', qty: 3, price: 25001,
      date: '2027-02-01', customer: 'CUS-0001', shipTo: 'Unit 3, Café Street',
      orderReference: 'SO-000001'
    }
  });
  assert.notEqual(second.action.id, first.action.id);
  assert.equal(second.action.price, 0);
  assert.equal(second.action.orderReference, first.action.orderReference);
  assert.deepEqual(demandPayloads(structuredClone(order), 'shop-1'), [first, second]);
  const [walkIn] = demandPayloads({ ...order, customerId: '', shipTo: '' }, 'shop-1');
  assert.equal('customer' in walkIn.action, false);
  assert.equal('shipTo' in walkIn.action, false);
  assert.equal(JSON.stringify(walkIn).includes(order.customer), false);
});

test('POS export rejects invalid orders before sending even the first line', () => {
  for (const fields of [
    { qty: 0 }, { qty: 1.1 }, { qty: 1e9 + 1 }, { price: -1 }, { price: 1e9 + 1 },
    { price: 0.25 }, { item: ' Kit' }, { item: 'x'.repeat(121) }
  ]) {
    assert.throws(() => demandPayloads({
      ...order, lines: [order.lines[0], { ...order.lines[1], ...fields }]
    }, 'shop-1'), /line 2/);
  }
  for (const fields of [
    { key: '' }, { lines: [] }, { customerId: 'CUS-1' }, { shipTo: 'x'.repeat(301) },
    { dueDate: '2027-02-29' }, { dueDate: '2027-01-01T12:00:00Z' }
  ]) {
    assert.throws(() => demandPayloads({ ...order, ...fields }, 'shop-1'));
  }
  assert.throws(() => demandPayloads(order, 'Bad desk'), /Desk ID/);
});

async function endpoint(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { token: 'synthetic-token', port: server.address().port };
}

test('Desk receives one authenticated loopback POST per attempt and acknowledges replays', async t => {
  const calls = [];
  const settings = await endpoint(t, async (req, res) => {
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) body += chunk;
    calls.push({ headers: req.headers, url: req.url, method: req.method, body: JSON.parse(body) });
    res.end(JSON.stringify(calls.length === 1 ? { version: 2 } : { duplicate: true }));
  });
  assert.deepEqual(await sendSale(first, settings), { duplicate: false });
  assert.deepEqual(await sendSale(first, settings), { duplicate: true });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.url, '/api/pos');
    assert.equal(call.method, 'POST');
    assert.equal(call.headers.host, '127.0.0.1:' + settings.port);
    assert.equal(call.headers.authorization, 'Bearer ' + settings.token);
    assert.equal(call.headers['content-type'], 'application/json');
    assert.deepEqual(call.body, first);
  }
});

test('unexpected replies, redirects and rejections never confirm a sale or echo upstream text', async t => {
  const replies = [
    [302, '{}'], [401, '"synthetic-token"'], [400, '"Conflicting sale ID"'], [503, 'null'],
    [200, '{"version":"2"}'], [200, '{"duplicate":false}'], [200, 'synthetic-token'],
    [200, 'x'.repeat(5000)]
  ];
  let calls = 0;
  const settings = await endpoint(t, (req, res) => {
    const [code, body] = replies[calls++] || [500, 'null'];
    res.writeHead(code, { Location: '/elsewhere' });
    res.end(body);
  });
  for (const _ of replies) {
    await assert.rejects(sendSale(first, settings), error => {
      assert.doesNotMatch(error.message, /synthetic-token/);
      assert.notEqual(error.rejected, true);
      return true;
    });
  }
  assert.equal(calls, replies.length);
});

test('invalid connection settings are refused locally', async () => {
  await assert.rejects(sendSale(first, { token: '' }), /token/);
  await assert.rejects(sendSale(first, { token: 'a\nb' }), /token/);
  await assert.rejects(sendSale(first, { token: 'test', port: 65536 }), /port/);
});

test('only explicit Desk product and calendar validation refusals flag a rejected line', async t => {
  const refusals = [
    'Sale must match a finished product', 'Set a planning Monday before using dates.',
    'Expected an integer from 1 to 12', 'Expected an integer from 1 to 1000000000'
  ];
  const settings = await endpoint(t, (req, res) => {
    res.writeHead(400);
    res.end(JSON.stringify(refusals.shift() ?? 'Unknown upstream error'));
  });
  while (refusals.length) await assert.rejects(sendSale(first, settings), { rejected: true });
  await assert.rejects(sendSale(first, settings), error => !error.rejected);
});

// Opt in with paths to trusted source checkouts. No running server or live site is used.
// SALES_TEST_DESK=../production-demand-desk SALES_TEST_PURCHASING=../purchasing-manager node --test test/demand.test.mjs
const { SALES_TEST_DESK: desk, SALES_TEST_PURCHASING: purchasing } = process.env;
if (desk || purchasing) test('real Desk and Purchasing process a Sales handoff once, even after a lost reply', async t => {
  assert.ok(desk && purchasing, 'Provide both SALES_TEST_DESK and SALES_TEST_PURCHASING.');
  const { pathToFileURL } = await import('node:url');
  const { resolve, join } = await import('node:path');
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { DatabaseSync } = await import('node:sqlite');
  const { Orders, tracked } = await import('../lib/orders.mjs');
  const { readFeeds } = await import('../lib/feeds.mjs');
  const moduleAt = (dir, file) => import(pathToFileURL(resolve(dir, file)));
  const { default: start } = await moduleAt(desk, 'server.cjs');
  const { apply, initial, reconcile } = await moduleAt(purchasing, 'workflow.mjs');
  const { createOutbox, numberSuppliers } = await moduleAt(purchasing, 'outbox.mjs');
  const { reader, outstanding, requestNeeds } = await moduleAt(purchasing, 'needs.mjs');

  const root = mkdtempSync(join(tmpdir(), 'sales-integration-'));
  const site = {
    spec: '0.2.3', site: 'sales-test', name: 'Synthetic sales', time_zone: 'America/Chicago',
    currency: 'USD', level: 1, suite: null,
    dropbox: { intake: false, exports: false, backup: false, bridge: false }
  };
  writeFileSync(join(root, 'site.json'), JSON.stringify(site));
  const salesDb = new DatabaseSync(':memory:');
  const purchasingDb = new DatabaseSync(':memory:');
  const token = 'fixture-only';
  const server = start(join(root, 'desk.sqlite'), 0, token, {
    root, dataRoot: root, backups: join(root, 'snapshots')
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    salesDb.close();
    purchasingDb.close();
    rmSync(root, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const settings = { token, port: server.address().port, deskId: 'test' };
  const origin = 'http://127.0.0.1:' + settings.port;
  async function post(route, body) {
    const response = await fetch(origin + '/api/' + route, {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    return result;
  }

  // One purchased component is on hand. Each finished kit requires two.
  const admin = { id: 1, role: 'Admin', name: 'Test buyer' };
  const db = initial('blank');
  reconcile(db);
  apply(db, admin, { type: 'inventory', data: {
    id: 'TUBE', name: 'Tube', supplier: 'Sample vendor', unit: 'ea', price: 1,
    auto: false, lead: 1, multiple: 1, point: 0, target: 10, safety: 0, onHand: 1
  } });
  const outbox = createOutbox(purchasingDb, join(root, 'outbox', 'purchasing'), site);
  function publish() {
    reconcile(db);
    numberSuppliers(db);
    outbox.stage(db, admin);
    outbox.flush();
  }
  publish();
  const config = {
    name: 'Test product', unit: 'unit', profile: 'manufacture', stocked: true, currency: 'USD',
    weekStart: '2027-01-04', timeZone: site.time_zone, observed: 4, threshold: 1.5, strategy: 'MTO',
    approved: true, budget: 1000000, rate: 6000, forecast: Array(12).fill(0), capacity: { Shop: 1000 },
    items: [
      { name: 'Kit', lead: 1, minutes: 10, center: 'Shop', parts: { Tube: 2 } },
      { name: 'Tube', lead: 1, cost: 100 }
    ]
  };
  const id = settings.deskId;
  const created = await post('desks', { id, version: 0, action: { type: 'create', config } });
  await post('outbox', { command: 'enable', id });
  await post('desks', { id, version: created.version, action: { type: 'purchasing', connect: true } });
  for (const action of [{ item: 'Wrong' }, { date: '2027-01-03' }, { date: '2027-04-01' }]) {
    await assert.rejects(sendSale({ id, action: { ...first.action, ...action } }, settings), { rejected: true });
  }

  const orders = new Orders(salesDb);
  const feed = readFeeds(root);
  assert.equal(feed.items.find(item => item.id === 'TUBE').available, 1);
  const quote = orders.create({
    customer: order.customer, shipTo: order.shipTo, request: 'test-quote', dueDate: order.dueDate,
    lines: [{ ...order.lines[0], item: 'Unlisted kit' }]
  }, 'Clerk', feed);
  const mistaken = orders.change({ ...quote, action: 'confirm' }, 'Clerk', feed);
  const refused = await orders.send(mistaken, 'Clerk', feed, settings);
  assert.equal(refused.stage, 'confirmed');
  const reopened = orders.change({ ...refused, action: 'revise' }, 'Clerk', feed);
  const corrected = orders.change({ ...reopened, lines: [order.lines[0]], action: 'edit' }, 'Clerk', feed);
  const confirmed = orders.change({ ...corrected, action: 'confirm' }, 'Clerk', feed);
  const lost = await orders.send(confirmed, 'Clerk', feed, settings, async (...args) => {
    await sendSale(...args);
    throw Error('Synthetic acknowledgement loss');
  });
  assert.equal(lost.stage, 'retry');
  const sent = await orders.send(lost, 'Clerk', feed, settings);
  assert.equal(sent.stage, 'sent');
  await post('outbox', { command: 'publish' });
  const after = readFeeds(root);
  assert.equal(after.sales.length, 1);
  const view = tracked(sent, after);
  assert.equal(view.signals.length, 1);
  assert.equal(view.review, false);
  assert.equal(view.signals[0].price, order.lines[0].price);

  const needs = reader(join(root, 'outbox', 'desk'), site)();
  assert.equal(needs.length, 1);
  assert.deepEqual(needs[0].sources, [view.signals[0].id]);
  assert.equal(needs[0].stock_from, 'purchasing');
  assert.equal(outstanding(db, needs)[0].left, 5);
  requestNeeds(db, admin, { ids: [needs[0].id] }, needs);
  publish();
  assert.equal(outstanding(db, needs)[0].left, 0);
  assert.equal(readFeeds(root).feeds.purchasing.state, 'verified');
});
