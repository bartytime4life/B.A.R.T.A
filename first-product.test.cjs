// Setting up a first product, and recording what was built.
const test=require("node:test");
const assert=require("node:assert/strict");
const Ops=require("./core/operations.js");
const config={name:"Sample",unit:"lamp",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  strategy:"MTS",approved:false,budget:1e6,rate:3000,forecast:[0,0,0,10],capacity:{Bench:2400},
  calendars:[{center:"Bench",transitions:[{from:"Lamp",to:"Arm",minutes:5}]}],
  items:[{name:"Lamp",lead:1,minutes:18,center:"Bench",parts:{Shade:1,Arm:1}},{name:"Arm",lead:0,minutes:5,center:"Bench",parts:{Screw:4}},
    {name:"Shade",lead:2,cost:425},{name:"Screw",lead:1,cost:5}]};
const make=(...actions)=>actions.reduce(Ops.change,Ops.create(config));
const stock=(item,qty,location="Main")=>({type:"adjust",item,qty,direction:"in",location,reason:"Opening balance"});
const save=(d,next)=>Ops.change(d,{type:"config",config:next});
const names=d=>d.config.items.map(i=>i.name);

test("a build moves output in and parts out together",()=>{
  const ready=make(stock("Shade",10),stock("Arm",10),stock("Screw",8));
  const d=Ops.change(ready,{type:"build",item:"Lamp",qty:3,location:"Main"});
  assert.deepEqual(["Lamp","Shade","Arm","Screw"].map(i=>Ops.balance(d,i)),[3,7,7,8]);
  assert.equal(d.moves.at(-1).reason,"Built 3 Lamp");
  // A subassembly uses its own parts.
  const arms=Ops.change(d,{type:"build",item:"Arm",qty:2,location:"Main"});
  assert.deepEqual([Ops.balance(arms,"Arm"),Ops.balance(arms,"Screw")],[9,0]);
  assert.throws(()=>Ops.change(arms,{type:"build",item:"Arm",qty:1,location:"Main"}),/Insufficient stock of Screw at Main. It has 0/);
  assert.throws(()=>Ops.change(d,{type:"build",item:"Shade",qty:1,location:"Main"}),/made item/);
  assert.throws(()=>Ops.change(d,{type:"build",item:"Lamp",qty:0,location:"Main"}),/integer/);
  // Parts elsewhere do not count for a build here.
  const away=Ops.change(ready,{type:"location",name:"Annex"});
  assert.throws(()=>Ops.change(away,{type:"build",item:"Lamp",qty:1,location:"Annex"}),/Insufficient stock of Shade at Annex/);
  const service=make();
  service.config.products[0].stocked=false;
  assert.throws(()=>Ops.change(service,{type:"build",item:"Lamp",qty:1,location:"Main"}),/not kept in stock/);
});

test("a build leaves parts kept in Purchasing Manager alone",()=>{
  const d=make(stock("Arm",5));
  d.config.weekStart="2026-03-02";
  d.shared={items:{SHADE:{name:"Shade",unit:"each",stock:50,held:0,orders:[]}}};
  const built=Ops.change(d,{type:"build",item:"Lamp",qty:2,location:"Main"});
  assert.deepEqual(built.moves.slice(1).map(m=>[m.item,m.qty]),[["Arm",-2],["Lamp",2]]);
});

test("items can be renamed until something is recorded for them",()=>{
  let d=save(make(),Ops.renameItem(Ops.renameItem(make().config,"Lamp","Desk lamp"),"Shade","Glass shade"));
  assert.deepEqual(names(d),["Desk lamp","Arm","Glass shade","Screw"]);
  assert.equal(d.config.products[0].name,"Desk lamp");
  assert.deepEqual(d.config.items[0].parts,{"Glass shade":1,Arm:1});
  assert.equal(d.config.calendars[0].transitions[0].from,"Desk lamp");
  assert.ok(d.requirements.some(m=>m.item==="Glass shade"&&m.status==="open"));
  assert.throws(()=>save(d,Ops.renameItem(d.config,"Screw","Arm")),/unique/);
  // Stock for one item does not freeze the others.
  d=Ops.change(d,stock("Screw",5));
  assert.throws(()=>save(d,Ops.renameItem(d.config,"Screw","Bolt")),/Preserve recorded/);
  assert.ok(names(save(d,Ops.renameItem(d.config,"Glass shade","Shade"))).includes("Shade"));
});

test("removing an item takes the parts only it used, never recorded ones",()=>{
  let d=make();
  assert.throws(()=>Ops.removeItem(d,"Lamp"),/at least one product/);
  assert.deepEqual(names(save(d,Ops.removeItem(d,"Shade"))),["Lamp","Arm","Screw"]);
  assert.deepEqual(names(save(d,Ops.removeItem(d,"Arm"))),["Lamp","Shade"]);
  d=save(d,{...d.config,products:[...d.config.products,{...d.config.products[0],name:"Torch"}],
    items:[...d.config.items,{name:"Torch",center:"Bench",minutes:5,lead:0,parts:{Screw:2}}]});
  const left=save(d,Ops.removeItem(d,"Lamp"));
  assert.deepEqual(names(left),["Screw","Torch"]);
  assert.deepEqual(left.config.calendars[0].transitions,[]);
  assert.ok(left.requirements.filter(m=>m.item==="Shade").every(m=>m.status==="cancelled"));
  assert.throws(()=>Ops.removeItem(Ops.change(d,stock("Shade",1)),"Lamp"),/Shade has stock/);
});
