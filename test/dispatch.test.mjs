import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dispatch } from '../src/dispatch.mjs';

const verified = () => true;
const sale = {
  id: 'DS-0001', kind: 'sale', item: 'FRAME', status: 'confirmed', qty: 20,
  due_date: '2026-12-22', fulfilled_qty: 6, shipments: ['SH-0001'],
  order_reference: 'private-ref', ship_to: 'private-address', customer: 'CUS-1234',
};
function shipment(id, status, qty) {
  return { id, status, kind: 'sale', customer: sale.customer, tracking: 'private-tracking', ship_to: 'private-address',
    lines: [{ demand_signal: sale.id, item: sale.item, stock_module: 'desk', qty }] };
}
function data() {
  return { demand_signal: [{ ...sale }], shipment: [
    shipment('SH-0001', 'delivered', 4), shipment('SH-0002', 'shipped', 3),
    shipment('SH-0003', 'packed', 2), shipment('SH-0004', 'cancelled', 1),
    shipment('SH-0005', 'draft', 7),
  ] };
}

test('manual fulfillment and shipments already counted by Desk are subtracted only once', () => {
  const [row] = dispatch(data(), verified);
  assert.deepEqual([row.packed, row.shipped, row.fulfilled, row.remaining], [2, 7, 6, 9]);
  assert.match(row.note, /4 shipped units already counted.*3 awaiting/);
  assert.deepEqual(row.refs, ['DS-0001', 'SH-0001', 'SH-0002', 'SH-0003']);
  assert.doesNotMatch(JSON.stringify(row), /private-|CUS-/);
});

test('include only confirmed or fulfilled sales and order by due date then ID', () => {
  const snapshot = data();
  snapshot.demand_signal.push(
    { ...sale, id: 'DS-0002', kind: 'forecast' },
    { ...sale, id: 'DS-0003', status: 'cancelled' },
    { ...sale, id: 'DS-0004', status: 'draft' },
    { ...sale, id: 'DS-0005', due_date: '2026-12-20', status: 'fulfilled', shipments: [], fulfilled_qty: 20 },
    { ...sale, id: 'DS-0006', shipments: [], fulfilled_qty: 0 },
  );
  assert.deepEqual(dispatch(snapshot, verified).map(r => [r.id, r.remaining]),
    [['DS-0005', 0], ['DS-0001', 9], ['DS-0006', 20]]);
});

test('missing evidence and older signals do not imply zero fulfillment or zero shipments', () => {
  assert.deepEqual(dispatch(data(), module => module === 'shipping'), []);
  const [desk] = dispatch(data(), module => module === 'desk');
  assert.deepEqual([desk.packed, desk.shipped, desk.fulfilled, desk.remaining], [null, null, 6, null]);
  assert.deepEqual(desk.refs, [sale.id]);
  const legacy = data();
  delete legacy.demand_signal[0].shipments;
  assert.equal(dispatch(legacy, verified)[0].remaining, null);
  delete legacy.demand_signal[0].fulfilled_qty;
  const [row] = dispatch(legacy, verified);
  assert.deepEqual([row.packed, row.shipped, row.fulfilled, row.remaining], [2, 7, null, null]);
});

test('stale counts, cancellations, item conflicts and excess units block a packing estimate', () => {
  const snapshot = data();
  snapshot.shipment[0].status = 'cancelled';
  assert.equal(dispatch(snapshot, verified)[0].remaining, null);
  snapshot.demand_signal[0].shipments = [];
  snapshot.demand_signal[0].fulfilled_qty = 2;
  assert.equal(dispatch(snapshot, verified)[0].remaining, 13);
  snapshot.shipment[1].lines[0].item = 'FORK';
  const [wrong] = dispatch(snapshot, verified);
  assert.equal(wrong.shipped, null);
  assert.equal(wrong.remaining, null);
  const excess = data();
  excess.shipment[1].lines[0].qty = 20;
  assert.equal(dispatch(excess, verified)[0].remaining, null);
});
