import test from 'node:test';
import assert from 'node:assert/strict';
import {investmentCases} from '../public/investment.js';

const example={upfront:20000,benefit:14100,operating:2000,years:2,rateBps:1000};

test('cash flows are discounted at year end and simple payback uses whole years',()=>{
  const rows=investmentCases(example);
  assert.deepEqual(rows[1],{percent:100,annualNet:12100,npv:1000,paybackYear:2});
  assert.equal(rows[0].paybackYear,null);
  assert.equal(rows[2].annualNet,14920);
  assert.equal(investmentCases({...example,rateBps:0})[1].npv,4200);
});

test('half-cent discount ties round away from zero and negative annual net never recovers the purchase',()=>{
  const input={upfront:100,years:1,benefit:1,operating:0,rateBps:10000};
  assert.equal(investmentCases(input)[1].npv,-99);
  const loss=investmentCases({...input,operating:2})[1];
  assert.equal(loss.npv,-101);
  assert.equal(loss.paybackYear,null);
  assert.equal(investmentCases({...input,upfront:0})[1].paybackYear,0);
});

test('missing and out-of-range assumptions are rejected before calculation',()=>{
  for(const patch of [{upfront:null},{upfront:1e13},{benefit:undefined},{operating:-1},{operating:0.01},
      {years:0},{years:31},{years:1.5},{rateBps:10001},{rateBps:-1}])
    assert.throws(()=>investmentCases({...example,...patch}));
  for(const row of investmentCases({...example,benefit:1e12,years:30,rateBps:0}))
    assert.ok(Number.isSafeInteger(row.npv));
});
