const test=require("node:test");
const assert=require("node:assert/strict");
const plan=require("./core/plan.js");
const Ops=require("./core/operations.js");
const machine={center:"Mill",lead:0,minutes:10};
const a={name:"A",...machine}, b={name:"B",...machine};
const product=(name,qty)=>({name,strategy:"MTO",orders:[qty,0,0],forecast:[0,0,0]});
const factory={capacity:{Mill:60},items:[a,b],products:[product("A",6),product("B",3)]};
const run=(calendar={},data={})=>plan({...factory,calendars:[{center:"Mill",...calendar}],...data});
const shifts=[{name:"Day",minutes:40,overtime:20},{name:"Evening",minutes:30}];
const timed={name:"Day",day:1,start:"08:00",end:"10:00"};
test("clock windows merge breaks, keep units whole and charge setup once",()=>{
  const x=run({shifts:[timed],intervals:[
    {shift:"Day",week:0,start:"08:35",end:"09:00"},
    {shift:"Day",week:1,start:"08:45",end:"09:10"}]},
    {items:[{...a,setup:5},b],products:[product("A",9),product("B",0)]});
  const first=x.loads[0].shifts[0];
  assert.equal(first.downtime,35);
  assert.deepEqual(first.runs.map(r=>[r.start,r.processingStart,r.end,r.qty]),[[480,485,515,3],[550,550,600,5]]);
  assert.equal(x.loads[1].shifts[0].downtime,25);
});
test("overnight windows, overtime and weekly overlap checks",()=>{
  const night={name:"Night",day:7,start:"23:40",end:"00:30",overtime:20};
  const x=run({shifts:[night],intervals:[{shift:"Night",week:0,start:"23:50",end:"00:10"}]});
  assert.equal(x.loads[0].overtime,20);
  assert.deepEqual(x.loads[0].shifts[0].runs.map(r=>[r.start,r.end]),[[10060,10070],[10090,10110],[10110,10130]]);
  assert.throws(()=>run({shifts:[night,{...timed,start:"00:40"}]}),/Overlapping/);
  assert.throws(()=>run({shifts:[timed],intervals:[{shift:"Day",week:1,start:"07:55",end:"08:05"}]}),/inside/);
});
test("pinned clock time leaves room on both sides and reports downtime collisions",()=>{
  const pin={...lock,at:"08:30"};
  const x=run({shifts:[timed]},{locks:[pin]});
  assert.deepEqual(x.loads[0].shifts[0].runs.map(r=>[r.name,r.start,r.end]),[["A",480,510],["B",510,540],["A",540,570]]);
  const y=run({shifts:[timed],intervals:[{shift:"Day",week:1,start:"08:45",end:"08:55"}]},{locks:[pin]});
  assert.match(y.conflicts[0].reason,/10 min/);
});
test("same-week assembly waits for its component across centers",()=>{
  const x=run({shifts:[timed]},{capacity:{Mill:120,Prep:900},items:[{...a,parts:{Sub:1}},b,
    {...machine,name:"Sub",center:"Prep",minutes:90}],products:[product("A",6),product("B",0)]});
  assert.equal(x.loads.find(l=>l.center==="Mill").shifts[0].runs[0].start,540);
});
const lock={id:"PO-1",item:"B",center:"Mill",start:1,finish:1,shift:"Day",qty:3};
const builds=(result,item)=>result.rows.filter(r=>r.name===item&&r.net).map(r=>[r.week,r.net]);
test("regular shifts first, overtime, downtime and full closures",()=>{
  const x=run({shifts});
  assert.deepEqual(x.loads[0].shifts.map(s=>[s.used,s.overtimeUsed]),[[60,20],[30,0]]);
  assert.equal(x.loads.length,1);
  const y=run({shifts,exceptions:[{week:1,shift:"Day",downtime:20,overtime:0},{week:1,shift:"Evening",downtime:30}]});
  assert.deepEqual(y.loads.map(l=>[l.week,l.minutes,l.limit]),[[1,20,20],[2,70,90]]);
  assert.equal(y.loads[1].overtime,0);
  const z=run({shifts,exceptions:shifts.map(s=>({week:1,shift:s.name,downtime:90}))});
  assert.equal(z.loads[0].week,2);
  assert.equal(z.allocations[0].status,"Late");
});
test("directional changeover, setup on each run and no phantom costs on retry",()=>{
  const x=run({shifts:[{name:"Day",minutes:100}],changeover:25,transitions:[{from:"A",to:"B",minutes:10}]},
    {items:[{...a,setup:5},{...b,setup:5}]});
  assert.deepEqual(x.loads.map(l=>[l.minutes,l.setup,l.change]),[[100,10,10],[15,5,0]]);
  assert.deepEqual(builds(x,"B"),[[1,2],[2,1]]);
  const y=run({shifts:[{name:"Day",minutes:100}],changeover:25,transitions:[{from:"A",to:"B",minutes:10}]},{locks:[lock]});
  assert.equal(y.loads[0].change,25);
  assert.equal(y.loads[0].shifts[0].runs[0].lock,lock.id);
  assert.deepEqual(builds(y,"A"),[[1,4],[2,2]]);
});
test("a lock survives a closure and material shortage without duplicate production",()=>{
  const x=run({shifts,exceptions:[{week:1,shift:"Day",downtime:60}]},{
    items:[a,{...b,parts:{Raw:2}},{name:"Raw",lead:2,stock:2}],policy:{supply:"firm"},locks:[lock]});
  assert.deepEqual(builds(x,"B"),[[1,3]]);
  assert.equal(x.loads[0].overload,30);
  assert.equal(x.conflicts.length,2);
  assert.match(x.conflicts[1].reason,/Short 4/);
  assert.equal(x.rows.find(r=>r.name==="Raw").qty,6);
  assert.deepEqual(builds(x,"A"),[[1,3],[2,3]]);
});
test("fixed production for subassemblies is usable once at completion",()=>{
  const x=run({shifts},{items:[{...a,parts:{Sub:1}},b,{name:"Sub",...machine,lead:1}],
    products:[{...product("A",0),orders:[0,4,0]},product("B",0)],
    locks:[{...lock,item:"Sub",finish:2}]});
  assert.equal(x.rows.find(r=>r.name==="Sub"&&r.week===2).qty,4);
  assert.deepEqual(builds(x,"Sub"),[[2,4]]);
  assert.equal(x.loads[0].minutes,40);
});
test("desk lock persistence, unlock, labor and invalid edits",()=>{
  const config={...factory,horizon:3,products:factory.products.map(p=>({...p,forecast:p.orders,strategy:"MTS",unit:"piece",approved:false,stocked:true})),
    name:"Example",profile:"manufacture",rate:6000,overtimeRate:9000,currency:"USD",budget:0,threshold:2,observed:3,calendars:[{center:"Mill",shifts}]};
  let d=Ops.create(config);
  d=Ops.change(d,{...lock,type:"lock"});
  const x=Ops.analyze(JSON.parse(JSON.stringify(d)));
  assert.equal(x.overtimeMinutes,20);
  assert.equal(x.labor,10000);
  assert.throws(()=>Ops.change(d,{...lock,type:"lock"}),/unique/);
  assert.throws(()=>Ops.change(d,{type:"config",config:{...config,calendars:[]}}),/Unlock/);
  assert.throws(()=>Ops.change(d,{type:"config",config:{...config,items:[a,{...b,lead:1}]}}),/Unlock/);
  assert.equal(Ops.change(d,{type:"unlock",id:lock.id}).locks.length,0);
  assert.throws(()=>run({shifts:[...shifts,shifts[0]]}),/unique/);
  assert.throws(()=>run({shifts,exceptions:[{week:4,shift:"Day"}]}),/horizon/);
});
test("late lock is kept with visible backlog even if demand or priority changes",()=>{
  const x=run({shifts},{locks:[{...lock,start:3,finish:3}]});
  assert.equal(x.rows.find(r=>r.name==="B"&&r.week===1).end,-3);
  assert.deepEqual(builds(x,"B"),[[3,3]]);
  assert.equal(x.rows.find(r=>r.name==="B"&&r.week===3).end,0);
  const y=run({shifts},{products:[product("A",0),product("B",0)],locks:[lock]});
  assert.deepEqual(builds(y,"B"),[[1,3]]);
  const z=run({shifts},{products:[product("A",0),{...product("B",3),orders:[3,0,3]}],locks:[{...lock,start:3,finish:3}]});
  assert.deepEqual(builds(z,"B"),[[1,3],[3,3]]);
});
