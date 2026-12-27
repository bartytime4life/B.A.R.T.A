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

import { maintenanceNotes, shiftImpact } from '../public/packing.js';
const priced = lines.map((l, i) => ({ ...l, cost:i ? 30 : 10, available:l.left }));
const day = '2026-12-30';

test('priority moves costs and lost time changes the same scenario', () => {
  assert.equal(shiftImpact(100, 0, day, priced).exposure, 140n);
  assert.equal(shiftImpact(100, 0, day, priced, 'later').exposure, 210n);
  assert.equal(shiftImpact(100, 20, day, priced, 'later').exposure, 260n);
  assert.equal(shiftImpact(100, 20, day, [{...priced[0],available:12}, priced[1]], 'later').exposure, 240n);
});
test('only short due lines count, including material holds and past due work', () => {
  const held = priced.map(l => ({...l, available:0}));
  const plan = shiftImpact(100, 20, '2026-12-29', held);
  assert.equal(plan.free, 80);
  assert.equal(plan.dueShort, 1);
  assert.equal(plan.exposure, 240n);
  assert.equal(shiftImpact(100, 100, day, priced).exposure, 420n);
  assert.equal(shiftImpact(100, 100, '2026-12-31', priced).dueShort, 2);
  assert.equal(shiftImpact(100, 100, '2026-12-28', priced).exposure, 0n);
  assert.equal(shiftImpact(100, 100, day, lines).exposure, null);
  assert.equal(shiftImpact(100, 100, day, [{...priced[0],due:null}]).exposure, null);
  assert.equal(shiftImpact(100, 100, day, [{...priced[0],cost:0}]).exposure, 0n);
});
test('invalid scenarios and over-allocation are rejected', () => {
  for (const d of [101, -1, null, 0.5]) assert.equal(shiftImpact(100, d, day, priced),null);
  for (const available of [19, -1, 1.5, NaN]) assert.equal(shiftImpact(100, 0, day, [{...priced[0],available}]),null);
  assert.equal(shiftImpact(100, 0, '2026-02-30', priced), null);
  assert.equal(shiftImpact(1441, 0, day, priced), null);
  assert.equal(shiftImpact(100, 0, day, [{...priced[0],cost:-1}]), null);
});
test('material and time gaps partition the shortfall at every outage length', () => {
  for (let down=0; down<=100; down++) for (const first of ['', 'later']) {
    const plan = shiftImpact(100, down, day, [{...priced[0],available:9},priced[1]], first);
    assert.equal(plan.rows.reduce((t,r) => t+r.units*r.rate, down+plan.free), 100);
    for (const r of plan.rows) {
      assert.ok(r.timeGap>=0 && r.units<=r.available);
      assert.equal(r.units+r.timeGap+r.materialGap, r.left);
    }
  }
});
test('maintenance handoffs are evidence only and closed tasks stay out', () => {
  const task = {state:'open', refs:['WO-0001'], detail:'Maintenance / Sam / desk • HP-01 | 35 minutes down'};
  assert.deepEqual(maintenanceNotes([task, {...task,state:'done'}, {...task,refs:['MRQ-0001']}, {...task,detail:'Other'}]),[task]);
});
