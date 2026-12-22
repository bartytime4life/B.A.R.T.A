const test=require("node:test");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const Ops=require("./core/operations.js");
const start=require("./server.cjs");
const config={name:"Sales",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  strategy:"MTO",approved:false,budget:1e6,rate:6000,forecast:[0,0,0,0],capacity:{Shop:1000},
  items:[{name:"Kit",lead:0,minutes:10,center:"Shop",parts:{Part:2}},{name:"Part",lead:1,cost:100}]};
const key={source:"Shop",id:"r1"};
const sale={type:"sale",...key,item:"Kit",qty:10,week:3,price:2000};
const act=(d,type,args)=>Ops.change(d,{type,...key,reason:"Test",...args});
const booked=()=>Ops.change(Ops.create(config),sale);
const stocked=()=>[{type:"adjust",item:"Kit",qty:10,location:"Main",direction:"in",reason:"Made"},
  {type:"fill",...key,qty:6,location:"Main"}].reduce(Ops.change,booked());

test("cancelling open units lowers demand, proposals and revenue only",()=>{
  let d=act(stocked(),"cancelSale",{qty:3});
  let x=Ops.analyze(d);
  assert.equal(x.input.orders[2],1);
  assert.equal(x.revenue,14000);
  assert.equal(x.stats[0].filled[2],6);
  assert.equal(Ops.balance(d,"Kit"),4);
  assert.throws(()=>act(d,"cancelSale",{qty:2}));
  assert.throws(()=>Ops.change(d,{type:"fill",...key,qty:2,location:"Main"}));
  d=act(d,"cancelSale",{qty:1});
  assert.throws(()=>act(d,"cancelSale",{qty:1}),/Record a return/);
  assert.throws(()=>Ops.change(d,{type:"fill",...key,qty:1,location:"Main"}),/No open units/);
  x=Ops.analyze(act(booked(),"cancelSale",{qty:10}));
  assert.deepEqual([x.revenue,x.margin,x.proposals,x.signals[0].downstream[2]],[0,0,0,0]);
});
test("returns restock and either refund or reopen demand",()=>{
  const refund=act(stocked(),"returnSale",{qty:2,refund:true,location:"Main"});
  assert.equal(Ops.balance(refund,"Kit"),6);
  assert.equal(Ops.analyze(refund).input.orders[2],4);
  assert.equal(Ops.analyze(refund).revenue,16000);
  const reopen=act(stocked(),"returnSale",{qty:2,refund:false,location:"Main"});
  assert.equal(Ops.balance(reopen,"Kit"),6);
  assert.equal(Ops.analyze(reopen).input.orders[2],6);
  assert.equal(Ops.analyze(reopen).revenue,20000);
  assert.throws(()=>act(stocked(),"returnSale",{qty:7,refund:true,location:"Main"}));
  assert.throws(()=>act(stocked(),"returnSale",{qty:1,refund:true,location:"Nowhere"}),/location/);
  assert.throws(()=>act(stocked(),"returnSale",{qty:1,location:"Main"}),/refunded/);
  assert.throws(()=>act(booked(),"returnSale",{qty:1,refund:true,location:"Main"}),/No fulfilled/);
  let service=Ops.create({...config,stocked:false});
  service=[sale,{type:"fill",...key,qty:5}].reduce(Ops.change,service);
  assert.equal(act(service,"returnSale",{qty:5,refund:false}).moves.length,0);
});
test("corrections keep fulfilled units, history and receipt matching",()=>{
  const fix={item:"Kit",week:3,qty:10,price:2000};
  let d=act(stocked(),"correctSale",{...fix,qty:8,week:4,price:1500});
  const x=Ops.analyze(d);
  assert.deepEqual(x.stats[0].sold,[0,0,0,8]);
  assert.equal(x.revenue,12000);
  assert.equal(x.input.orders[3],2);
  assert.throws(()=>act(d,"correctSale",{...fix,qty:5}));
  assert.throws(()=>act(d,"correctSale",{...fix,qty:8,week:4,price:1500}),/at least one/);
  assert.throws(()=>act(d,"correctSale",{...fix,week:5}));
  assert.throws(()=>act(d,"correctSale",{...fix,item:"Part"}),/finished product/);
  assert.equal(Ops.change(d,sale),d);
  assert.throws(()=>Ops.change(d,{...sale,qty:8,week:4,price:1500}),/Conflicting/);
  d=act(act(d,"cancelSale",{qty:2}),"correctSale",{...fix,qty:9});
  assert.equal(Ops.saleUnits(d.sales[0]),9);
  assert.equal(Ops.change(d,sale),d);
  assert.deepEqual(d.sales[0].changes.map(e=>e.type),["correctSale","cancelSale","correctSale"]);
  assert.throws(()=>act(booked(),"cancelSale",{qty:1,reason:""}));
  const two=structuredClone(Ops.normalize(config));
  two.items.push({...two.items[0],name:"Plus"});two.products.push({...two.products[0],name:"Plus"});
  const plus={...fix,item:"Plus"};
  const next=Ops.change(booked(),{type:"config",config:two});
  assert.equal(Ops.analyze(act(next,"correctSale",plus)).stats[1].sold[2],10);
  assert.throws(()=>act(Ops.change(stocked(),{type:"config",config:two}),"correctSale",plus),/Return the fulfilled/);
});
test("a resent receipt matches after its original week leaves the horizon",()=>{
  let d=act(booked(),"correctSale",{item:"Kit",week:2,qty:10,price:2000});
  d=Ops.change(d,{type:"config",config:{...Ops.resize(d.config,2)}});
  assert.equal(Ops.change(d,sale),d);
  assert.throws(()=>Ops.change(d,{...sale,id:"new"}),/1 to 2/);
  assert.throws(()=>Ops.change(d,{...sale,id:"new",week:1,item:"Part"}),/finished product/);
});
test("a fully cancelled sale can be corrected without reopening demand",()=>{
  const fix={item:"Kit",week:4,qty:0,price:2000};
  const d=act(act(booked(),"cancelSale",{qty:10}),"correctSale",fix);
  assert.equal(d.sales[0].week,4);
  assert.equal(Ops.saleUnits(d.sales[0]),0);
  assert.equal(Ops.analyze(d).revenue,0);
  assert.throws(()=>act(booked(),"correctSale",fix));
});
test("the POS endpoint can only book, and a resent receipt stays a duplicate",async t=>{
  const server=start(":memory:",0,"test-only");
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin="http://127.0.0.1:"+server.address().port;
  const post=(url,action,version)=>fetch(origin+"/api/"+url,{method:"POST",
    headers:{origin,"Content-Type":"application/json",Authorization:"Bearer test-only"},body:JSON.stringify({id:"demo",version,action})});
  const cancel={type:"cancelSale",...key,qty:4,reason:"Changed mind"};
  assert.equal((await post("desks",{type:"create",config},0)).status,200);
  assert.equal((await post("pos",sale)).status,200);
  assert.equal((await post("pos",cancel)).status,400);
  assert.equal((await post("desks",cancel,2)).status,200);
  assert.equal((await (await post("pos",sale)).json()).duplicate,true);
  const [r]=await (await fetch(origin+"/api/desks")).json();
  assert.equal(Ops.analyze(r.data).input.orders[2],6);
});
