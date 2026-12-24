import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latest, reconcile } from '../src/reconcile.mjs';
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };

// Minimal projections after validation. Reader tests exercise the full wire format.
const today = '2026-12-22';
function row(type, id, record, rev = 1, day = '15') {
  return { type, id, module: ownership.records[type].owner, rev,
    at: '2026-12-' + day + 'T12:00:00Z', record: { id, ...record } };
}
function snapshot(events) {
  const feeds = Object.fromEntries(ownership.modules.map(name => {
    const types = [...new Set(events.filter(e => e.module === name).map(e => e.type))];
    return [name, { state: types.length ? 'verified' : 'missing', types, issues: [] }];
  }));
  return { feeds, events, site: { currency: 'USD' } };
}
const run = (...events) => reconcile(snapshot(events), today);

test('dated controls require explicit invoice status and linked approvers and expire after the site day', () => {
  const shipped = (id, date) => row('shipment', id, { kind: 'sale', status: 'shipped', shipped_date: date, lines: [] });
  const data = snapshot([request(), order(), bill(), row('payment', 'PAY-0001',
    { status: 'recorded', vendor_invoice: 'VI-0001', amount: 1000, approved_by: null }),
    shipped('SH-0001', '2026-12-16'), shipped('SH-0002', '2026-12-17'), shipped('SH-0003', '2026-12-01')]);
  const controls = { asOf: today, inventory: { ledger: 2, source: 1 }, payables: { ledger: 3, source: 3 },
    invoiced: { 'SH-0001': false, 'SH-0002': false }, approvers: { 'PAY-0001': 'u-1' } };
  const result = reconcile({ ...data, controls }, today);
  const covered = ['R12', 'R13', 'R14', 'R17'];
  assert.deepEqual(result.findings.filter(f => covered.includes(f.code)).map(f => f.code), ['R13', 'R14', 'R17']);
  assert.equal(result.checks.find(c => c.code === 'R17').state, 'partial');
  assert.ok(reconcile({ ...data, controls }, '2026-12-23').checks.filter(c => covered.includes(c.code))
    .every(c => c.state === 'unavailable'));
});
const codes = (...events) => run(...events).findings.map(f => f.code);
const line = { line: 1, item: 'A', qty: 10, received_qty: 8, price: 1000, mr: 'MR-0001' };
const order = (values = {}, rev = 1, day) => row('purchase_order', 'PO-0001', {
  vendor: 'VEN-0001', requisition: 'PR-0001', status: 'partially_received', lines: [line], ...values
}, rev, day);
const need = (qty, rev, day) => row('material_requirement', 'MR-0001',
  { status: 'open', release_date: '2026-12-21', item: 'A', qty }, rev, day);
const request = (status = 'requested') => row('requisition', 'PR-0001', { status, lines: [line], requester: 'u-1' });
const delivery = { po_line: 1, qty: 8, item: 'A' };
const receipt = (values = {}, rev) => row('receipt', 'GR-0001', {
  purchase_order: 'PO-0001', status: 'posted', arrival: 'AV-0001',
  received_date: '2026-12-11', lines: [delivery], ...values
}, rev);
const arrival = (values = {}) => row('arrival', 'AV-0001', {
  kind: 'purchase', purchase_order: 'PO-0001', status: 'recorded', arrived_date: '2026-12-10',
  lines: [delivery], ...values
});
const charge = { purchase_order: 'PO-0001', po_line: 1, qty: 4, price: 1000 };
const bill = (id = 'VI-0001', values = {}, rev) => row('vendor_invoice', id, {
  status: 'approved', vendor: 'VEN-0001', total: 4000, lines: [charge], ...values
}, rev);

