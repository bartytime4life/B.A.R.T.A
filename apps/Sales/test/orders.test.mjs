import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Orders, Problem, details, tracked } from '../lib/orders.mjs';

const feed = {
  site: { site: 'test-site' }, customers: [{ id: 'CUS-0001', name: 'Test shop' }],
  sales: [], shipments: []
};
const desk = { deskId: 'test', token: 'fixture-only', port: 4387 };
const line = { item: 'Kit', qty: 3, price: 1299 };
const input = {
  request: 'create-1', customer: 'Test shop', customerId: 'CUS-0001', dueDate: '2028-02-29',
  shipTo: 'Warehouse 3', po: 'Buyer-1', notes: 'Internal only', lines: [line]
};
const conflict = error => error instanceof Problem && error.status === 409;
const ack = async () => ({ duplicate: false });

function setup(t, data = input) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const orders = new Orders(db);
  const quote = orders.create(data, 'alex', feed);
  const confirm = () => orders.change({ ...quote, action: 'confirm' }, 'pat', feed);
  return { db, orders, quote, confirm };
}

test('order totals use whole units and cents and ignore client-supplied totals', () => {
  const clean = details({
    ...input, total: 1, customer: ' Test shop ', lines: [line, { item: ' Cup ', qty: 6, price: 0 }]
  });
  assert.equal(clean.total, 3897);
  assert.equal(clean.customer, 'Test shop');
  assert.equal(clean.lines[1].item, 'Cup');
  for (const invalid of [
    { customer: ' ' }, { customerId: 'V-1000' }, { dueDate: '2027-02-29' },
    { notes: 'x'.repeat(1201) }, { shipTo: 'x'.repeat(301) }, { lines: [] },
    { lines: [line, { ...line, item: ' Kit ' }] }, { lines: [null] },
    { lines: Array.from({ length: 51 }, (_, i) => ({ ...line, item: 'Kit ' + i })) }
  ]) assert.throws(() => details({ ...input, ...invalid }), Problem);
  for (const invalid of [
    { item: '' }, { item: 'x'.repeat(121) }, { qty: '3' }, { qty: 0 }, { qty: 1.25 },
    { price: -1 }, { price: 0.1 }, { price: 1e9 + 1 }, { qty: 1e9, price: 1000 }
  ]) assert.throws(() => details({ ...input, lines: [{ ...line, ...invalid }] }), Problem);
});

test('duplicate submit replays only the same request and does not repeat its history', t => {
  const { orders, quote, confirm } = setup(t);
  assert.deepEqual(orders.create({ ...input, customer: ' Test shop ' }, 'alex', feed), quote);
  assert.throws(() => orders.create({ ...input, notes: 'Changed' }, 'alex', feed), conflict);
  const confirmed = confirm();
  assert.deepEqual(orders.create(input, 'alex', feed), confirmed);
  assert.equal(orders.history(quote.id).length, 2);
  const another = orders.create({ ...input, request: 'another' }, 'alex', feed);
  assert.notEqual(another.id, quote.id);
  assert.notEqual(another.reference, quote.reference);
  assert.notEqual(another.key, quote.key);
  assert.equal(orders.list().length, 2);
});

test('stale edits and invalid transitions leave the current version unchanged', async t => {
  const { orders, quote } = setup(t);
  await assert.rejects(orders.send(quote, 'pat', feed, desk, ack), conflict);
  const edited = orders.change({
    ...quote, action: 'edit', lines: [{ ...line, qty: 4 }], stage: 'sent', accepted: 4
  }, 'pat', feed);
  assert.equal(edited.total, 5196);
  assert.equal(edited.stage, 'quote');
  assert.equal(edited.accepted, 0);
  assert.throws(() => orders.change({ ...quote, action: 'confirm' }, 'alex', feed), conflict);
  const confirmed = orders.change({ ...edited, action: 'confirm' }, 'alex', feed);
  assert.throws(() => orders.change({ ...confirmed, action: 'edit' }, 'alex', feed), conflict);
  const revised = orders.change({ ...confirmed, action: 'revise' }, 'pat', feed);
  const cancelled = orders.change({ ...revised, action: 'cancel' }, 'pat', feed);
  assert.throws(() => orders.change({ ...cancelled, action: 'confirm' }, 'alex', feed), conflict);
  await assert.rejects(orders.send(cancelled, 'alex', feed, desk, ack), conflict);
  assert.deepEqual(orders.get(cancelled), cancelled);
  assert.deepEqual(orders.history(quote.id).map(h => h.version), [5, 4, 3, 2, 1]);
});

