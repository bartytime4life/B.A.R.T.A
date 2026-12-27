import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateWindow, windowLines } from '../public/packing.js';

const lines = [
  {id:'later', left:18, rate:5, due:'2026-12-30'},
  {id:'early', left:8, rate:10, due:'2026-12-29'}
];
test('one pool, whole units, explicit trade-off and no source mutation', () => {
  const snapshot = structuredClone(lines);
  const base = allocateWindow(100, lines);
  assert.deepEqual(base.rows.map(r => [r.id, r.units]), [['early',8],['later',4]]);
  const priority = allocateWindow(100, lines, 'later');
  assert.deepEqual(priority.rows.map(r => [r.id, r.units]), [['later',18],['early',1]]);
  assert.deepEqual(lines, snapshot);
  assert.deepEqual(allocateWindow(7, lines).rows.map(r => r.units), [0,1]);
});
test('minute conservation and stable results for every budget and priority', () => {
  for (const first of ['', 'early','later']) for (let n=0; n<=200; n++) {
    const plan = allocateWindow(n, lines, first);
    assert.deepEqual(plan, allocateWindow(n, [...lines].reverse(), first));
    assert.ok(plan.free >= 0);
    assert.equal(plan.rows.reduce((t,r) => t + r.units * r.rate, plan.free), n);
    for (const r of plan.rows) {
      assert.ok(Number.isInteger(r.units) && r.units >= 0 && r.short >= 0);
      assert.equal(r.units + r.short, r.left);
    }
  }
});
test('invalid inputs cannot produce a schedule', () => {
  for (const n of [null,-1,1.5,NaN,Infinity]) assert.equal(allocateWindow(n,lines), null);
  assert.equal(allocateWindow(15, lines, 'absent'), null);
  assert.equal(allocateWindow(15, [...lines, lines[0]]), null);
  assert.equal(allocateWindow(15, [{...lines[0], rate:0}]), null);
});
test('unverified lines remain visible and packed, cancelled or fulfilled lines take no time', () => {
  const sale = (id, remaining, status='confirmed') => ({id, status, qty:20, dispatch:{remaining}});
  const { ready, unknown } = windowLines([sale('A',12),sale('B',null),sale('C',0),sale('D',1,'fulfilled'),sale('E',2,'cancelled'),sale('F',21)]);
  assert.deepEqual(ready.map(r => r.id), ['A']);
  assert.deepEqual(unknown, ['B','F']);
});
