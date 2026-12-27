import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoSnapshot } from '../lib/demo.mjs';
import { executiveRecords } from '../lib/executive.mjs';
import { executiveModel,executiveScene,execIndex,execReach,execSearch,execAnswer } from '../public/executive-model.js';
import { optimizeRecovery } from '../public/optimizer.js';
import { executiveCapabilities } from '../public/capabilities.js';
import { executiveDemo } from '../scripts/executive-demo.mjs';

const data={...executiveRecords(demoSnapshot(),{role:'manager'},true),
  site:'smoky-hill-demo',demo:true,tasks:[],feeds:[]};
test('all eight scenes keep the original sample and the payable balance isolated',()=>{
  const counts=[];
  for(let i=0;i<8;i++) {
    const ctx=executiveScene(i), model=executiveModel(data,ctx);
    counts.push([ctx.r.hold,ctx.r.plan.onTime]);
    assert.equal(model.facilities.length,3);
    assert.equal(model.alerts.filter(a=>a.id.startsWith('plan/')).length,1);
    assert.equal(data.finance.approvedOpenCents,16200);
  }
  assert.deepEqual(counts,[[32,32],[22,22],[8,8],...Array(5).fill([4,8])]);
  const x=optimizeRecovery(null,executiveScene(7).options);
  assert.deepEqual([x.baseline.onTime,x.best.onTime,x.best.cost,x.best.net],[4,14,54000,71000]);
  assert.throws(()=>executiveScene(-1));
  for(const change of [{site:'wrong'},{demo:false}])
    assert.throws(()=>executiveModel({...data,...change},executiveScene(0)),/mismatch/);
});
test('traverse actual references without cycling or inventing PO links',()=>{
  const {index}=executiveModel(data,executiveScene(3));
  assert.equal(execAnswer(index,"Who owns PO-4002?").id,"PO-4002");
  assert.equal(execAnswer(index,"PO-4002 DS-2002").status,"ABSTAIN");
  assert.equal(execAnswer(index,"profit?").status,"ABSTAIN");
  assert.equal(execSearch(index,'ds-2002')[0].id,'DS-2002');
  assert.ok(execReach(index,'PO-4002',3).some(p=>p.at(-1)==='SH-8001'));
  assert.equal(execReach(index,'missing').length,0);
  assert.ok(!index.edges.get('Plan/po/PO-51').has('PO-4002'));
  const paths=execReach(index,'Plan/person/E104',5);
  assert.ok(paths.length>0);
  assert.equal(new Set(paths.map(p=>p.at(-1))).size,paths.length);
  assert.throws(()=>execIndex([data.records[0],data.records[0]]),/Duplicate/);
});
test('no synthetic plan on an unconnected desk and no duplicate groups per reference',()=>{
  const model=executiveModel({...data,demo:false,feeds:[{id:'ledger',state:'missing'}],
    tasks:[1,2].map(id=>({id,refs:['DS-2002'],title:'Review',duty:'Production'}))},null);
  assert.equal(model.prediction,null);
  assert.deepEqual(model.facilities,[]);
  assert.equal(model.alerts.length,2);
  assert.equal(model.alerts.find(a=>a.title==='Review').refs.length,2);
});
test('self-contained exercise and directory',()=>{
  const page=executiveDemo();
  assert.equal(page,executiveDemo());
  assert.doesNotMatch(page,/<script [^>]*src=|<link /i);
  assert.equal(new Set(executiveCapabilities.map(x=>x.id)).size,15);
});
