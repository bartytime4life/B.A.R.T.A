const test=require("node:test");
const assert=require("node:assert/strict");
const Ops=require("./core/operations.js");
const base={name:"Weeks",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:6,threshold:1.5,
  strategy:"MTO",approved:false,budget:1e6,rate:6000,weekStart:"2026-11-30",timeZone:"America/Chicago",
  forecast:[0,0,0,0,0,0],capacity:{Shop:100},
  items:[{name:"Kit",lead:1,minutes:10,center:"Shop",parts:{Part:1}},{name:"Part",lead:1,cost:100}]};
const sale=(week,qty,id="s"+week)=>({type:"sale",source:"Shop",id,item:"Kit",qty,week,price:2000});
const stock=(item,qty)=>({type:"adjust",item,qty,direction:"in",location:"Main",reason:"Count"});
const lock=(id,start,qty)=>({type:"lock",id,item:"Kit",qty,start,shift:"Standard"});
const play=(...actions)=>actions.reduce(Ops.change,Ops.create(base));
const week=n=>({type:"week",week:n});
const net=(x,name)=>x.result.rows.filter(r=>r.name===name&&r.net).map(r=>[r.release,r.week,r.net]);

test("new work and purchases never start before the current week",()=>{
  let d=play(sale(4,20));
  assert.deepEqual(net(Ops.analyze(d),"Kit"),[[2,3,10],[3,4,10]]);
  d=Ops.change(d,week(3));
  const x=Ops.analyze(d);
  // Parts bought in W3 arrive in W4, so the first build finishes in W5.
  assert.deepEqual(net(x,"Part"),[[3,4,10],[4,5,10]]);
  assert.deepEqual(net(x,"Kit"),[[4,5,10],[5,6,10]]);
  assert.ok(x.result.allocations.every(a=>a.due===4&&a.status==="Late"));
  assert.ok(x.result.loads.every(l=>l.week>=3));
  assert.deepEqual(Ops.analyze(Ops.change(d,week(1))).result,Ops.analyze(play(sale(4,20))).result);
});
test("past orders stay due, past forecast lapses and stock is available now",()=>{
  const config={...base,strategy:"MTS",forecast:[5,5,0,0,5,0]};
  let d=[stock("Part",50),sale(2,3)].reduce(Ops.change,Ops.create(config));
  d=Ops.change(d,week(4));
  const x=Ops.analyze(d);
  assert.deepEqual(x.stats[0].input.forecast,[0,0,0,0,5,0]);
  assert.deepEqual(d.config.products[0].forecast,config.forecast);
  assert.deepEqual(net(x,"Kit"),[[4,5,8]]);
  assert.deepEqual(net(x,"Part"),[]);
  assert.deepEqual(x.result.allocations.map(a=>[a.due,a.finish,a.qty,a.status]).sort(),[[2,5,3,"Late"],[5,5,5,"On time"]]);
});
test("an overdue purchase is expected in the current week, not in the past",()=>{
  const x=Ops.analyze(play(sale(6,5),{type:"supplier",name:"West"},
    {type:"purchase",supplier:"West",item:"Part",qty:5,placed:1,arrival:"2026-12-09T09:00",price:100},week(4)));
  const part=x.input.items[1];
  assert.deepEqual(part.receipts,{4:5});
  assert.deepEqual(part.arrivals,[]);
  assert.deepEqual(net(x,"Part"),[]);
  assert.deepEqual(net(x,"Kit"),[[5,6,5]]);
});
test("finished locks must be closed and started locks do not draw parts again",()=>{
  const d=play(stock("Part",10),sale(4,10),lock("Run-1",2,4),lock("Run-2",3,6));
  assert.throws(()=>Ops.change(d,week(4)),/Run-1.*Week 4/);
  const next=Ops.change(Ops.change(d,{type:"unlock",id:"Run-1"}),week(4));
  for(const policy of [{},{rule:"review"}]){
    const x=Ops.analyze({...next,config:{...next.config,policy}});
    assert.equal(x.result.rows.filter(r=>r.name==="Part").reduce((n,r)=>n+r.qty,0),4,JSON.stringify(policy));
  }
  assert.deepEqual(Ops.analyze(next).result.conflicts,[]);
});
test("current week must stay inside the horizon",()=>{
  const d=play(week(5));
  assert.throws(()=>Ops.change(d,week(7)));
  assert.throws(()=>Ops.change(d,week(0)));
  assert.throws(()=>Ops.change(d,{type:"config",config:Ops.resize(d.config,4)}));
  assert.equal(Ops.analyze(Ops.create(base)).input.currentWeek,1);
});