test('all 18 shared checks and local advisories expose missing evidence without manufacturing exceptions', () => {
  const result = run();
  assert.equal(result.checks.length, 23);
  assert.equal(new Set(result.checks.map(c => c.code)).size, 23);
  assert.ok(result.checks.every(c => c.state === 'unavailable' && c.note && c.resolver));
  assert.deepEqual(result.findings, []);
  const broken = snapshot([receipt(), bill(), arrival(), order()]);
  broken.feeds.ledger = { state: 'invalid', types: [], issues: ['Checksum mismatch'] };
  const { findings, checks } = reconcile(broken, today);
  assert.deepEqual(findings.map(f => f.code), ['R11']);
  assert.match(findings[0].detail, /Checksum/);
  assert.equal(checks.find(c => c.code === 'R05').state, 'unavailable');
  assert.equal(checks.find(c => c.code === 'R11').state, 'partial');
});

test('highest revision wins regardless of array order and revoked records drop out', () => {
  const reversed = receipt({ status: 'reversed' }, 2);
  assert.deepEqual(latest([reversed, receipt()]).receipt, [reversed.record]);
  assert.deepEqual(codes(reversed, receipt(), arrival(), bill('VI-0001', { status: 'void' })), ['R15']);
  assert.deepEqual(codes(arrival({ status: 'cancelled' }), reversed), []);
});

test('R01–R03 use explicit links, active requests and a dated pre-order baseline', () => {
  assert.deepEqual(codes(order({ lines: [{ ...line, mr: null }] })), ['R01']);
  assert.deepEqual(codes(order({ lines: [{ ...line, mr: null, not_for_production: true }] })), []);
  assert.deepEqual(codes(need(3, 1, '14'), request('withdrawn')), ['R02']);
  assert.deepEqual(codes(order(), need(3, 1, '14'), request()), []); // rounded order, not a change
  assert.deepEqual(codes(need(5, 2, '16'), order(), need(3, 1, '14'), request()), ['R03']);
  assert.deepEqual(codes(need(5, 2, '14'), order(), need(3, 1, '13'), request()), []);
  assert.deepEqual(codes(need(5, 1, '16'), order(), request()), []);
});

test('R04 compares cumulative received units on closed orders without adding receipts twice', () => {
  assert.deepEqual(codes(order({ status: 'closed_short' }), receipt()), ['R04']);
  const closed = order({ status: 'received', lines: [{ ...line, qty: 8 }] });
  assert.deepEqual(codes(closed, receipt()), []);
  assert.deepEqual(codes(closed, receipt({ lines: [{ ...delivery, qty: 9 }] })), ['R04']);
});

test('R05 uses a strict age threshold, ignores voids and checks line references', () => {
  const withdrawn = bill('VI-0001', { status: 'void' }, 2);
  assert.deepEqual(codes(receipt(), bill(), withdrawn), ['R05']);
  assert.deepEqual(codes(receipt({ received_date: '2026-12-12' }), withdrawn), []);
  assert.deepEqual(codes(receipt(), bill('VI-0001', { lines: [{ ...charge, po_line: 2 }] })), ['R05']);
  assert.deepEqual(codes(receipt()), []);
});

test('R06–R07 permit extra charges and split bills while detecting cumulative overbilling', () => {
  const extra = { purchase_order: null, po_line: null, qty: 1, price: 500 };
  const withFreight = bill('VI-0002', { lines: [charge, extra] });
  assert.deepEqual(codes(order(), bill(), withFreight), []);
  assert.deepEqual(codes(order(), bill('VI-0001', { lines: [extra] })), ['R06']);
  assert.deepEqual(codes(order(), bill(), withFreight, bill('VI-0003')), ['R07']);
  const previous = bill('VI-0001', { lines: [{ ...charge, qty: 9 }] });
  assert.deepEqual(codes(order(), previous, bill('VI-0001', { status: 'void' }, 2)), []);
  assert.deepEqual(codes(order(), bill('VI-0001', { vendor: 'VEN-0002' })), ['R07']);
});

test('R07 checks both unit-price boundaries in integer cents', () => {
  const priced = price => bill('VI-0001', { lines: [{ ...charge, price }] });
  assert.deepEqual(codes(order(), priced(1500)), []);
  assert.deepEqual(codes(order(), priced(1501)), ['R07']);
  const large = order({ lines: [{ ...line, price: 100000 }] });
  assert.deepEqual(codes(large, priced(99000)), []);
  assert.deepEqual(codes(large, priced(98999)), ['R07']);
});

