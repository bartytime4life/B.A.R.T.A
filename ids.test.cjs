const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {once}=require("node:events");
const {DatabaseSync}=require("node:sqlite");
const Ops=require("./core/operations.js");
const deskClock=require("./core/time.js");
const start=require("./server.cjs");
const spec=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","ids.json"),"utf8"));
const statuses=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","statuses.json"),"utf8")).records;
const config={name:"IDs",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  weekStart:"2026-03-02",timeZone:"America/Chicago",
  strategy:"MTO",approved:false,budget:1e6,rate:6000,forecast:[0,0,0,5],capacity:{Shop:1000},
  items:[{name:"Kit",lead:0,minutes:10,center:"Shop",parts:{"Hex bolt":2}},{name:"Hex bolt",lead:1,cost:100}]};
const sale=(id,args)=>({type:"sale",source:"Shop",id,item:"Kit",qty:10,week:3,price:2000,...args});
const make=(...actions)=>actions.reduce(Ops.change,Ops.create(config));
const needs=d=>d.requirements.map(m=>[m.id,m.week,m.qty,m.status]);
// What an older version saved: the same desk with none of the new fields.
function older(d){
  const {counters,forecastSignals,requirements,...old}=structuredClone(d);
  for(const i of old.config.items)delete i.id;
  for(const s of old.sales)delete s.signal;
  return old;
}

