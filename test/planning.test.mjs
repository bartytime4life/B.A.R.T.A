import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {calculate,exportActions,validate,shift} from '../public/planning.mjs';
import {createServer} from '../server.mjs';
const demo=JSON.parse(await readFile(new URL('../demo.json',import.meta.url)));
test('firm orders consume same-week forecast, then explode shared components',()=>{
  const r=calculate(demo);
  assert.deepEqual(r.products.map(p=>p.build),[[35,50,30,35],[18,20,32,20]]);
  assert.deepEqual(r.materials[0].buckets.map(b=>b.demand),[88,120,92,90]);
});
test('baseline preserves backorders; suggested orders net separately',()=>{
  const r=calculate(demo);
  assert.deepEqual(r.materials[1].buckets.map(b=>b.baseline),[74,-46,-230,-160]);
  assert.deepEqual(r.actions.map(a=>[a.id,a.short,a.proposed,a.release]),[
    ['BRKT',46,100,'2027-01-04'],['STEEL',40,75,'2027-01-04'],['BRKT',130,200,'2027-01-11']]);
  assert.equal(r.materials[1].buckets[1].after,54);
});
test('uplift increases forecast but does not inflate firm orders',()=>{
  const r=calculate(demo,{uplift:10});
  assert.deepEqual(r.products[0].build,[39,50,33,39]);
});
test('late receipt pushes action inside lead time; no invented receipts',()=>{
  const r=calculate(demo,{delay:2});
  assert.deepEqual(r.materials[0].buckets.map(b=>b.receipt),[0,0,0,125]);
  assert.ok(r.actions.some(a=>a.pastDue&&a.action==='Expedite or resequence'));
});
test('safety-stock risk is not a stockout',()=>{
  const p=structuredClone(demo);p.materials[0].stock=105;
  const a=calculate(p).actions.find(a=>a.id==='STEEL'&&a.date==='2027-01-04');
  assert.equal(a.short,0);assert.equal(a.proposed,25);assert.equal(a.action,'Confirm buffer exception');
});
test('validation rejects missing and duplicate inputs, non-Monday dates and unknown BOM materials',()=>{
  for(const change of [
    p=>p.materials.push(p.materials[0]),p=>p.products[0].bom.UNKNOWN=1,
    p=>p.materials[0].receipt.pop(),p=>p.products[0].forecast[0]=-1,
    p=>p.start='2027-01-05',p=>p.start='2027-02-29',p=>p.materials[0].multiple=0]){
    const p=structuredClone(demo);change(p);assert.throws(()=>validate(p));
  }
  assert.throws(()=>calculate(demo,{delay:5}));assert.equal(shift('2027-01-04',-14),'2026-12-21');
});
test('CSV escapes quotes and spreadsheet formula prefixes and keeps buyer decision',()=>{
  const a={...calculate(demo).actions[0],supplier:' =1+2,"sample"',decision:'Resequence'};
  const csv=exportActions([a]);
  assert.ok(csv.includes("\"' =1+2,\"\"sample\"\"\""));
  assert.ok(csv.endsWith('"Resequence"\r\n'));
});
test('HTTP entry point serves the dashboard, assets and demo; rejects mutations and unknown routes',async()=>{
  const s=createServer();await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
  const root='http://127.0.0.1:'+s.address().port;
  try{
    const r=await fetch(root+'/');assert.match(await r.text(),/Buyer action queue/);
    assert.match(r.headers.get('content-security-policy'),/object-src 'none'/);
    for(const path of ['/app.mjs','/planning.mjs','/style.css'])assert.equal((await fetch(root+path)).status,200);
    assert.equal((await (await fetch(root+'/demo.json')).json()).weeks,4);
    assert.equal((await fetch(root+'/missing')).status,404);
    assert.equal((await fetch(root+'/',{method:'POST'})).status,405);
  }finally{await new Promise(resolve=>s.close(resolve));}
});
