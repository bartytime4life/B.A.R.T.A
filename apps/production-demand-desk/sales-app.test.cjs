// What the Sales app relies on when it books an order here: the request it sends, and the answers
// it recognizes. Its side is lib/demand.mjs in bartytime4life/Sales. Change both together.
const test=require("node:test");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const Ops=require("./core/operations.js");
const {records}=require("./outbox.cjs");
const start=require("./server.cjs");
const product=name=>({name,unit:"unit",stocked:true,strategy:"MTO",approved:true,forecast:[0,0,0,0]});
const config={name:"Workshop",profile:"manufacture",currency:"USD",observed:4,threshold:1.5,weekStart:"2027-01-04",timeZone:"America/Chicago",
  budget:1e7,rate:6000,horizon:4,capacity:{Shop:10000},products:["Kit","Stand"].map(product),
  items:["Kit","Stand"].map(name=>({name,lead:0,minutes:10,center:"Shop",parts:{}}))};
const key="78080cec-c503-4c45-8b2e-bc9db510eff9",order="SO-1001-78080cec";
const line=(n,item,more)=>({source:"Sales",id:key+"-"+n,item,qty:3,price:12345,date:"2027-01-20",orderReference:order,
  customer:"CUS-0001",shipTo:"1 Test Lane",...more});
const booked=(...lines)=>lines.reduce((d,l)=>Ops.change(d,{...l,type:"sale"}),Ops.create(config));
const buyer=(n,more)=>({type:"saleBuyer",source:"Sales",id:key+"-"+n,customer:"CUS-0001",shipTo:"9 New Road",...more});

test("the register endpoint gives Sales the answers it recognizes",async t=>{
  const server=start(":memory:",0,"test-only");
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin="http://127.0.0.1:"+server.address().port;
  const post=async(url,body)=>{
    const r=await fetch(origin+"/api/"+url,{method:"POST",headers:{origin,"Content-Type":"application/json",Authorization:"Bearer test-only"},body:JSON.stringify(body)});
    return [r.status,await r.json()];
  };
  const send=(action,id="shop")=>post("pos",{id,action});
  assert.equal((await post("desks",{id:"shop",version:0,action:{type:"create",config}}))[0],200);
  const {weekStart,timeZone,...undated}=config;
  assert.equal((await post("desks",{id:"undated",version:0,action:{type:"create",config:undated}}))[0],200);
  assert.deepEqual(await send(line(1,"Kit")),[200,{version:2}]);
  assert.deepEqual(await send(line(1,"Kit")),[200,{duplicate:true}]);
  assert.deepEqual(await send(line(1,"Kit",{qty:4})),[400,"Conflicting sale ID"]);
  assert.deepEqual(await send(line(2,"Kitt")),[400,"Sale must match a finished product"]);
  assert.deepEqual(await send(line(2,"Stand",{date:"2027-06-01"})),[400,"Expected an integer from 1 to 4"]);
  assert.deepEqual(await send(line(2,"Stand",{date:"2026-12-01"})),[400,"Expected an integer from 1 to 1000000000"]);
  assert.deepEqual(await send(line(1,"Kit"),"undated"),[400,"Set a planning Monday before using dates."]);
  assert.equal((await send(line(1,"Kit"),"missing"))[0],404);
  assert.deepEqual(await send(line(2,"Stand")),[200,{version:3}]);
});
test("an order from Sales is published with what the other apps match it by",()=>{
  const list=records(booked(line(1,"Kit"),line(2,"Stand"))).map(r=>r.record);
  assert.deepEqual(list.map(r=>[r.description,r.qty,r.price,r.currency,r.due_date,r.customer,r.ship_to,r.order_reference]),
    ["Kit","Stand"].map(name=>[name,3,12345,"USD","2027-01-20","CUS-0001","1 Test Lane",order]));
});
test("a Sales order shows its order number and keeps its reference",()=>{
  let d=booked(line(1,"Kit"),line(2,"Stand"));
  assert.deepEqual(d.sales.map(Ops.receiptName),["SO-1001 line 1","SO-1001 line 2"]);
  assert.throws(()=>Ops.change(d,buyer(1,{orderReference:"PO 7"})),/Keep the customer order SO-1001-78080cec/);
  assert.throws(()=>Ops.change(d,buyer(1,{orderReference:""})),/Keep the customer order/);
  d=Ops.change(d,buyer(2));
  assert.deepEqual(d.sales.map(s=>[s.shipTo,s.orderReference]),[["9 New Road",order],["9 New Road",order]]);
  // A channel someone happened to name Sales, and any other register, keep their own receipt numbers.
  for(const more of [{source:"Sales",id:"r1",orderReference:"PO 7"},{source:"Store",id:"r-2",orderReference:order}])
    assert.equal(Ops.receiptName({...line(1,"Kit"),...more}),more.id);
});
test("a new address or customer reaches every open line of the order and nothing else",()=>{
  const store=(id,more)=>line(1,"Kit",{source:"Store",id,orderReference:"PO 7",...more});
  let d=booked(store("a"),store("b"),store("other order",{orderReference:"PO 8"}),store("other customer",{customer:"CUS-0002"}),store("gone"));
  d=Ops.change(d,{type:"adjust",item:"Kit",qty:3,location:"Main",direction:"in",reason:"Made"});
  d=Ops.change(d,{type:"fill",source:"Store",id:"gone",qty:3,location:"Main"});
  const edit=more=>Ops.change(d,{type:"saleBuyer",source:"Store",id:"b",customer:"CUS-0003",shipTo:"9 New Road",orderReference:"PO 7",...more});
  const seen=d=>d.sales.map(s=>[s.customer,s.shipTo].join(" · "));
  const old="CUS-0001 · 1 Test Lane",now="CUS-0003 · 9 New Road";
  assert.deepEqual(seen(edit()),[now,now,old,"CUS-0002 · 1 Test Lane",old]);
  // Moving one sale to another order leaves the rest of its old order alone.
  assert.deepEqual(seen(edit({orderReference:"PO 9"})),[old,now,old,"CUS-0002 · 1 Test Lane",old]);
});