test('R08 and R14 compare recorded payments only, separate partial payments from overpayments', () => {
  const pay = (id, amount, status = 'recorded') => row('payment', id,
    { status, amount, approved_by: 'u-1', vendor_invoice: 'VI-0001' });
  const first = pay('PAY-0001', 2000);
  assert.deepEqual(codes(bill(), first, pay('PAY-0002', 2000)), []);
  assert.deepEqual(codes(bill(), first, pay('PAY-0002', 3000)), ['R08']);
  assert.deepEqual(codes(bill(), first, pay('PAY-0002', 3000, 'void')), []);
  assert.deepEqual(codes(bill(), order(), request(), first), ['R14']);
  assert.deepEqual(codes(order({ sole_operator_mode: true })), ['R14']);
});

test('R14 is unavailable, not passed, when payments name no approver', () => {
  const pay = row('payment', 'PAY-0001', { status: 'recorded', amount: 2000, approved_by: null, vendor_invoice: 'VI-0001' });
  const result = run(bill(), order(), request(), pay);
  const state = code => result.checks.find(c => c.code === code);
  assert.equal(state('R08').state, 'partial');
  assert.equal(state('R14').state, 'unavailable');
  assert.match(state('R14').note, /do not name an approver/);
});

test('R09–R10 require the applicable catalog and compare units by item ID', () => {
  const item = row('item', 'A', { base_unit: 'each', status: 'active' });
  assert.deepEqual(codes(item, order()), []);
  assert.deepEqual(codes(item, order({ lines: [{ ...line, item: 'MISSING' }] })), ['R09']);
  assert.deepEqual(codes(item, order({ lines: [{ ...line, unit: 'kg' }] })), ['R10']);
});

test('R15–R16 use explicit receipt links, dates and per-line counts, never just a PO match', () => {
  const unlinked = receipt({ arrival: null });
  assert.deepEqual(codes(arrival(), unlinked), ['R15']);
  assert.deepEqual(codes(arrival({ arrived_date: '2026-12-20' }), unlinked), []);
  assert.deepEqual(codes(arrival({ receipt: 'GR-0001' }), unlinked), []);
  assert.deepEqual(codes(arrival(), receipt()), []);
  assert.deepEqual(codes(arrival(), receipt({ lines: [{ ...delivery, po_line: 2 }] })), ['R16']);
  assert.deepEqual(codes(arrival(), receipt({ lines: [{ ...delivery, qty: 7 }] })), ['R16']);
});

test('R18 sums dispatched quantities only and never treats a vendor bill as a customer invoice', () => {
  const signal = row('demand_signal', 'DS-0001', { item: 'A', qty: 8 });
  const ship = (id, status, rev) => row('shipment', id, { status, lines: [{ demand_signal: 'DS-0001', item: 'A', qty: 5 }] }, rev);
  const first = ship('SH-0001', 'shipped'), other = ship('SH-0002', 'delivered');
  assert.deepEqual(codes(signal, first, ship('SH-0001', 'delivered', 2)), []);
  assert.deepEqual(codes(signal, first, ship('SH-0002', 'packed')), []);
  const result = run(signal, first, other, bill());
  assert.deepEqual(result.findings.map(f => f.code), ['R18']);
  assert.ok(result.checks.filter(c => ['R12', 'R13', 'R17'].includes(c.code)).every(c => c.state === 'unavailable'));
});

test('R16 groups split lots and bins per SKU and PO line, even when document totals agree', () => {
  const dock = arrival({ lines: [
    { ...delivery, qty: 2 }, { ...delivery, qty: 6 }, { ...delivery, item: 'B', po_line: 2, qty: 4 }
  ] });
  const received = b => receipt({ lines: [
    { ...delivery, qty: 5 }, { ...delivery, qty: 7 - b }, { ...delivery, item: 'B', po_line: 2, qty: b }
  ] });
  assert.deepEqual(codes(dock, received(4)), []);
  const [difference] = run(dock, received(3)).findings;
  assert.equal(difference.code, 'R16');
  assert.ok(difference.detail.includes('(A) • 8 arrived, 9 posted'));
  assert.ok(difference.detail.includes('(B) • 4 arrived, 3 posted'));
});