test('missing or renamed Ledger customers block confirmation and initial handoff', async t => {
  const { orders, quote, confirm } = setup(t);
  const unavailable = { ...feed, customers: [] };
  assert.throws(() => orders.create({ ...input, request: 'other', customer: 'Wrong' }, 'alex', feed), conflict);
  assert.throws(() => orders.change({ ...quote, action: 'confirm' }, 'alex', unavailable), conflict);
  const confirmed = confirm();
  await assert.rejects(orders.send(confirmed, 'alex', unavailable, desk, ack), conflict);
  await assert.rejects(orders.send(confirmed, 'alex', feed, undefined, ack), conflict);
  assert.deepEqual(orders.get(confirmed), confirmed);
});

test('a failed history insert rolls back both quote creation and any change', t => {
  const { db, orders, quote, confirm } = setup(t);
  db.exec("CREATE TRIGGER stop_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT,'history unavailable'); END;");
  assert.throws(() => orders.create({ ...input, request: 'other' }, 'pat', feed), /history unavailable/);
  assert.throws(confirm, /history unavailable/);
  assert.deepEqual(orders.list(), [quote]);
  assert.equal(orders.history(quote.id).length, 1);
  db.exec('DROP TRIGGER stop_history');
  assert.equal(confirm().version, 2);
});

test('only a definite first refusal permits revision, even if a later retry returns a refusal', async t => {
  const { orders, confirm } = setup(t);
  const refuse = async () => { throw Object.assign(Error('Wrong item'), { rejected: true }); };
  const refused = await orders.send(confirm(), 'pat', feed, desk, refuse);
  assert.equal(refused.stage, 'confirmed');
  const revised = orders.change({ ...refused, action: 'revise' }, 'pat', feed);
  assert.equal(revised.issue, '');
  const approved = orders.change({ ...revised, action: 'confirm' }, 'pat', feed);
  const unknown = await orders.send(approved, 'pat', feed, desk, async () => { throw Error('Lost reply'); });
  const retry = await orders.send(unknown, 'pat', feed, desk, refuse);
  assert.equal(retry.stage, 'retry');
  assert.throws(() => orders.change({ ...retry, action: 'revise' }, 'pat', feed), conflict);
});

test('partial handoff stays on the same site and Desk and resumes with the original pending line only', async t => {
  const { orders, confirm } = setup(t, {
    ...input, lines: [line, { item: 'Bottle', qty: 2, price: 799 }]
  });
  const calls = [];
  const partial = await orders.send(confirm(), 'pat', feed, desk, async message => {
    calls.push(message);
    if (calls.length === 2) throw Object.assign(Error('Unknown product'), { rejected: true });
    return ack();
  });
  assert.equal(partial.stage, 'retry');
  assert.equal(partial.accepted, 1);
  for (const action of ['cancel', 'revise', 'edit']) {
    assert.throws(() => orders.change({ ...partial, action }, 'alex', feed), conflict);
  }
  for (const change of [{ port: 4388 }, { deskId: 'other' }]) {
    await assert.rejects(orders.send(partial, 'pat', feed, { ...desk, ...change }, ack), conflict);
  }
  await assert.rejects(orders.send(partial, 'pat', { ...feed, site: { site: 'other' } }, desk, ack), conflict);
  const sent = await orders.send(partial, 'alex', feed, desk, async message => {
    calls.push(message);
    return { duplicate: true };
  });
  assert.equal(sent.stage, 'sent');
  assert.equal(sent.accepted, 2);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], calls[1]);
  assert.notEqual(calls[1].action.id, calls[0].action.id);
  await assert.rejects(orders.send(sent, 'alex', feed, desk, ack), conflict);
});

test('a restart after acknowledgement but before local commit recovers the identical line ID', async t => {
  const { db, orders, confirm } = setup(t);
  const confirmed = confirm();
  let accepted;
  await assert.rejects(orders.send(confirmed, 'alex', feed, desk, async message => {
    accepted = message;
    db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT,'interrupted'); END;");
    return ack();
  }), /interrupted/);
  db.exec('DROP TRIGGER interrupt');
  assert.equal(orders.list()[0].stage, 'sending');
  const restarted = new Orders(db);
  const [retry] = restarted.list();
  assert.equal(retry.stage, 'retry');
  assert.equal(restarted.history(retry.id)[0].actor, 'System');
  const sent = await restarted.send(retry, 'pat', feed, desk, async message => {
    assert.deepEqual(message, accepted);
    return { duplicate: true };
  });
  assert.equal(sent.stage, 'sent');
  assert.equal(sent.accepted, 1);
});

test('concurrent send and cancel attempts cannot race the pending handoff', { timeout: 2000 }, async t => {
  const { orders, confirm } = setup(t);
  const confirmed = confirm();
  const pending = Promise.withResolvers();
  let calls = 0;
  const deliver = () => { calls++; return pending.promise; };
  const first = orders.send(confirmed, 'pat', feed, desk, deliver);
  const [sending] = orders.list();
  assert.equal(sending.stage, 'sending');
  await assert.rejects(orders.send(confirmed, 'alex', feed, desk, deliver), conflict);
  await assert.rejects(orders.send(sending, 'alex', feed, desk, deliver), conflict);
  assert.throws(() => orders.change({ ...sending, action: 'cancel' }, 'alex', feed), conflict);
  pending.resolve({ duplicate: false });
  assert.equal((await first).stage, 'sent');
  assert.equal(calls, 1);
});

