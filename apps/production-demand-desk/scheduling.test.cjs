const test=require("node:test");
const assert=require("node:assert/strict");
const plan=require("./core/plan.js");
const zero=[0,0,0,0];
const root=(name,parts={})=>({name,lead:0,minutes:1,center:"Line",parts});
const demand=(name,week,qty,priority=50)=>({name,priority,orders:zero.map((_,i)=>i+1===week?qty:0),forecast:zero,strategy:"MTO"});
function run(items,products,policy={},capacity={Line:10}){
  const x=plan({items,products,policy,capacity});
  assert.ok(x.loads.every(l=>l.minutes<=l.limit&&l.week>=1));
  assert.ok(x.rows.filter(r=>r.net).every(r=>r.release>=1));
  assert.ok(x.rows.filter(r=>!products.some(p=>p.name===r.name)).every(r=>r.end>=0));
  return x;
}
const builds=(x,name)=>x.rows.filter(r=>r.name===name&&r.net).map(r=>[r.week,r.net]);
test("same due date, ranked products, batch splitting and original dates",()=>{
  const items=[root("A"),root("B")], products=[demand("A",2,8,80),demand("B",2,6,1)];
  const x=run(items,products);
  assert.deepEqual(builds(x,"A"),[[1,4],[2,4]]);
  assert.deepEqual(builds(x,"B"),[[2,6]]);
  assert.equal(x.schedules[0].demand[1],8);
  assert.equal(x.allocations.find(a=>a.finish===1).status,"Early");
  assert.deepEqual(run(items,products),x);
});
test("priority and confirmed-order rules change access to a scarce slot",()=>{
  const items=[root("Forecast"),{...root("Order"),lead:1}];
  const products=[{...demand("Forecast",1,0,80),strategy:"MTS",forecast:[10,0,0,0]},demand("Order",2,10,1)];
  assert.deepEqual(builds(run(items,products),"Order"),[[3,10]]);
  for(const rule of ["priority","orders"]){
    const x=run(items,products,{rule});
    assert.deepEqual(builds(x,"Order"),[[2,10]]);
    assert.deepEqual(builds(x,"Forecast"),[[2,10]]);
    assert.equal(x.allocations.find(a=>a.status==="Late").due,1);
  }
  assert.throws(()=>run(items,[{...products[0],priority:101},products[1]]),/Priority/);
});
test("supplier lead, safety, timed receipts and no speculative supply in firm mode",()=>{
  const items=[{...root("Kit",{Bolt:2}),lead:1},{name:"Bolt",lead:2,stock:6,safety:2,receipts:{2:4}}];
  const products=[demand("Kit",2,9)];
  const x=run(items,products);
  assert.deepEqual(builds(x,"Kit"),[[2,2],[3,2],[4,5]]);
  assert.deepEqual(builds(x,"Bolt"),[[3,10]]);
  const firm=run(items,products,{supply:"firm"});
  assert.deepEqual(builds(firm,"Kit"),[[2,2],[3,2]]);
  assert.deepEqual(builds(firm,"Bolt"),[]);
  assert.equal(firm.allocations.find(a=>!a.finish).qty,5);
  assert.equal(firm.rows.filter(r=>r.name==="Kit").at(-1).end,-5);
});
test("multi-level work shares capacity and failed batches release all resources",()=>{
  const items=[root("A",{Sub:1,Missing:1}),root("B",{Sub:1}),{...root("Sub",{Raw:1}),lead:1},
    {name:"Raw",lead:0,stock:8},{name:"Missing",lead:8}];
  const x=run(items,[demand("A",2,8,1),demand("B",2,8)],{supply:"firm"});
  assert.deepEqual(builds(x,"A"),[]);
  assert.deepEqual(builds(x,"B"),[[2,8]]);
  assert.deepEqual(builds(x,"Sub"),[[2,8]]);
  assert.equal(x.loads[0].week,1);
  assert.equal(x.rows.find(r=>r.name==="Raw").qty,8);
  assert.equal(x.allocations.find(a=>a.name==="A").status,"Unscheduled");
});
test("ATO prepares components without final assembly, ETO stays held",()=>{
  const items=[root("A",{Part:2}),root("B",{Part:1}),{name:"Part",lead:1}];
  const x=run(items,[{...demand("A",3,0),forecast:[0,0,10,0],strategy:"ATO"},
    {...demand("B",3,10),strategy:"ETO",approved:false}]);
  assert.deepEqual(builds(x,"Part"),[[3,20]]);
  assert.deepEqual(x.loads,[]);
  assert.ok(x.schedules[1].hold);
});
test("zero capacity never creates phantom purchases or invalid releases",()=>{
  const x=run([root("A",{Part:1}),{name:"Part",lead:0}],[demand("A",2,50)],{},{Line:0});
  assert.equal(x.allocations[0].qty,50);
  assert.equal(x.allocations[0].finish,null);
  assert.deepEqual(builds(x,"Part"),[]);
});
test("move flexible work earlier to keep a receipt-constrained product on time",()=>{
  const items=[root("A"),root("B",{Part:1}),{name:"Part",lead:3,receipts:{2:10}}];
  const x=run(items,[demand("A",2,10,1),demand("B",2,10,90)],{supply:"firm"});
  assert.deepEqual(builds(x,"A"),[[1,10]]);
  assert.deepEqual(builds(x,"B"),[[2,10]]);
  assert.deepEqual(builds(x,"Part"),[]);
});
