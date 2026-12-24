import test from 'node:test';
import assert from 'node:assert/strict';
import { project } from '../lib/project.mjs';

const so = 'SO-1042-82f391ea';
function fixture() {
  const feeds = {
    desk: { state: 'verified', types: ['demand_signal', 'material_requirement'] },
    purchasing: { state: 'verified', types: ['requisition', 'purchase_order', 'receipt'] },
    shipping: { state: 'verified', types: ['arrival', 'shipment'] },
    ledger: { state: 'verified', types: ['vendor_invoice'] }
  };
  const snapshot = { feeds, events: [] };
  const report = { feeds, today: '2026-12-22', dispatch: [], orders: [], findings: [], returns: [], metrics: { dock: [] } };
  function add(module, type, id, record, rev = 1) {
    snapshot.events.push({ module, type, id, rev, record: { id, ...record } });
  }
  function sale(id = 'DS-1001', ref = so) {
    add('desk', 'demand_signal', id, { kind: 'sale', order_reference: ref, item: 'KIT', ship_to: 'private address' });
    report.dispatch.push({ id, item: 'KIT', due: '2026-12-25', qty: 30, shipped: 10, packed: 2, fulfilled: 6,
      remaining: 18, refs: [id, 'SH-3001'], note: 'Six units already counted.' });
  }
  function need(id = 'MR-1001', sources = ['DS-1001']) {
    add('desk', 'material_requirement', id, { item: 'TUBE', qty: 5, sources, status: 'open',
      need_date: '2026-12-28', release_date: '2026-12-24' });
  }
  function flag(code, refs, resolver, detail = 'Check the evidence.') {
    report.findings.push({ code, refs, resolver, detail, severity: 'high', title: 'Review', action: 'Inspect the source.' });
  }
  return { add, sale, need, flag, report, result: () => project(snapshot, report) };
}

test('Desk and Shipping totals stay distinct and the current Sales reference wins', () => {
  const { sale, add, result } = fixture();
  sale('DS-1001', 'SO-1042-ffffffff');
  add('desk', 'demand_signal', 'DS-1001', { kind: 'sale', order_reference: so, item: 'KIT' }, 2);
  sale('DS-1002');
  sale('DS-1003', 'private order note');
  add('shipping', 'shipment', 'SH-3001', { status: 'shipped', kind: 'sale', shipped_date: '2026-12-20',
    tracking: 'private tracking', lines: [{ line: 1, item: 'KIT', demand_signal: 'DS-1001', stock_module: 'desk', qty: 10 }] });
  const output = result();
  assert.deepEqual(result(), output);
  assert.equal(output.salesCount, 1);
  assert.equal(output.orders[0].reference, so);
  assert.equal(output.orders[0].remaining, 18);
  assert.equal(output.orders[2].reference, null);
  assert.doesNotMatch(JSON.stringify(output), /private (address|tracking|order)|ffffffff/);
  assert.equal(output.tasks.filter(t => t.app === 'sales').length, 1);
  assert.equal(new Set(output.tasks.map(t => t.id)).size, output.tasks.length);
  const bill = output.tasks.find(t => t.app === 'ledger');
  assert.deepEqual(bill.refs, ['SH-3001', 'DS-1001', so]);
  assert.match(bill.action, /unknown/);
  for (const t of output.tasks) {
    assert.ok(t.id.length <= 200);
    assert.deepEqual(Object.keys(t).sort(), ['action', 'app', 'detail', 'due', 'evidence', 'id', 'priority', 'refs', 'title']);
    assert.ok(t.evidence.every(e => typeof e.value === 'string' && typeof e.label === 'string'));
  }
});

test('an active request covers its exact item and requirement once, even when several sales drive the need', () => {
  const { sale, need, add, report, result } = fixture();
  sale();
  sale('DS-1002', 'SO-1050-44444444');
  report.dispatch[1].refs = ['DS-1002', 'SH-3002'];
  need('MR-1001', ['DS-1001', 'DS-1002']);
  assert.match(result().tasks.find(t => t.id === 'need:MR-1001').detail, /several/);
  const request = { status: 'requested', lines: [{ line: 1, mr: 'MR-1001', item: 'TUBE', qty: 5 }] };
  add('purchasing', 'requisition', 'PR-2001', request);
  add('purchasing', 'requisition', 'PR-2002', { ...request, status: 'withdrawn' });
  const { tasks, orders } = result();
  assert.deepEqual(tasks.filter(t => t.app === 'purchasing').map(t => t.id), ['request:PR-2001']);
  assert.ok(orders.every(o => o.refs.includes('PR-2001')));
  assert.deepEqual(orders[0].refs, ['DS-1001', so, 'SH-3001', 'MR-1001', 'PR-2001']);
  add('purchasing', 'requisition', 'PR-2001', { ...request, status: 'rejected' }, 2);
  assert.ok(result().tasks.some(t => t.id === 'need:MR-1001'));
});

