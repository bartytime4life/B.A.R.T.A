// Fictional December 2026 activity. Only include record types the four producers
// publish, including the 0.2.3 returns contract and Ledger’s linked vendor bills.
import { hash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };

const december = day => `2026-12-${String(day).padStart(2, '0')}`;
const spec = '0.2.3';

export function demoSnapshot({ followUp = false } = {}) {
  const site = {
    spec, site: 'smoky-hill-demo', name: 'Smoky Hill Cycles', currency: 'USD',
    time_zone: 'America/Chicago', level: 1, suite: null,
    dropbox: { intake: false, exports: false, backup: false, bridge: false },
  };
  const events = [];
  const revisions = new Map();

  function add(module, type, id, day, hour, by, status, fields) {
    const at = `${december(day)}T${hour}:00:00.000Z`;
    const rev = (revisions.get(id) ?? 0) + 1;
    revisions.set(id, rev);
    const record = { id, status, ...fields, updated_at: at, updated_by: by };
    events.push({ spec, site: site.site, module, type, id, rev, at, by, record });
  }

  const vendors = ['Tallgrass Fabrication', 'Flint Hills Wheel Works', 'Prairie Drivetrain', 'Cimarron Rubber'];
  vendors.forEach((name, i) => {
    add('purchasing', 'vendor', 'VEN-300' + (i + 1), 1, 13, 'u-3', 'active',
      { name, terms_days: 30, terms: 'Net 30' });
  });

  function demand(n, day, item, qty, due_date, status = 'confirmed', kind = 'sale') {
    add('desk', 'demand_signal', 'DS-200' + n, day, 14, 'desk', status, { kind, item, qty, due_date });
  }
  demand(1, 1, 'CARGO-26', 12, december(18));
  demand(1, 18, 'CARGO-26', 12, december(18), 'fulfilled');
  demand(2, 8, 'TRAIL-29', 24, december(30));
  demand(2, 15, 'TRAIL-29', 30, december(30));
  demand(3, 8, 'RIVER-27', 8, december(30));
  demand(4, 10, 'COMMUTE-8', 18, december(31));
  demand(5, 17, 'CARGO-26', 15, '2027-01-04', 'draft', 'forecast');

  // Two shipments against a 30-unit sale. Only the first is counted by Desk.
  for (const r of events.filter(e => e.type === 'demand_signal' && e.record.kind === 'sale')) {
    r.record.fulfilled_qty = r.record.status === 'fulfilled' ? r.record.qty : 0;
    r.record.shipments = [];
  }
  add('desk', 'demand_signal', 'DS-2002', 21, 15, 'desk', 'confirmed', {
    kind: 'sale', item: 'TRAIL-29', qty: 30, due_date: december(30),
    fulfilled_qty: 6, shipments: ['SH-8001'],
  });
  function shipment(n, day, qty, status, demand_signal = 'DS-2002', item = 'TRAIL-29') {
    add('shipping', 'shipment', 'SH-800' + n, day, 14, 'u-8', status, {
      kind: 'sale', customer: null, vendor: null, ship_to: 'Example showroom',
      shipped_date: status === 'packed' ? null : december(day), carrier: null, tracking: null,
      lines: [{ line: 1, demand_signal, item, qty, stock_module: 'desk' }],
    });
  }
  shipment(1, 21, 6, 'delivered');
  shipment(2, 22, 4, 'shipped');
  shipment(3, 22, 2, 'packed');
  // A cancelled departure warrants a Ledger review even after Desk resyncs.
  shipment(4, 20, 3, 'shipped', 'DS-2003', 'RIVER-27');
  shipment(4, 21, 3, 'cancelled', 'DS-2003', 'RIVER-27');
  shipment(5, 18, 10, 'delivered', 'DS-2004', 'COMMUTE-8');
  for (const [id, day, qty, damaged_qty] of [['AV-5010', 20, 2, 1], ['AV-5011', 22, 1, 0]]) {
    add('shipping', 'arrival', id, day, 16, 'u-8', 'recorded', {
      kind: 'customer_return', purchase_order: null, shipment: 'SH-8005',
      arrived_date: december(day), carrier: null, tracking: null,
      lines: [{ line: 1, po_line: 1, demand_signal: 'DS-2004', item: 'COMMUTE-8',
        qty, damaged_qty, lot: null, serials: [] }]
    });
  }
  add('desk', 'demand_signal', 'DS-2004', 21, 15, 'desk', 'confirmed', {
    kind: 'sale', item: 'COMMUTE-8', qty: 36, due_date: december(31),
    fulfilled_qty: 8, shipments: ['SH-8005'], returns: ['AV-5010']
  });

  // Sales sent three orders. SO-1002 has two products and one delivery date.
  const booked = { 'DS-2001': 'SO-1001-5e1f0a01', 'DS-2002': 'SO-1002-5e1f0a02',
    'DS-2003': 'SO-1002-5e1f0a02', 'DS-2004': 'SO-1003-5e1f0a03' };
  for (const e of events) if (booked[e.id]) e.record.order_reference = booked[e.id];

  // Each row follows one material from its planning signal through the last
  // action taken. A safety stock purchase has no customer signal.
  function material(n, item, name, vendor, price, qty, source, created, release, need) {
    const mr = 'MR-100' + n;
    const requisition = 'PR-300' + n;
    const purchase_order = 'PO-400' + n;
    const arrival = 'AV-500' + n;
    const bin = 'A-' + n;
    const line = { line: 1, item, description: name, unit: 'each', qty, price, currency: 'USD', mr };
    add('purchasing', 'item', item, 1, 13, 'u-3', 'active', {
      name, base_unit: line.unit, tracking: 'quantity', default_vendor: vendor,
      standard_cost: price, currency: 'USD',
    });

    function plan(day, amount, status) {
      add('desk', 'material_requirement', mr, day, 15, 'desk', status, {
        item, qty: amount, sources: source ? ['DS-200' + source] : [],
        release_date: december(release), need_date: december(need), stock_from: 'desk',
      });
    }
    plan(created, qty, 'open');

    function request(day, status = 'converted') {
      add('purchasing', 'requisition', requisition, day, 16, 'u-6', status, {
        requester: 'u-6', requester_name: 'Assembly team', lines: [line],
      });
    }
    function order(day, due, received = 0) {
      const status = received === qty ? 'received' : received ? 'partially_received' : 'issued';
      add('purchasing', 'purchase_order', purchase_order, day, 17, received ? 'u-8' : 'u-3', status, {
        vendor, requisition, author: 'u-3', approvers: ['u-4'], due_date: december(due),
        lines: [{ ...line, received_qty: received }],
      });
    }
    function dock(day, amount = qty) {
      add('shipping', 'arrival', arrival, day, 16, 'u-8', 'recorded', {
        kind: 'purchase', purchase_order, shipment: null, arrived_date: december(day),
        carrier: 'Central Plains Freight', tracking: 'CPF-620' + n,
        lines: [{ line: 1, po_line: 1, item, qty: amount, damaged_qty: 0, lot: null, serials: [] }],
      });
    }
    function receive(day, due, amount = qty) {
      order(day, due, amount);
      add('purchasing', 'receipt', 'GR-600' + n, day, 17, 'u-8', 'posted', {
        purchase_order, arrival, received_date: december(day), received_by: 'u-8',
        lines: [{ po_line: 1, item, qty: amount, bin: 'SHOP/' + bin }],
      });
      add('purchasing', 'stock_balance', item + '@SHOP/' + bin, day, 17, 'u-8', 'active', {
        item, warehouse: 'SHOP', bin, qty: amount, available: amount,
      });
    }
    function invoice(day, issued, status, paid = 0, units = qty, rate = price) {
      const id = 'VI-700' + n;
      const due_date = new Date(Date.parse(december(issued)) + 30 * 86400000).toISOString().slice(0, 10);
      add('ledger', 'vendor_invoice', id, day, 19, 'u-9', status, {
        vendor, vendor_number: 'DEC-92' + n, invoice_date: december(issued), due_date,
        currency: 'USD', total: units * rate, paid, credited: 0, tax: 0,
        key: hash('sha256', 'demo ' + id).slice(0, 24),
        lines: [{ line: 1, description: name, qty: units, price: rate, account: '1300', purchase_order, po_line: 1, mr }],
      });
    }
    function pay(id, day, amount, status = 'recorded', paymentDay = day) {
      add('ledger', 'payment', id, day, 19, 'u-9', status, {
        vendor_invoice: 'VI-700' + n, amount, currency: 'USD', account: '1000',
        payment_date: december(paymentDay), proposed_by: null, approved_by: null,
      });
    }
    return { plan, request, order, dock, receive, invoice, pay };
  }

  const racks = material(1, 'RACK-26', 'Cargo rack · 26 in', 'VEN-3001', 5600, 12, 1, 1, 7, 14);
  racks.request(4);
  racks.order(7, 11);
  racks.dock(11);
  racks.receive(11, 11);
  racks.plan(14, 12, 'covered');
  racks.invoice(11, 11, 'approved');
  racks.invoice(12, 11, 'paid', 67200);
  racks.pay('PAY-9001', 12, 67200);
  racks.invoice(13, 11, 'approved');
  racks.pay('PAY-9001', 13, 67200, 'void', 12);
  racks.invoice(16, 11, 'paid', 67200);
  racks.pay('PAY-0001', 16, 67200);
  add('shipping', 'shipment', 'SH-8006', 21, 14, 'u-8', 'shipped', {
    kind: 'vendor_return', arrival: 'AV-5001', vendor: 'VEN-3001', customer: null,
    ship_to: 'Example vendor', shipped_date: december(21), carrier: null, tracking: null,
    lines: [{ line: 1, demand_signal: null, purchase_order: 'PO-4001', po_line: 1,
      item: 'RACK-26', qty: 2, stock_module: 'purchasing', lot: null, serials: [] }]
  });
  add('purchasing', 'stock_balance', 'RACK-26@SHOP/A-1', 21, 15, 'u-3', 'active', {
    item: 'RACK-26', warehouse: 'SHOP', bin: 'A-1', qty: 10, available: 10
  });

  // The rider order grew by six bikes after 48 wheels had been ordered.
  // Only 36 reached the dock. The supplier billed 42 at $98 instead of $87.
  const wheels = material(2, 'WHEEL-29', 'Trail wheel · 29 in', 'VEN-3002', 8700, 48, 2, 8, 14, 21);
  wheels.request(11);
  wheels.order(14, 18);
  wheels.plan(15, 60, 'open');
  wheels.dock(18, 36);
  wheels.receive(18, 18, 36);
  wheels.invoice(22, 22, 'awaiting_delivery', 0, 42, 9800);

  const frames = material(3, 'FRAME-27', 'River step-through frame', 'VEN-3001', 16500, 8, 3, 8, 14, 21);
  frames.request(11);
  frames.order(14, 18);
  frames.dock(18); // Waiting at the dock. No receipt or stock change.

  material(4, 'BRAKE-H', 'Hydraulic brake set', 'VEN-3003', 4250, 36, 4, 10, 14, 28);
  const spares = material(5, 'GEAR-8', 'Eight-speed cassette', 'VEN-3003', 2700, 20, null, 1, 7, 14);
  spares.request(4);
  spares.order(7, 10);
  spares.dock(9);
  spares.receive(9, 10);
  spares.plan(10, 20, 'covered'); // No invoice after 13 days.

  const baskets = material(6, 'BASKET-F', 'Front market basket', 'VEN-3001', 3900, 8, 3, 8, 14, 21);
  baskets.request(11);
  baskets.order(14, 21);
  baskets.dock(21);
  baskets.receive(21, 21);
  baskets.plan(22, 8, 'covered');
  baskets.invoice(21, 21, 'approved');
  baskets.invoice(22, 21, 'partially_paid', 15000);
  baskets.pay('PAY-0002', 22, 15000);

  material(7, 'FORK-26', 'Cargo fork · 26 in', 'VEN-3001', 6900, 15, 5, 17, 21, 28).request(21, 'requested');
  const tires = material(8, 'TIRE-26', 'Reinforced cargo tire', 'VEN-3004', 3400, 30, 5, 17, 21, 28);
  tires.request(21);
  tires.order(21, 24);

  // Follow-up shift for the pickup and stock review tests.
  if (followUp) {
    for (const [id, changes] of [['SH-8006', {status:'cancelled'}], ['DS-2002', {qty:11}]]) {
      const e = events.findLast(row => row.id === id);
      const at = december(22) + 'T18:00:00.000Z';
      events.push({ ...e, rev:e.rev + 1, at, record:{ ...e.record, ...changes, updated_at:at } });
    }
  }

  // One batch per type and publication time. Counters restart for each type.
  events.sort((a, b) => a.at.localeCompare(b.at));
  const batches = new Map();
  for (const event of events) {
    const key = event.module + '.' + event.type;
    const previous = batches.get(key);
    const seq = previous?.at === event.at ? previous.seq : (previous?.seq ?? 0) + 1;
    batches.set(key, { at: event.at, seq });
    event.batch = key + '.' + String(seq).padStart(6, '0') + '.jsonl';
  }
  // Mirror the reader's source and batch order for the same evidence digest
  // in the built-in example and its on-disk test copy.
  const feeds = {};
  const ordered = [];
  for (const module of ownership.modules) {
    const rows = events.filter(e => e.module === module);
    feeds[module] = {
      state: 'verified', batches: new Set(rows.map(e => e.batch)).size,
      records: new Set(rows.map(e => e.id)).size, latestAt: rows.at(-1).at,
      issues: [], types: [...new Set(rows.map(e => e.type))].sort(),
    };
    ordered.push(...rows.sort((a, b) => a.batch < b.batch ? -1 : a.batch > b.batch ? 1 : 0));
  }
  // What Ledger says about its own books. SH-8002 only left today.
  const as_of = december(22);
  const books = {
    payables: { difference: 0, as_of }, inventory: { account: '1200', balance: 454400, as_of },
    shipments: { settled: { 'SH-8001': true, 'SH-8002': false, 'SH-8005': true }, as_of },
  };
  return { site, feeds, events: ordered, books };
}

