import test from 'node:test';
import assert from 'node:assert/strict';
import {compareFit,fitDefaults,stressFit} from '../public/order-fit.js';
import {orderFitLab} from '../scripts/order-fit-lab.mjs';
import {twinAt} from '../public/twin.js';
import {validatePlan} from '../public/feasible.js';

test('independent two-site cost sheet and dock control',()=>{
  const input=Object.freeze(fitDefaults());
  const report=compareFit(input,'service');
  assert.equal(report.rows.length,12);
  assert.equal(report.pick,'Transfer + OT + rush');
  const r=report.rows[9];
  assert.deepEqual(r.orders.map(o=>o.finish),[336,1536,2016]);
  assert.equal(r.orders[2].moved,12);
  // 38 Salina, 12 Hutchinson. 10 surplus home frames. 296 premium minutes.
  const labor=38*28+12*30;
  const cost=50*270000+labor*165+296*65+12*35000+28*40000+250000;
  assert.equal(r.finance.total,cost);
  assert.equal(r.finance.margin,25000000-cost);
  assert.equal(r.finance.breakEven,310884);
  assert.equal(twinAt(r.snapshot,r.plan,2015).arrived,56);
  assert.equal(twinAt(r.snapshot,r.plan,2016).arrived,58);
  assert.equal(compareFit({...input,due:2015}).rows[9].reasons.length,1);
  assert.equal(compareFit({...input,due:2016}).rows[9].reasons.length,0);
  const later=compareFit(input);
  assert.equal(later.pick,'Later promise');
  assert.equal(later.rows[3].finance.margin,25000000-50*(270000+28*165)-250000);
  assert.equal(later.rows[1].original,26);
  assert.equal(compareFit(input,'cash').pick,'Half order');
  assert.ok(stressFit(input,r.name)[3].reasons.length);
  assert.deepEqual(report,compareFit(input,'service'));
});
test('refuse bad evidence, losses and impossible schedules',()=>{
  const x=fitDefaults();
  for(const units of [null,1.5,NaN,101]) assert.throws(()=>compareFit({...x,units}));
  assert.equal(compareFit({...x,price:1}).pick,'Decline');
  const blocked=compareFit({...x,down:1440,absent:1920});
  assert.equal(blocked.pick,null);
  assert.equal(blocked.rows[1].finance,null);
  const a=compareFit(x).rows[9];
  a.plan.jobs[0].steps[0].start=0;
  assert.throws(()=>validatePlan(a.snapshot,a.plan));
});
test('bounded sweep reconciles stock, labor, receipts and independent scenario state',()=>{
  for(let i=0;i<24;i++){
    const report=compareFit({...fitDefaults(),units:2+(i*23)%99,lane:i,supply:i*170,extra:i*10,cycle:10+i});
    for(const r of report.rows){
      const end=twinAt(r.snapshot,r.plan,3360);
      assert.equal(end.arrived+end.waiting,8+r.units);
      assert.equal(end.lotState.filter(l=>l.part==='Wheel').reduce((n,l)=>n+l.issued,0),2*end.arrived);
      assert.equal(r.minutes, r.plan.jobs.filter(j=>j.order==='Offer').reduce((n,j)=>n+j.qty*(8+(j.lane?22:10+i)),0));
      if(r.finance) assert.equal(r.finance.cash.reduce((n,v)=>n+v.cents,0),r.finance.margin);
      if(report.ranking.includes(r.name)) assert.ok(r.finance.margin>0 && !r.plan.unplanned && !r.plan.late);
    }
    report.rows[1].snapshot.orders[0].qty=9;
    assert.equal(report.rows[2].snapshot.orders[0].qty,4);
  }
});
test('offline artifact bundles reviewed code without external scripts',()=>{
  const html=orderFitLab();
  assert.doesNotMatch(html,/^import |<script[^>]*src=/m);
  assert.match(html,/validatePlan\(snapshot,plan\)/);
  assert.doesNotThrow(()=>new Function(html.split('<script type="module">')[1].split('</script>')[0]));
});
test('receipt repeats exactly, changing price refreshes results, blinded history retained',async()=>{
  const {fitReceipt}=await import('../public/order-fit.js');
  const x=fitDefaults();
  const r=fitReceipt(x,'service');
  assert.equal(JSON.stringify(r),JSON.stringify(fitReceipt(x,'service')));
  assert.equal(r.history.score.matched,23);
  assert.equal(r.history.score.scored[1].baseline,r.history.cases[0].actual);
  assert.equal(fitReceipt({...x,price:5001},'service').rows[9].finance.margin-r.rows[9].finance.margin,5000);
});
test('an early quote pays the premium on stock it displaces from Grove',()=>{
  const r=compareFit({...fitDefaults(),units:20,absent:0,due:1700,cycle:10}).rows[5];
  assert.deepEqual(r.reasons,[]);
  const displaced=r.plan.jobs.filter(j=>j.order==='Grove').flatMap(j=>j.draws)
    .filter(d=>d.lot==='ALT-1').reduce((n,d)=>n+d.qty,0);
  assert.equal(displaced,4);
  assert.equal(r.finance.costs.express,(8+20-18)*40000);
  assert.equal(r.finance.total,20*(270000+18*165)+250000+400000);
});