test('linked bills, arrivals and receipts follow only the correct PO line', () => {
  const { sale, need, report, flag, result } = fixture();
  sale();
  need();
  report.orders.push({ po: 'PO-4001', line: 1, mr: 'MR-1001', item: 'TUBE', qty: 5, billed: 5, dock: 4,
    received: 4, refs: ['PO-4001', 'MR-1001', 'AV-5001', 'GR-6001', 'VI-7001', 'PAY-0001', 'TUBE'] });
  flag('R07', ['PO-4001', 'VI-7001'], 'payables_clerk');
  const bill = result().tasks.find(t => t.app === 'ledger');
  assert.ok(bill.refs.includes('GR-6001') && bill.refs.includes(so));
  assert.deepEqual(bill.evidence.at(-1), { label: 'Billed', value: '5' });
  report.orders.push({ po: 'PO-4001', line: 2, mr: 'MR-1002', item: 'RACK', refs: ['PO-4001', 'AV-5002', 'VI-7002'] });
  assert.deepEqual(result().orders[0].refs, ['DS-1001', so, 'SH-3001', 'MR-1001', 'PO-4001', 'AV-5001', 'GR-6001', 'VI-7001', 'PAY-0001']);
  assert.deepEqual(result().tasks.find(t => t.app === 'ledger').refs, ['PO-4001', 'VI-7001']);
});

test('missing, invalid and unsafe shipment evidence never becomes available stock or zero', () => {
  const { sale, report, flag, add, result } = fixture();
  sale();
  add('shipping', 'shipment', 'SH-3001', { kind: 'sale', status: 'shipped', lines: [] });
  report.feeds.shipping = { state: 'invalid', types: [], issues: ['private extension'] };
  report.feeds.ledger.state = 'missing';
  flag('R11', [], 'site_admin', 'private extension');
  const { orders, tasks } = result();
  assert.deepEqual([orders[0].shipped, orders[0].packed, orders[0].remaining], [null, null, null]);
  assert.deepEqual(tasks.map(t => t.id), ['feed:shipping', 'feed:ledger']);
  assert.doesNotMatch(JSON.stringify(tasks), /private/);
  report.feeds.shipping = { state: 'verified', types: ['shipment'] };
  report.dispatch[0].shipped = Number.MAX_SAFE_INTEGER + 1;
  assert.equal(result().orders[0].remaining, null);
  assert.ok(result().tasks.some(t => t.app === 'desk'));
});

test('current Operations findings supersede generic material and dock reminders', () => {
  const { need, add, flag, report, result } = fixture();
  need();
  add('shipping', 'arrival', 'AV-5001', { kind: 'purchase', status: 'recorded', purchase_order: 'PO-4001',
    arrived_date: '2026-12-19', lines: [{ qty: 1 }] });
  report.metrics.dock = ['AV-5001'];
  assert.deepEqual(result().tasks.map(t => t.id), ['need:MR-1001', 'arrival:AV-5001']);
  flag('R02', ['MR-1001', 'TUBE'], 'buyer');
  flag('R15', ['AV-5001', 'PO-4001'], 'receiver', 'AV-5001 arrived 3 days ago with no linked posted receipt.');
  flag('R05', ['GR-6002', 'PO-4002'], 'payables_clerk', 'GR-6002 is 10 days old. No active bill links to PO-4002 line 1.');
  const before = result();
  assert.deepEqual(before.tasks.map(t => t.app), ['purchasing', 'purchasing', 'ledger']);
  report.findings[1].detail = report.findings[1].detail.replace('3 days', '4 days');
  report.findings[2].detail = report.findings[2].detail.replace('10 days', '11 days');
  assert.deepEqual(result(), before);
});

test('cancelled dispatches require review and never produce an ordinary packing or duplicate billing task', () => {
  const { add, sale, flag, result } = fixture();
  sale();
  for (const [i, status] of ['shipped', 'cancelled'].entries()) {
    add('shipping', 'shipment', 'SH-3001', { kind: 'sale', status, lines: [] }, i + 1);
  }
  flag('OPS01', ['SH-3001', 'DS-1001'], 'payables_clerk');
  assert.deepEqual(result().tasks.map(t => t.app), ['ledger', 'sales']);
});

test('customer and vendor return lines go to the appropriate teams without inferring a credit', () => {
  const { report, result } = fixture();
  for (const [i, state] of ['pending', 'applied', 'sent', 'review', 'unknown'].entries()) {
    report.returns.push({ id: state === 'sent' ? 'SH-3003' : 'AV-5001', line: i + 1, kind: state === 'sent' ? 'vendor' : 'customer',
      item: 'TUBE', date: '2026-12-22', qty: 1, damaged: 0, state, source: 'SH-3001', note: 'Check status.', refs: ['SH-3001'] });
  }
  assert.deepEqual(result().tasks.map(t => t.app), ['desk', 'sales', 'purchasing', 'ledger']);
});

