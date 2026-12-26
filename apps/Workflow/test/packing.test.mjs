import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePacking, packingPanel, unitsToPlan } from '../public/packing.js';

const sale = { status:'confirmed', qty:30, dispatch:{ remaining:18 } };
test('use reconciled units only, never fall back to order quantity', () => {
  assert.equal(unitsToPlan(sale), 18);
  for (const remaining of [null, undefined, -1, 31, 0, 1.5, '18']) {
    assert.equal(unitsToPlan({...sale, dispatch:{remaining}}), null);
  }
  assert.equal(packingPanel({...sale, status:'fulfilled'}), '');
  assert.doesNotMatch(packingPanel({...sale, dispatch:null}), /input/);
});
test('only price plans covering the entire gap, without combining alternatives', () => {
  const check = (...values) => comparePacking(18, values.map(String));
  assert.deepEqual(check(10,7,1,9,500).best.map(p => p.name), ['Outside help']);
  assert.equal(check(10,5,10,4,20).short, 3);
  assert.equal(check(10,5,10,4,20).best.length, 0);
  assert.equal(check(10,8,40,9,40).best.length, 2);
  assert.equal(check(20,8,40,9,40).best[0].name, 'Regular hours');
  assert.equal(check(10,8,0,9,40).best[0].cost, 0);
});
test('blank and malformed values cannot create a free option', () => {
  for (const v of ['', '-1', '1.2', '1e3', '1000000000', '<b>']) {
    assert.equal(comparePacking(18, ['10','8',v,'1','1']), null);
  }
  assert.equal(comparePacking(null, Array(5).fill('0')), null);
});
