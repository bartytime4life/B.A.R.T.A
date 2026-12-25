import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderFacts, listFacts, timing } from '../public/facts.js';

const now = Date.parse('2027-01-20');
const order = (id,more={}) => ({ id, customer:'Fixture buyer', po:'', stage:'sent', dueDate:'2027-01-18', shipTo:'12 Secret Road',
  notes:'Private margin note', total:98765, filled:false, review:false, issue:null, reasons:[], lines:[{item:'Trail 29',qty:10,price:9876}],
  signals:[], shipments:[], returns:[], materials:[], ...more });

test('the app works out what is late', () => {
  assert.equal(timing(order('a'),now),'2 days LATE');
  assert.equal(timing(order('a',{dueDate:'2027-01-20'}),now),'due today');
  assert.equal(timing(order('a',{dueDate:'2027-01-21'}),now),'due in 1 day');
  assert.equal(timing(order('a',{filled:true}),now),'finished');
  assert.equal(timing(order('a',{stage:'quote'}),now),'the requested date has passed');
});

test('an order’s facts carry its progress and leave out prices, address and notes', () => {
  const text = orderFacts(order('SO-1',{
    signals:[{description:'Trail 29',qty:10,balance:{dispatched:4,packed:1,remaining:5,applied:0}}],
    shipments:[{id:'SH-1',status:'shipped',shippedDate:'2027-01-15',carrier:'UPS',tracking:'1Z',lines:[{qty:4}]}],
    materials:[{item:'WHEEL-29',qty:8,needDate:'2027-01-10',status:'open',shared:true,documents:[]}]
  }),now);
  assert.match(text,/Due: Jan 18, 2027 \(2 days LATE\)/);
  assert.match(text,/4 dispatched, 1 packed, 5 remaining/);
  assert.match(text,/SH-1: 4 units, on its way, left Jan 15, 2027, carrier UPS, tracking 1Z/);
  assert.match(text,/WHEEL-29: 8 needed by Jan 10, 2027, open \(also for other orders\), no purchasing document found/);
  assert.doesNotMatch(text,/Secret|margin|9876|98\.76|987\.65/);
  assert.match(orderFacts(order('SO-1',{signals:[{description:'Trail 29',qty:10,balance:null}]}),now),/progress unknown/);
});

test('the list has open orders only, the earliest first, and says when it is cut', () => {
  const text = listFacts([order('SO-3',{dueDate:'2027-02-01'}),order('SO-1'),order('SO-2',{filled:true}),order('SO-4',{stage:'quote'}),order('SO-5',{stage:'cancelled'})],now);
  assert.match(text,/Open orders: 2\nLate orders: 1\nQuotes waiting for an answer: 1/);
  assert.ok(text.indexOf('SO-1')<text.indexOf('SO-3'));
  assert.doesNotMatch(text,/SO-2|SO-4|SO-5/);
  const many = listFacts(Array.from({length:500},(_,i)=>order('SO-'+i)),now);
  assert.ok(many.length<=12000);
  assert.match(many,/Open orders: 500\nLate orders: 500[^]*Only the \d+ with the earliest due dates are listed/);
});