function delivered() {
  const order = {
    ...input, stage: 'sent', key: 'private', target: 'internal', reference: 'SO-1001-example'
  };
  const signal = {
    id: 'DS-0001', orderReference: order.reference, item: 'KIT', description: 'Kit',
    customer: order.customerId, dueDate: order.dueDate, price: line.price, currency: 'USD',
    qty: 3, fulfilledQty: 3, status: 'fulfilled', shipments: ['SH-0001'], shipmentsKnown: true
  };
  const shipment = {
    id: 'SH-0001', customer: order.customerId, status: 'shipped',
    lines: [{ demandSignal: signal.id, item: signal.item, qty: 3, stockModule: 'desk' }]
  };
  return { order, signal, shipment };
}

test('tracking joins only this reference and its signals, and keeps handoff metadata private', () => {
  const { order, signal, shipment } = delivered();
  const other = { ...signal, id: 'DS-0002', orderReference: 'SO-1002-unrelated' };
  shipment.lines.push({ ...shipment.lines[0], demandSignal: other.id });
  const view = tracked(order, { sales: [signal, other], shipments: [shipment] });
  assert.equal(view.filled, true);
  assert.equal(view.review, false);
  assert.equal(view.signals.length, 1);
  assert.equal(view.shipments[0].lines.length, 1);
  assert.equal('key' in view, false);
  assert.equal('target' in view, false);
  assert.equal(tracked(order, feed).filled, false);
});

test('ambiguous signals, corrections, returns and cancelled dispatches block automatic completion', () => {
  const { order, signal, shipment } = delivered();
  for (const change of [
    { price: 1 }, { qty: 2 }, { currency: 'CAD' }, { status: 'cancelled' }, { customer: 'CUS-9999' },
    { fulfilledQty: 4 }, { fulfilledQty: 1 }, { returns: ['AR-0001'] }, { dueDate: '2028-03-01' }
  ]) {
    const view = tracked(order, { sales: [{ ...signal, ...change }], shipments: [] });
    assert.equal(view.review, true);
    assert.equal(view.filled, false);
  }
  assert.equal(tracked(order, { sales: [signal, { ...signal, id: 'DS-9999' }], shipments: [] }).review, true);
  for (const change of [
    { status: 'cancelled' }, { customer: 'CUS-9999' }, { lines: [{ ...shipment.lines[0], item: 'WRONG' }] }
  ]) {
    const view = tracked(order, { sales: [signal], shipments: [{ ...shipment, ...change }] });
    assert.equal(view.review, true);
    assert.equal(view.filled, false);
  }
});

test('an order waits calmly for Desk to publish it, then asks for a check', () => {
  const { order, signal } = delivered();
  const at = minutes => tracked({ ...order, updated: new Date(Date.now() - minutes * 60_000).toISOString() }, { sales: [], shipments: [] });
  assert.deepEqual([at(1).awaiting, at(1).review, at(1).filled], [true, false, false]);
  assert.deepEqual([at(5).awaiting, at(5).review], [false, true]);
  // A real mismatch is never held back.
  const wrong = tracked({ ...order, lines: [line, { ...line, item: 'Bottle' }], updated: new Date().toISOString() },
    { sales: [{ ...signal, price: 1 }], shipments: [] });
  assert.deepEqual([wrong.awaiting, wrong.review], [false, true]);
});

test('all products need a fulfilled signal before a multi-line order can be complete', () => {
  const { order, signal, shipment } = delivered();
  const next = { ...line, item: 'Bottle', qty: 2 };
  const multi = { ...order, lines: [line, next] };
  const second = {
    ...signal, id: 'DS-0002', item: 'BOTTLE', description: next.item, qty: 2,
    status: 'confirmed', fulfilledQty: 1, shipments: []
  };
  assert.equal(tracked(multi, { sales: [signal], shipments: [shipment] }).filled, false);
  assert.equal(tracked(multi, { sales: [signal, second], shipments: [shipment] }).filled, false);
  const done = { ...second, status: 'fulfilled', fulfilledQty: 2 };
  assert.equal(tracked(multi, { sales: [signal, done], shipments: [shipment] }).filled, true);
});

test('shipment quantities above the sale require review', () => {
  const { order, signal, shipment } = delivered();
  const excess = { ...shipment, lines: [{ ...shipment.lines[0], qty: 4 }] };
  assert.equal(tracked(order, { sales: [signal], shipments: [excess] }).review, true);
});

test('shipments linked to a different customer require review even for a walk-in sale', () => {
  const { order, signal, shipment } = delivered();
  const walkIn = { ...order, customerId: '' };
  assert.equal(tracked(walkIn, { sales: [{ ...signal, customer: null }], shipments: [shipment] }).review, true);
});