// Test helper only. Never mix fixtures with an existing site's outboxes.
export function writeDemo(root) {
  const info = lstatSync(root, { throwIfNoEntry: false });
  if (!info) mkdirSync(root);
  else if (!info.isDirectory() || readdirSync(root).length) throw Error('Use an empty demo directory.');
  const snapshot = demoSnapshot();
  const { site, events, books } = snapshot;
  const write = (path, content) => writeFileSync(path, content, { flag: 'wx' });
  write(join(root, 'site.json'), JSON.stringify(site) + '\n');
  mkdirSync(join(root, 'outbox'));
  for (const [module, rows] of Map.groupBy(events, e => e.module)) {
    const folder = join(root, 'outbox', module);
    mkdirSync(folder);
    const files = [];
    for (const [name, batch] of Map.groupBy(rows, e => e.batch)) {
      const content = batch.map(({ batch: _, ...row }) => JSON.stringify(row) + '\n').join('');
      write(join(folder, name), content);
      files.push({ name, bytes: Buffer.byteLength(content), sha256: hash('sha256', content), records: batch.length });
    }
    write(join(folder, 'manifest.json'), JSON.stringify({ spec, site: site.site, module, files }) + '\n');
  }
  write(join(root, 'outbox', 'ledger', 'books.json'), JSON.stringify({ spec, site: site.site, module: 'ledger', currency: site.currency, ...books }) + '\n');
  return snapshot;
}