test("items, demand and requirements get IDs in the shared format",()=>{
  const d=make(sale("a"),sale("b",{week:4}));
  assert.deepEqual(d.config.items.map(i=>i.id),["KIT","HEX-BOLT"]);
  assert.deepEqual(d.forecastSignals,[{id:"DS-0001",item:"Kit",week:4}]);
  assert.deepEqual(d.sales.map(s=>s.signal),["DS-0002","DS-0003"]);
  assert.deepEqual(needs(d),[["MR-0001",3,20,"open"],["MR-0002",4,20,"open"]]);
  for(const id of [...d.sales.map(s=>s.signal),...d.requirements.map(m=>m.id)])assert.match(id,new RegExp(spec.pattern));
  for(const i of d.config.items)assert.match(i.id,new RegExp(spec.other_formats.item.pattern));
});
test("item IDs are unique, editable and survive a settings save without them",()=>{
  const names=["Très long nom de pièce détachée","Très long nom de pièce détachée 2","车轮","轮胎"];
  const c={...config,items:[{...config.items[0],parts:Object.fromEntries(names.map(n=>[n,1]))},...names.map(name=>({name,lead:1,cost:1}))]};
  let d=Ops.create(c);
  const ids=d.config.items.map(i=>i.id);
  assert.equal(new Set(ids).size,5);
  for(const id of ids)assert.match(id,new RegExp(spec.other_formats.item.pattern));
  const save=change=>{const next=structuredClone(d.config);change(next.items);return Ops.change(d,{type:"config",config:next})};
  d=save(items=>{items[1].id="SKU_7"});
  assert.equal(save(items=>items.forEach(i=>delete i.id)).config.items[1].id,"SKU_7");
  assert.throws(()=>save(items=>{items[2].id="SKU_7"}),/already used/);
  assert.throws(()=>save(items=>{items[2].id="lower"}),/capital letters/);
});
test("a requirement keeps its number through quantity changes, coverage and return",()=>{
  let d=make(sale("a"));
  assert.deepEqual(needs(d),[["MR-0001",3,20,"open"]]);
  d=Ops.change(d,sale("b",{qty:5}));
  assert.deepEqual(needs(d),[["MR-0001",3,30,"open"]]);
  const stocked=Ops.change(d,{type:"adjust",item:"Hex bolt",qty:30,location:"Main",direction:"in",reason:"Count"});
  assert.deepEqual(needs(stocked),[["MR-0001",3,30,"covered"]]);
  const gone=["a","b"].reduce((v,id,i)=>Ops.change(v,{type:"cancelSale",source:"Shop",id,qty:i?5:10,reason:"Off"}),d);
  assert.deepEqual(needs(gone),[["MR-0001",3,10,"cancelled"]]);
  const back=[sale("c",{qty:1}),sale("d",{qty:1,week:2})].reduce(Ops.change,gone);
  assert.deepEqual(needs(back),[["MR-0001",3,2,"open"],["MR-0002",2,2,"open"]]);
  assert.equal(back.sales.at(-1).signal,"DS-0005");
  for(const m of [...needs(stocked),...needs(gone),...needs(back)])assert.ok(statuses.material_requirement.includes(m[3]));
});
test("an unmet requirement stays open while a tracked shipment blocks new proposals",()=>{
  const po=[{type:"supplier",name:"West"},{type:"purchase",supplier:"West",item:"Hex bolt",qty:4,placed:1,due:4,price:1},
    {type:"tracking",id:1,source:"supplier",reference:"S1"}].reduce(Ops.change,make(sale("a")));
  const x=Ops.analyze(po);
  assert.equal(x.result.rows.filter(r=>r.name==="Hex bolt"&&r.net).length,0);
  assert.equal(po.requirements.filter(m=>m.status==="open"&&x.result.rows.some(r=>r.name===m.item&&r.week===m.week&&r.end>=0)).length,0);
});
test("a tracked order cannot freeze inflated ATO requirements or repeat an earlier deficit",()=>{
  let d=Ops.create({...config,strategy:"ATO",forecast:[0,0,3,5]});
  for(const action of [
    {type:"lock",item:"Kit",id:"First",start:3,qty:3,shift:"Standard"},
    {type:"lock",item:"Kit",id:"Second",start:4,qty:5,shift:"Standard"},
    {type:"supplier",name:"West"},
    {type:"purchase",supplier:"West",item:"Hex bolt",qty:4,placed:1,due:4,price:1},
    {type:"tracking",id:1,source:"supplier",reference:"S1"}
  ])d=Ops.change(d,action);
  const old=structuredClone(d);
  old.requirements[0].qty=12;
  old.requirements[1].qty=16;
  const refreshed=Ops.openDesk(old);
  assert.deepEqual(needs(refreshed),[["MR-0001",3,6,"open"],["MR-0002",4,6,"open"]]);
  assert.deepEqual(refreshed,d);
  assert.equal(Ops.openDesk(refreshed),refreshed);
  assert.equal(Ops.analyze(refreshed).proposals,0);
  old.requirements.reverse();
  assert.deepEqual(needs(Ops.openDesk(old)),needs(refreshed).reverse());
  // An inbound quantity for the later week may cover its whole share.
  // The earlier shortage still appears in its closing balance.
  old.purchases[0].qty=10;
  assert.deepEqual(needs(Ops.openDesk(old)).map(m=>[m[1],m[3]]),[[4,"covered"],[3,"open"]]);
  assert.deepEqual(needs(Ops.change(refreshed,{type:"adjust",item:"Hex bolt",qty:4,location:"Main",direction:"in",reason:"Count"})),
    [["MR-0001",3,2,"open"],["MR-0002",4,6,"open"]]);
});
test("duplicates change nothing and leave no gaps in the numbers",()=>{
  const d=make(sale("a"));
  assert.equal(Ops.change(d,sale("a")),d);
  assert.throws(()=>Ops.change(d,sale("bad",{week:9})));
  assert.equal(Ops.change(d,sale("b")).sales[1].signal,"DS-0003");
});
test("an older desk is numbered once and in the same way every time",()=>{
  const old=older(make(sale("a"),sale("b",{week:4})));
  const next=Ops.upgrade(old);
  assert.equal(Ops.upgrade(next),next);
  assert.deepEqual(Ops.upgrade(old),next);
  assert.equal(old.counters,undefined);
  assert.deepEqual(next.sales.map(s=>s.signal),["DS-0001","DS-0002"]);
  assert.equal(next.forecastSignals[0].id,"DS-0003");
  assert.deepEqual(Ops.analyze(next).result,Ops.analyze(make(sale("a"),sale("b",{week:4}))).result);
  // The first edit gives the same numbers the screen already showed.
  assert.deepEqual(Ops.change(old,{type:"location",name:"Annex"}).requirements,next.requirements);
});
test("weeks convert to Monday dates and back",()=>{
  const clock=deskClock(config);
  assert.equal(clock.date(1),"2026-03-02");
  assert.equal(clock.date(4),"2026-03-23");
  assert.equal(clock.date(0),"2026-02-23");
  for(const day of ["2026-03-23","2026-03-29"])assert.equal(clock.weekOf(day),4);
  assert.throws(()=>clock.weekOf("2026-02-30"),/YYYY-MM-DD/);
  assert.throws(()=>deskClock().date(1),/planning Monday/);
  const d=make();
  assert.throws(()=>Ops.change(d,{type:"config",config:{...d.config,weekStart:undefined,timeZone:undefined}}),/Keep the Week 1 Monday/);
});
test("a register can book by date and resend after the calendar moves",()=>{
  const dated=sale("d",{week:undefined,date:"2026-03-18"});
  let d=make(dated);
  assert.equal(d.sales[0].week,3);
  assert.equal(Ops.change(d,dated),d);
  assert.throws(()=>Ops.change(d,{...dated,date:"2026-03-25"}),/Conflicting/);
  assert.throws(()=>Ops.change(d,sale("e",{week:undefined,date:"2026-02-20"})));
  d=Ops.change(d,{type:"config",config:{...d.config,weekStart:"2026-03-09"}});
  assert.equal(Ops.change(d,dated),d);
});
test("the server numbers an older database after backing it up, and a restore never reuses a number",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-ids-"));
  const file=path.join(root,"desk.sqlite"),backups=path.join(root,"backups");
  let server;
  const stop=async()=>{if(!server)return;server.closeAllConnections();server.close();await once(server,"close");server=null};
  t.after(async()=>{await stop();fs.rmSync(root,{recursive:true,force:true})});
  const open=async()=>{server=start(file,0,undefined,{backups});await once(server,"listening");return "http://127.0.0.1:"+server.address().port};
  let origin=await open();
  const good=async(url,body)=>{
    const r=await fetch(origin+"/api/"+url,{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal(r.status,200,await r.clone().text());return r.json();
  };
  const desk=async()=>(await (await fetch(origin+"/api/desks")).json())[0];
  await good("desks",{id:"one",version:0,action:{type:"create",config}});
  await good("desks",{id:"one",version:1,action:sale("a")});
  await stop();
  const db=new DatabaseSync(file);
  db.prepare("UPDATE desk SET data=?").run(JSON.stringify(older(JSON.parse(db.prepare("SELECT data FROM desk").get().data))));
  db.close();
  origin=await open();
  let r=await desk();
  assert.equal(r.version,3);
  assert.equal(r.data.sales[0].signal,"DS-0001");
  const {files}=await (await fetch(origin+"/api/backups")).json();
  const copy=new DatabaseSync(path.join(backups,files[0].name),{readOnly:true});
  assert.equal(JSON.parse(copy.prepare("SELECT data FROM desk").get().data).counters,undefined);
  copy.close();
  await stop();origin=await open();
  assert.equal((await desk()).version,3);
  await good("desks",{id:"one",version:3,action:sale("b")});
  assert.equal((await desk()).data.sales[1].signal,"DS-0003");
  await good("backups",{command:"restore",name:files[0].name,id:"one",version:4});
  r=await desk();
  assert.equal(r.data.sales.length,1);
  await good("desks",{id:"one",version:5,action:sale("c")});
  const signals=(await desk()).data;
  assert.ok(Number(signals.sales[1].signal.slice(3))>3,signals.sales[1].signal);
});