test('a first arrival and first order prompt coverage checks when the corresponding streams are empty', () => {
  const { sale, add, report, result } = fixture();
  sale();
  for (const id of ['AV-5001', 'AV-5002']) add('shipping', 'arrival', id, { kind: 'purchase', status: 'recorded' });
  report.feeds.purchasing.types = ['purchase_order'];
  report.feeds.shipping.types = ['arrival'];
  const { orders, tasks } = result();
  assert.equal(orders[0].remaining, null);
  assert.deepEqual(tasks.map(t => t.id), ['coverage:receipt', 'coverage:shipment']);
});

test('order-line discrepancies retain a task across revisions without combining separate lines', () => {
  const {flag,report,result} = fixture();
  for (const line of [1,2]) flag('R07',['PO-4001','VI-7001'],'payables_clerk','PO-4001 line '+line+' • 9 billed, 6 ordered.');
  const original = result().tasks;
  assert.equal(original.length,2);
  report.findings[0].detail='PO-4001 line 1 • 8 billed, 6 ordered.';
  const next = result().tasks;
  assert.equal(next[0].id,original[0].id);
  assert.notEqual(next[0].detail,original[0].detail);
});

test('approval count never implies issue and partial deliveries retain line quantities until receipt', () => {
  const {add,need,sale,report,result}=fixture();
  sale();
  need();
  const publish=(status,rev,received=0)=>add('purchasing','purchase_order','PO-1234',{
    status,approvers:rev>1?['private-reviewer']:[],due_date:'2026-12-22',requisition:'PR-1001',
    lines:[{line:1,item:'TUBE',mr:'MR-1001',qty:5,received_qty:received}]
  },rev);
  const handoffs=()=>result().tasks.filter(t=>/^(approval|inbound):/.test(t.id));
  publish('draft',1);
  assert.match(handoffs()[0].title,/draft/);
  publish('pending_approval',2);
  assert.equal(handoffs()[0].id,'approval:PO-1234');
  assert.doesNotMatch(JSON.stringify(handoffs()),/private-reviewer/);
  assert.match(handoffs()[0].detail,/cannot establish final approval/);
  publish('issued',3);
  assert.equal(handoffs()[0].id,'inbound:PO-1234');
  assert.ok(handoffs()[0].refs.includes(so));
  publish('partially_received',4,2);
  assert.equal(handoffs()[0].evidence.at(-1).value,'2 of 5 received');
  add('shipping','arrival','AV-1234',{kind:'purchase',status:'recorded',purchase_order:'PO-1234',
    arrived_date:'2026-12-22',lines:[{po_line:1,item:'TUBE',qty:3}]});
  report.metrics.dock=['AV-1234'];
  assert.equal(handoffs().length,0);
  assert.ok(result().tasks.some(t=>t.id==='arrival:AV-1234'));
  report.metrics.dock=[];
  publish('received',5,5);
  assert.equal(handoffs().length,0);
});

test('only matching, undamaged, unposted dock quantities cover an outstanding PO line', () => {
  const {add,report,result}=fixture();
  add('purchasing','purchase_order','PO-1000',{status:'issued',due_date:'2026-12-23',
    lines:[{line:1,item:'TUBE',qty:10,received_qty:0}]});
  function arrive(id, qty, item='TUBE', damaged_qty=0, rev=1) {
    add('shipping','arrival',id,{kind:'purchase',status:'recorded',purchase_order:'PO-1000',
      arrived_date:'2026-12-22',lines:[{po_line:1,item,qty,damaged_qty}]},rev);
    report.metrics.dock.push(id);
  }
  const inbound=()=>result().tasks.some(t=>t.id==='inbound:PO-1000');
  arrive('AV-2000',4);
  assert.ok(inbound());
  arrive('AV-2001',6,'OTHER');
  assert.ok(inbound());
  arrive('AV-2001',6,'TUBE',1,2);
  assert.ok(inbound());
  arrive('AV-2001',6,'TUBE',0,3);
  assert.equal(inbound(),false);
  report.feeds.purchasing.types=['purchase_order'];
  assert.ok(inbound());
  assert.ok(result().tasks.some(t=>t.id==='coverage:receipt'));
});

test('explicit source outcomes require verified evidence for the same document', () => {
  const {add,report,result}=fixture();
  add('purchasing','requisition','PR-5001',{status:'converted',lines:[]});
  add('shipping','arrival','AV-5001',{status:'recorded',kind:'purchase',purchase_order:'PO-5001',lines:[]});
  add('purchasing','receipt','GR-5001',{status:'posted',arrival:'AV-5001',purchase_order:'PO-5002',lines:[]});
  assert.equal(result().outcomes.has('arrival:AV-5001'),false);
  add('purchasing','receipt','GR-5001',{status:'posted',arrival:'AV-5001',purchase_order:'PO-5001',lines:[]},2);
  const {outcomes}=result();
  assert.match(outcomes.get('arrival:AV-5001'),/GR-5001/);
  assert.match(outcomes.get('request:PR-5001'),/converted/);
  report.feeds.purchasing.state='invalid';
  assert.equal(result().outcomes.size,0);
});
