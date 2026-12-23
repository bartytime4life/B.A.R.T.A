import test from 'node:test';
import assert from 'node:assert/strict';
import { payables } from '../lib/payables.mjs';

const bill = {
  id:'VI-7001', status:'approved', due_date:'2027-01-12', currency:'USD', total:42987, paid:0, credited:0,
  vendor_number:'private invoice', vendor:'private vendor', key:'private key',
  lines:[{purchase_order:'PO-4001',po_line:1,description:'private line'}, {purchase_order:null,po_line:null}]
};
const payment = {
  id:'PAY-9001', vendor_invoice:bill.id, amount:40000, currency:'USD', status:'recorded',
  account:'private account', approved_by:'private approver'
};

function tasks(data, report = {}) {
  const results = [];
  const source = { rows:type => data[type] ?? [] };
  const links = { upstream:ids => [...new Set(ids)] };
  const owner = { vendor_invoice:'ledger', payment:'ledger', receipt:'purchasing',
    arrival:'shipping', shipment:'shipping', demand_signal:'desk' };
  const has = (app, type) => owner[type] === app && Object.hasOwn(data, type);
  payables({site:{currency:'USD'}, ...report}, source, links, has, t => results.push(t));
  return results;
}

test('posted receipt coverage uses verified bills and each order line, until R05 takes over', () => {
  const r = {id:'GR-6001', status:'posted', purchase_order:'PO-4001', received_date:'2028-02-20',
    lines:[1,3,2,3].map(po_line => ({po_line}))};
  const data = {receipt:[r, {...r, id:'GR-6002',status:'reversed'}]};
  assert.deepEqual(tasks(data), []);
  data.vendor_invoice = [
    {...bill, status:'awaiting_delivery'},
    {...bill, id:'VI-7002', status:'void', lines:[{purchase_order:r.purchase_order,po_line:2}]},
    {...bill, id:'VI-7003', status:'draft', lines:[{purchase_order:r.purchase_order,po_line:3}]},
    {...bill, id:'VI-7004', status:'awaiting_delivery', lines:[{purchase_order:'PO-4002',po_line:2}]}
  ];
  const result = tasks(data);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'receipt-bill:GR-6001');
  assert.deepEqual(result[0].refs, ['GR-6001','PO-4001']);
  assert.equal(result[0].due, '2028-03-01');
  assert.equal(result[0].evidence.at(-1).value, '2, 3');
  assert.deepEqual(tasks(data, {findings:[{code:'R05',refs:[r.id,r.purchase_order]}]}), []);
});

test('bill reminders require a human review and keep private Ledger fields out of tasks', () => {
  for (const status of ['on_hold','matched','approved','partially_paid']) {
    const partial = status === 'partially_paid';
    const data = {vendor_invoice:[{...bill, status, paid:partial ? payment.amount : 0}]};
    if (partial) data.payment = [payment];
    const [card] = tasks(data, {records:[{type:'vendor_invoice',id:bill.id,versions:[{rev:2},{rev:1}]}]});
    assert.equal(card.app,'ledger');
    assert.equal(card.id,'vendor-bill:VI-7001');
    assert.equal(card.due,bill.due_date);
    assert.equal(card.priority,status === 'on_hold' ? 'high' : 'medium');
    assert.equal(card.evidence.at(-1).value,'2');
    assert.deepEqual(card.refs,[bill.id,'PO-4001',...(partial ? [payment.id] : [])]);
    assert.doesNotMatch(JSON.stringify(card), /private|42987|40000|pay the bill|approve the bill/i);
    if (status !== 'on_hold') assert.match(card.action,/cannot authorize/);
  }
});

test('Operations exceptions supersede bill and payment reminders for the affected records only', () => {
  const data = {vendor_invoice:[{...bill, status:'partially_paid', paid:payment.amount},
    {...bill,id:'VI-7002'}], payment:[payment]};
  for (const [code,refs] of [['R06',[bill.id]],['R07',['PO-4001',bill.id]],
      ['R08',[bill.id,payment.id]],['R14',[payment.id]]]) {
    assert.deepEqual(tasks(data,{findings:[{code,refs}]}).map(t => t.id), ['vendor-bill:VI-7002']);
  }
});

test('recorded and reconciled allocations corroborate paid totals without double subtraction', () => {
  const paid = {...bill,status:'paid',paid:41000,credited:1987};
  const allocations = [payment, {...payment,id:'PAY-9002',status:'reconciled',amount:1000},
    {...payment,id:'PAY-9003',status:'void'}, {...payment,id:'PAY-9004',vendor_invoice:'VI-7002'}];
  assert.deepEqual(tasks({vendor_invoice:[paid], payment:allocations}), []);
  assert.deepEqual(tasks({vendor_invoice:[paid]}), []);
  const [unknown] = tasks({vendor_invoice:[{...paid,status:'partially_paid',credited:1000}]});
  assert.equal(unknown.evidence[1].value,'Not published');
  assert.equal(unknown.priority,'medium');
  for (const row of [[], [payment], [...allocations,{...payment,id:'PAY-9005'}],
    [{...payment,amount:undefined}], [{...payment,currency:'CAD'}]]) {
    const [review] = tasks({vendor_invoice:[paid],payment:row});
    assert.equal(review.priority, 'high');
    assert.match(review.title,/Reconcile/);
  }
});

test('unknown or inconsistent balances cannot imply a paid or payable bill', () => {
  for (const invalid of [{total:undefined}, {paid:-1}, {credited:undefined}, {total:1.5},
    {paid:17}, {currency:'CAD'}, {status:'paid'}, {status:'partially_paid'},
    {status:'paid',paid:bill.total,credited:1}, {credited:bill.total}]) {
    const [review] = tasks({vendor_invoice:[{...bill,...invalid}]});
    assert.equal(review.priority, 'high');
    assert.match(review.title,/Reconcile/);
  }
});

test('one private credit check per matched physical return, independent of previous cancellations', () => {
  const arrival = {kind:'customer_return', id:'AV-5001', shipment:'SH-8001', status:'recorded',
    customer:'private name', arrived_date:'2026-12-29',lines:[{line:1},{line:2}]};
  const data = {arrival:[arrival], shipment:[], demand_signal:[]};
  const r = {id:arrival.id, kind:'customer', source:arrival.shipment, signal:'DS-1001', line:1, qty:3,
    item:'KIT',state:'pending', note:'private note'};
  const report = {returns:[r,{...r,state:'applied',line:2}]};
  const cards = tasks(data,{...report,findings:[{code:'OPS03',refs:['AV-5002',r.source]}]});
  assert.equal(cards.length,1);
  assert.equal(cards[0].id,'credit:AV-5001');
  assert.equal(cards[0].due,'2027-01-03');
  assert.deepEqual(cards[0].refs,[arrival.id,r.source,r.signal]);
  assert.doesNotMatch(JSON.stringify(cards),/private/);
  assert.deepEqual(tasks({...data,arrival:[{...arrival,status:'cancelled'}]},report), []);
  assert.deepEqual(tasks({arrival:[arrival], shipment:[]},report), []);
  for (const state of ['review','unknown']) {
    assert.deepEqual(tasks(data,{returns:[r,{...r,state,line:2}]}), []);
  }
  for (const [code,refs] of [['OPS01',[r.source]], ['OPS02',[arrival.id,r.source]], ['OPS03',[arrival.id,r.source]]]) {
    assert.deepEqual(tasks(data,{...report,findings:[{code,refs}]}), []);
  }
});
