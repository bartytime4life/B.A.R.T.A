import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assess } from '../src/source-audit.mjs';
import { demoSnapshot } from '../src/demo.mjs';
import { buildReport } from '../src/report.mjs';
import { reconcile } from '../src/reconcile.mjs';

const today = '2026-12-24',
  second = today + 'T06:21:05';
function fixture() {
  const snapshot = {
    site: { currency: 'USD' },
    feeds: {},
    events: [],
    controls: { asOf: today, approvers: { 'PAY-0001': 'u-2' } },
  };
  function add(module, type, id, record, at = second + 'Z', rev = 1) {
    const feed = (snapshot.feeds[module] ??= { state: 'verified', types: [] });
    feed.types.push(type);
    snapshot.events.push({ module, type, id, at, rev, record: { id, updated_at: at, ...record } });
  }
  const item = 'RAIL',
    mr = 'MR-0001',
    po = 'PO-0001',
    pr = 'PR-0001',
    vendor = 'VEN-0001';
  const line = { item, qty: 4, unit: 'ea', mr, price: 500, line: 1, received_qty: 4 };
  add('desk', 'material_requirement', mr, { item, qty: 4, status: 'open', sources: [] }, second + '.400Z');
  add('desk', 'material_requirement', mr, { item, qty: 5, status: 'open', sources: [] }, second + '.900Z', 2);
  add('purchasing', 'item', item, { base_unit: 'ea', status: 'active' });
  add('purchasing', 'vendor', vendor, { name: 'Mill', status: 'active' });
  add('purchasing', 'purchase_order', po, { vendor, requisition: pr, lines: [line], status: 'received' });
  add('purchasing', 'requisition', pr, { requester: 'u-1', lines: [line], status: 'converted' });
  add('purchasing', 'receipt', 'GR-0001', {
    status: 'posted',
    arrival: 'AV-0001',
    purchase_order: po,
    lines: [{ item, qty: 4, po_line: 1 }],
    received_date: today,
  });
  const arrival = {
    id: 'AV-0001',
    kind: 'purchase',
    status: 'recorded',
    purchase_order: po,
    arrived_date: today,
    lines: [{ item, qty: 4, po_line: 1 }],
  };
  add('shipping', 'arrival', arrival.id, structuredClone(arrival));
  const bill = {
    currency: 'USD',
    vendor,
    vendor_number: 'FC',
    total: 2000,
    paid: 0,
    credited: 0,
    status: 'approved',
    lines: [{ purchase_order: po, po_line: 1, price: 500, qty: 4, account: '5000' }],
  };
  add('ledger', 'vendor_invoice', 'VI-0001', bill);
  add('ledger', 'vendor_invoice', 'VI-0001', { ...bill, status: 'paid', paid: 2000 }, second + '.900Z', 2);
  add(
    'ledger',
    'payment',
    'PAY-0001',
    { vendor_invoice: 'VI-0001', currency: 'USD', account: '1000', amount: 2000, status: 'recorded' },
    second + '.900Z',
  );
  const source = {
    workspace: {
      currency: 'USD',
      requests: [{ id: pr, author: 1, lines: [{ unit: 'ea', sku: item }] }],
      orders: [
        {
          id: po,
          request: pr,
          issuedAt: second + '.600Z',
          reviews: [{ decision: 'Approved', time: second + '.500Z' }],
          lines: [{ sku: item, unit: 'ea', qty: 4, received: 4, price: 5 }],
        },
      ],
      receipts: [{ id: 'GR-0001', po, arrival: arrival.id, lines: [{ sku: item, qty: 4 }] }],
      suppliers: [{ id: vendor, name: 'Mill' }],
      inventory: [{ id: item, unit: 'ea' }],
    },
    users: [
      { id: 1, active: 1, role: 'Admin' },
      { id: 2, active: 1, role: 'Approver' },
    ],
    desk: { config: { currency: 'USD' }, shipments: [] },
    arrivals: [arrival],
    shipments: [],
    bills: [{ id: 1, number: 'FC', party: 'Mill', total: 2000 }],
    billLines: [{ document: 1, quantity: 4, per: 1, price: 500, code: '5000', purchase_order: po, line: 1 }],
    payments: [{ id: 2, document: 1, code: '1000', cents: 2000, request_id: 'pay' }],
    lines: [
      { entry: 2, code: '1000', cents: -2000 },
      { entry: 2, code: '2000', cents: 2000 },
    ],
    approval: { reference: 'pay', amount: 2000, order: po, approver: 'u-2' },
    accounts: ['1000', '2000', '5000'].map((code) => ({ code })),
    credits: [],
    undone: 0,
  };
  return { source, snapshot };
}

test('original issue time resolves a same-second revision without treating the entire second as earlier', () => {
  const { snapshot, source } = fixture();
  const audit = assess(snapshot, source, today);
  assert.ok(audit.checks.R03.complete);
  assert.ok(reconcile(snapshot, today, audit).findings.some((f) => f.code === 'R03'));
  assert.ok(!reconcile(snapshot, today).findings.some((f) => f.code === 'R03'));
});

test('independent owner evidence is required for each coverage upgrade', () => {
  const cases = [
    ['R03', (s) => delete s.workspace.orders[0].issuedAt],
    ['R04', (s) => s.workspace.receipts.pop()],
    ['R05', (s) => s.billLines[0].quantity++],
    ['R06', (s) => s.bills.push({ id: 2, number: 'other', party: 'Mill', total: 50 })],
    ['R07', (s) => s.workspace.orders[0].lines[0].price++],
    ['R08', (s) => s.credits.push({ document: 1 })],
    ['R09', (s) => s.workspace.suppliers.pop()],
    ['R10', (s) => (s.workspace.currency = 'EUR')],
    ['R14', (s) => (s.users[1].active = 0)],
    ['R15', (s) => (s.arrivals[0].receipt = 'GR-9999')],
    ['R18', (s) => (s.desk.returns = [{}])],
    ['OPS01', (s) => s.shipments.push({ kind: 'sale', status: 'cancelled' })],
    ['OPS02', (s) => (s.workspace.returns = [{}])],
    ['OPS03', (s) => s.arrivals.push({ kind: 'customer_return' })],
    ['OPS04', (s) => s.shipments.push({ kind: 'vendor_return' })],
    ['OPS05', (s) => s.shipments.push({ kind: 'sale', status: 'packed', lines: [{}] })],
  ];
  for (const [code, change] of cases) {
    const { snapshot, source } = fixture();
    assert.equal(assess(snapshot, source, today).checks[code].complete, true, code);
    change(source);
    assert.equal(assess(snapshot, source, today).checks[code].complete, false, code);
  }
});

test('unknown accounts, unlinked bills and active sole mode remain visible as findings', () => {
  const { snapshot, source } = fixture();
  source.accounts.pop();
  source.bills.push({ id: 2, number: 'unlinked', party: 'Mill', total: 300 });
  source.workspace.policy = { solo: true };
  const audit = assess(snapshot, source, today);
  const result = reconcile(snapshot, today, audit);
  for (const code of ['R06', 'R09', 'R14']) assert.ok(result.findings.some((f) => f.code === code));
});

test('an audit cannot be reused with another snapshot or day', () => {
  const snapshot = demoSnapshot();
  const audit = { snapshot, today };
  assert.throws(() => buildReport(demoSnapshot(), { demo: true, audit }), /does not match/);
  assert.throws(() => buildReport(snapshot, { demo: true, audit }), /does not match/);
});
