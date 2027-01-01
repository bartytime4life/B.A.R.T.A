// A product bought to sell again: it is planned, bought and shipped without being built.
const test=require("node:test");
const assert=require("node:assert/strict");
const Ops=require("./core/operations.js");
const {records}=require("./outbox.cjs");
const config={name:"Shop",unit:"lamp",profile:"manufacture",currency:"USD",observed:4,threshold:1.5,budget:1e6,rate:3000,
  capacity:{Bench:2400},weekStart:"2027-01-04",timeZone:"America/Chicago",horizon:6,
  products:[{name:"Lamp",unit:"lamp",stocked:true,strategy:"MTS",approved:false,forecast:[0,0,0,0,0,0]},
    {name:"Bulb",unit:"each",stocked:true,strategy:"MTS",approved:false,forecast:[0,0,0,0,0,0]}],
  items:[{name:"Lamp",lead:1,minutes:18,center:"Bench",parts:{Shade:1}},{name:"Shade",lead:2,cost:425},
    {name:"Bulb",id:"BULB-60",lead:1,cost:100}]};
const make=(...actions)=>actions.reduce(Ops.change,Ops.create(config));
const sale=(id,qty,week=3)=>({type:"sale",source:"Shop",id,item:"Bulb",qty,week,price:300});
const bulbs=d=>Ops.analyze(d).result.rows.filter(r=>r.name==="Bulb"&&(r.qty||r.net)).map(r=>[r.week,r.qty,r.net,r.make]);
const inPurchasing=(d,stock=50)=>Ops.change(d,{type:"purchasing",shared:{items:{"BULB-60":{name:"Bulb",unit:"each",stock,held:0,orders:[]}}}});
const asks=d=>(d.usage??[]).map(u=>[u.reason,!!u.back,u.parts]);

test("a sale of a bought product plans a purchase, not a build",()=>{
  const d=make(sale("S1",5));
  assert.deepEqual(bulbs(d),[[3,5,5,false]]);
  const {allocations,loads}=Ops.analyze(d).result;
  assert.deepEqual(allocations.map(a=>[a.name,a.due,a.finish,a.qty,a.kind,a.status]),[["Bulb",3,3,5,"Order","On time"]]);
  assert.equal(loads.some(l=>l.minutes),false,"it uses no work center");
  // The purchase names the sale it is for.
  const shared=records(d);
  const need=shared.find(r=>r.type==="material_requirement").record;
  assert.deepEqual([need.item,need.qty,need.sources],["BULB-60",5,[shared.find(r=>r.type==="demand_signal").id]]);
  // Its own stock and its supplier's lead time count.
  const stocked=Ops.change(d,{type:"adjust",item:"Bulb",qty:4,direction:"in",location:"Main",reason:"Opening balance"});
  assert.deepEqual(bulbs(stocked),[[3,5,1,false]]);
  const late=Ops.analyze(make(sale("S2",5,1))).result.allocations[0];
  assert.deepEqual([late.status,late.finish,late.reason],["Late",2,"Bulb supplier lead time"]);
  assert.throws(()=>Ops.change(d,{type:"build",item:"Bulb",qty:1,location:"Main"}),/made item/);
  assert.throws(()=>Ops.create({...config,items:config.items.map(i=>i.name==="Bulb"?{...i,parts:{Shade:1}}:i)}),/Only made items can have parts/);
});

test("it ships from the desk's own stock when the desk keeps it",()=>{
  let d=make(sale("S1",5),{type:"adjust",item:"Bulb",qty:9,direction:"in",location:"Main",reason:"Opening balance"});
  d=Ops.change(d,{type:"shipment",automatic:true,shipment:{id:"SH-0001",status:"shipped",lines:[{line:1,demand_signal:d.sales[0].signal,item:"BULB-60",qty:5}]}});
  assert.deepEqual([Ops.balance(d,"Bulb"),d.sales[0].filled,d.usage],[4,5,undefined]);
});

test("stock kept in Purchasing Manager is asked for there, out and back",()=>{
  let d=inPurchasing(make(sale("S1",5),sale("S2",2)));
  assert.deepEqual(bulbs(d),[[3,7,0,false]],"Purchasing Manager's stock covers the sales");
  const [one,two]=d.sales.map(s=>s.signal);
  // Nothing is built, so no app is asked to find room in the plan for it.
  assert.deepEqual(records(d).filter(r=>r.type==="demand_signal").map(r=>r.record.builds),[undefined,undefined]);
  d=Ops.change(d,{type:"shipment",automatic:true,shipment:{id:"SH-0001",status:"shipped",lines:[{line:1,demand_signal:one,item:"BULB-60",qty:5}]}});
  d=Ops.change(d,{type:"fill",source:"Shop",id:"S2",qty:2,location:"Main"});
  assert.deepEqual(d.moves,[],"the desk moves no stock of its own");
  assert.deepEqual(asks(d),[["Shipped 5 Bulb · SH-0001",false,[{item:"Bulb",id:"BULB-60",qty:5}]],["Sold 2 Bulb · S2",false,[{item:"Bulb",id:"BULB-60",qty:2}]]]);
  assert.deepEqual(records(d).filter(r=>r.type==="stock_use").map(r=>[r.id,r.record.reason,r.record.lines]),
    [["SU-0001","Shipped 5 Bulb · SH-0001",[{item:"BULB-60",qty:5}]],["SU-0002","Sold 2 Bulb · S2",[{item:"BULB-60",qty:2}]]]);
  // Purchasing Manager took the first out. A return and a cancelled shipment ask for units back, which only a person can do there.
  d=Ops.change(d,{type:"purchasing",shared:d.shared,taken:["SU-0001"]});
  d=Ops.change(d,{type:"returnSale",source:"Shop",id:"S2",qty:1,refund:true,location:"Main",reason:"Wrong size"});
  d=Ops.change(d,{type:"shipment",shipment:{id:"SH-0001",status:"cancelled",lines:[]}});
  assert.deepEqual(asks(d).map(([reason,back,[p]])=>[reason,back,p.qty]),
    [["Sold 2 Bulb · S2",false,2],["Returned 1 Bulb · S2",true,1],["SH-0001 cancelled · 5 Bulb",true,5]]);
  assert.deepEqual(records(d).filter(r=>r.type==="stock_use").map(r=>r.id),["SU-0002"],"only units to take out are shared");
  assert.deepEqual(d.sales.map(s=>s.filled),[0,1]);
  assert.deepEqual(d.moves,[]);
  // Long names can't make a reason longer than Purchasing Manager reads.
  const long=Ops.change(d,{type:"sale",source:"Shop",id:"L".repeat(120),item:"Bulb",qty:1,week:3,price:300});
  const filled=Ops.change(long,{type:"fill",source:"Shop",id:"L".repeat(120),qty:1,location:"Main"});
  assert.ok(filled.usage.at(-1).reason.length>130&&filled.usage.every(u=>u.reason.length<=250));
});

test("each sale shares what one unit costs, made or bought",()=>{
  const d=make(sale("S1",5),{type:"sale",source:"Shop",id:"S2",item:"Lamp",qty:2,week:4,price:4000});
  // A lamp costs its $4.25 shade: the 18 minutes of work stay out, because payroll books the wages. A bulb costs what it is bought for.
  assert.deepEqual(records(d).filter(r=>r.type==="demand_signal").map(r=>[r.record.description,r.record.unit_cost]),[["Bulb",100],["Lamp",425]]);
});