test('R07 describes variances in USD', () => {
  const [finding] = run(order({ lines: [{ ...line, price: 8700 }] }),
    bill('VI-0001', { lines: [{ ...charge, price: 9800 }] })).findings;
  assert.ok(finding.detail.includes('$98.00 vs $87.00'));
});

test('R03 ignores withdrawn commitments and preserves submillisecond ordering', () => {
  const first = { ...need(5, 1), at: '2026-12-15T12:00:00Z' };
  const issued = { ...order(), at: '2026-12-15T12:00:00.000100Z' };
  const later = { ...need(8, 2), at: '2026-12-15T12:00:00.000101Z' };
  assert.deepEqual(codes(issued, first, later), ['R03']);
  assert.deepEqual(codes(issued, first, later, order({ status: 'cancelled' }, 2, '16')), []);
});

test('OPS01 uses the latest departure of a currently cancelled sale and never presumes an invoice', () => {
  const ship = (status, rev, kind = 'sale') => row('shipment', 'SH-0020', {
    kind, status, lines: [{ demand_signal: 'DS-0015', qty: rev, item: 'BIKE' }]
  }, rev);
  const cancel = ship('cancelled', 3);
  const result = run(cancel, ship('delivered', 2), ship('shipped', 1));
  assert.deepEqual(result.findings.map(f => f.code), ['OPS01']);
  const [f] = result.findings;
  assert.deepEqual(f.refs, ['SH-0020', 'DS-0015']);
  assert.match(f.detail, /delivered.*2 × BIKE.*invoice status is unknown/);
  assert.equal(result.checks.find(c => c.code === 'R17').state, 'unavailable');
  assert.deepEqual(codes(ship('packed', 1), cancel), []);
  assert.deepEqual(codes(ship('shipped', 1), cancel, ship('shipped', 4)), []);
  assert.deepEqual(codes(ship('shipped', 1, 'vendor_return'), ship('cancelled', 2, 'vendor_return')), ['OPS04']);
  assert.deepEqual(codes(ship('cancelled', 1)), []);
  const rejected = snapshot([ship('shipped', 1), cancel]);
  rejected.feeds.shipping.state = 'invalid';
  assert.deepEqual(reconcile(rejected, today).findings.map(x => x.code), ['R11']);
});

test('R08 handles net refunds, full credits and latest payment revisions without inferring a duplicate', () => {
  const p = (status, rev) => row('payment','PAY-0001',{status, amount:4000, vendor_invoice:'VI-0001'},rev);
  const refund = bill('VI-0001',{status:'paid', paid:3000, credited:1000});
  assert.deepEqual(codes(refund, p('reconciled',2), p('recorded',1)), []);
  assert.deepEqual(codes(bill('VI-0001',{status:'paid',paid:0,credited:4000}),p('recorded',1)), []);
  assert.deepEqual(codes(bill('VI-0001',{paid:0,credited:0}),p('recorded',1),p('void',3),p('reconciled',2)), []);
  assert.deepEqual(codes(bill('VI-0001',{paid:0,credited:0}),p('proposed',1),p('approved',2)), []);
  assert.deepEqual(codes(bill('VI-0001',{status:'paid',paid:3000}),p('recorded',1)), []);
  assert.deepEqual(codes(bill('VI-0001',{paid:1000,credited:100}),p('recorded',1)), ['R08']);
});

test('R14 needs a linked actor pair for comparison and still reports sole-operator evidence', () => {
  const status = (...events) => run(...events).checks.find(c=>c.code==='R14').state;
  const p = approved_by => row('payment','PAY-0001',{status:'recorded', amount:1000, vendor_invoice:'VI-0001', approved_by});
  assert.equal(status(request(),order(),bill(),p(null)),'unavailable');
  assert.equal(status(request(),order({requisition:'PR-0002'}),bill(),p('u-1')),'unavailable');
  assert.equal(status(request(),order(),bill(),p('u-2')),'partial');
  assert.deepEqual(codes(request(),order({sole_operator_mode:true}),bill(),p(null)), ['R14']);
});
