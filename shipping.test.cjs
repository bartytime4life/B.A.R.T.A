// Shipments from Shipping & Receiving count once, come out of one place, and can be undone.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {once}=require("node:events");
const Ops=require("./core/operations.js");
const {records}=require("./outbox.cjs");
const start=require("./server.cjs");
const site=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","site.example.json"),"utf8"));
const config={name:"Bikes",unit:"bike",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  weekStart:"2027-01-04",timeZone:"America/Chicago",strategy:"MTS",approved:false,budget:1e7,rate:6000,
  forecast:[0,0,0,0],capacity:{Shop:10000},items:[{name:"Bike",id:"BIKE",lead:0,minutes:10,center:"Shop",parts:{}}]};
const sale={type:"sale",source:"Phone",id:"r1",item:"Bike",week:2,qty:10,price:45000};
const made=(qty,location)=>({type:"adjust",item:"Bike",qty,location,direction:"in",reason:"Made"});
const sold=()=>[{type:"location",name:"Annex"},made(20,"Main"),sale].reduce(Ops.change,Ops.create(config));
const sent=(id,qty,more={})=>({id,status:"shipped",kind:"sale",customer:null,vendor:null,ship_to:"1 Main St",shipped_date:"2027-01-05",
  carrier:null,tracking:null,lines:[{line:1,demand_signal:"DS-0001",item:"BIKE",qty,stock_module:"desk"}],...more});
const ship=(d,shipment,more)=>Ops.change(d,{type:"shipment",shipment,...more});
const signal=d=>records(d).find(r=>r.id==="DS-0001").record;

// Publishes batches the way the shared rules describe.
function publisher(root,module){
  const dir=path.join(root,"outbox",module),files=[],revs=new Map(),counts={};
  fs.mkdirSync(dir,{recursive:true});
  return (type,...list)=>{
    const seq=counts[type]=(counts[type]??0)+1,at="2027-01-05T12:00:00Z";
    const body=list.map(r=>{
      const rev=(revs.get(r.id)??0)+1;revs.set(r.id,rev);
      return JSON.stringify({spec:"0.2.3",site:site.site,module,type,id:r.id,rev,at,by:"u-1",record:{...r,updated_at:at,updated_by:"u-1"}})+"\n";
    }).join("");
    const name=`${module}.${type}.${String(seq).padStart(6,"0")}.jsonl`;
    fs.writeFileSync(path.join(dir,name),body);
    files.push({name,bytes:Buffer.byteLength(body),sha256:createHash("sha256").update(body).digest("hex"),records:list.length});
    fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify({spec:"0.2.3",site:site.site,module,files}));
    return path.join(dir,name);
  };
}

test("a sale shipped in two parts lowers stock once for each",()=>{
  let d=ship(sold(),sent("SH-0001",4));
  assert.equal(ship(d,sent("SH-0001",4)),d);
  assert.deepEqual([Ops.balance(d,"Bike"),d.sales[0].filled],[16,4]);
  assert.deepEqual([signal(d).status,signal(d).fulfilled_qty,signal(d).shipments],["confirmed",4,["SH-0001"]]);
  assert.throws(()=>ship(d,sent("SH-0002",7)),/Only 6 of 7 are still open/);
  d=ship(d,sent("SH-0002",6));
  assert.deepEqual([Ops.balance(d,"Bike"),signal(d).status],[10,"fulfilled"]);
});
test("cancelling a shipment puts back only what is still out",()=>{
  let d=ship(sold(),sent("SH-0001",4));
  d=Ops.change(d,{type:"returnSale",source:"Phone",id:"r1",qty:1,refund:false,location:"Main",reason:"Bent"});
  d=ship(d,sent("SH-0001",4,{status:"cancelled"}));
  assert.deepEqual([Ops.balance(d,"Bike"),d.sales[0].filled,d.shipments],[20,0,[]]);
  assert.equal(ship(d,sent("SH-0001",4,{status:"cancelled"})),d);
});
test("a person decides when the desk can't",()=>{
  const two=Ops.change(sold(),made(20,"Annex"));
  assert.throws(()=>ship(two,sent("SH-0001",4)),/Choose where/);
  const d=ship(two,sent("SH-0001",4),{location:"Annex"});
  assert.deepEqual([Ops.balance(d,"Bike","Main"),Ops.balance(d,"Bike","Annex")],[20,16]);
  assert.throws(()=>ship(sold(),sent("SH-0001",10,{lines:[{demand_signal:"DS-0009",item:"BIKE",qty:1}]})),/not a sale on this desk/);
  // Already recorded with Fulfill, so nothing moves now or when it is cancelled.
  const filled=Ops.change(sold(),{type:"fill",source:"Phone",id:"r1",qty:10,location:"Main"});
  assert.throws(()=>ship(filled,sent("SH-0001",10)),/Only 0 of 10/);
  let known=ship(filled,sent("SH-0001",10),{recorded:true});
  assert.deepEqual([Ops.balance(known,"Bike"),known.sales[0].filled,signal(known).shipments],[10,10,["SH-0001"]]);
  known=ship(known,sent("SH-0001",10,{status:"cancelled"}));
  assert.deepEqual([Ops.balance(known,"Bike"),known.sales[0].filled],[10,10]);
});
const back=(id,qty,damaged=0,more={})=>({id,status:"recorded",kind:"customer_return",purchase_order:null,shipment:"SH-0001",arrived_date:"2027-01-06",
  carrier:null,tracking:null,lines:[{line:1,po_line:1,demand_signal:"DS-0001",item:"BIKE",qty,damaged_qty:damaged,lot:null,serials:[]}],...more});
const giveBack=(d,arrival,more)=>Ops.change(d,{type:"return",arrival,...more});
test("a customer return is refunded or still owed, and only good units go back into stock",()=>{
  const out=ship(sold(),sent("SH-0001",10));
  assert.throws(()=>giveBack(out,back("AV-0001",3)),/refunded or still owed/);
  assert.throws(()=>giveBack(out,back("AV-0001",3),{refund:true}),/Unknown location/);
  assert.throws(()=>giveBack(out,back("AV-0001",11),{refund:true,location:"Main"}),/Only 10 of 11/);
  const state=d=>[Ops.balance(d,"Bike"),d.sales[0].filled,Ops.saleUnits(d.sales[0]),signal(d).status,signal(d).returns];
  const refunded=giveBack(out,back("AV-0001",3,1),{refund:true,location:"Main"});
  assert.deepEqual(state(refunded),[12,7,7,"fulfilled",["AV-0001"]]);
  assert.equal(giveBack(refunded,back("AV-0001",3,1),{refund:true,location:"Main"}),refunded);
  const owed=giveBack(out,back("AV-0001",3,3),{refund:false});
  assert.deepEqual(state(owed),[10,7,10,"confirmed",["AV-0001"]]);
  const undone=back("AV-0001",3,1,{status:"cancelled"});
  for(const d of [refunded,owed])assert.deepEqual(state(giveBack(d,undone)),[10,10,10,"fulfilled",[]]);
  assert.equal(giveBack(out,undone),out);
  // Replacements already left, so a person corrects the sale and only then closes it.
  const replaced=ship(owed,sent("SH-0002",3));
  assert.throws(()=>giveBack(replaced,undone),/shipped again/);
  assert.deepEqual(state(giveBack(replaced,undone,{recorded:true})),[7,10,10,"fulfilled",[]]);
  assert.deepEqual(state(giveBack(out,back("AV-0001",3),{recorded:true})),[10,10,10,"fulfilled",["AV-0001"]]);
});
test("a sale can carry its customer, address and order",()=>{
  let d=Ops.change(sold(),{...sale,id:"r2",customer:"CUS-0001",shipTo:" 1 Main St ",orderReference:"WEB-7"});
  const shared=records(d).find(r=>r.id==="DS-0002").record;
  assert.deepEqual([shared.customer,shared.ship_to,shared.order_reference,shared.price,shared.currency,shared.description],
    ["CUS-0001","1 Main St","WEB-7",45000,"USD","Bike"]);
  assert.equal(Ops.change(d,{...sale,id:"r2"}),d);
  d=Ops.change(d,{type:"saleBuyer",source:"Phone",id:"r2",customer:"CUS-0002"});
  assert.deepEqual([d.sales[1].customer,d.sales[1].shipTo],["CUS-0002",undefined]);
  assert.throws(()=>Ops.change(d,{type:"saleBuyer",source:"Phone",id:"r2",customer:"Ada"}),/Choose a customer/);
});
test("the server counts shipments from the files and never from the page",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-shipping-"));
  fs.writeFileSync(path.join(root,"site.json"),JSON.stringify(site));
  const server=start(path.join(root,"desk.sqlite"),0,null,{dataRoot:root,shippingEvery:50,provision:false,env:{}});
  await once(server,"listening");
  // Windows cannot delete the database while the server still has it open.
  t.after(async()=>{
    await new Promise(done=>{server.close(done);server.closeAllConnections()});
    fs.rmSync(root,{recursive:true,force:true});
  });
  const origin="http://127.0.0.1:"+server.address().port;
  const get=async p=>(await fetch(origin+p)).json();
  const post=(p,body)=>fetch(origin+p,{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const desk=async()=>(await get("/api/desks"))[0];
  const act=async action=>post("/api/desks",{id:"bikes",version:(await desk())?.version??0,action});
  const until=async(ok,what)=>{
    for(let i=0;i<100;i++){const v=await what();if(ok(v))return v;await new Promise(r=>setTimeout(r,30))}
    assert.fail("Timed out");
  };
  for(const action of [{type:"create",config},{type:"location",name:"Annex"},made(20,"Main"),sale])assert.equal((await act(action)).status,200);
  assert.deepEqual(await get("/api/shipping"),{desk:null,problems:[],waiting:[],customers:[]});
  assert.equal((await post("/api/outbox",{command:"enable",id:"bikes"})).status,200);
  const shipping=publisher(root,"shipping"),ledger=publisher(root,"ledger");
  ledger("customer",{id:"CUS-0001",status:"active",name:"Ada",address:"1 Main St",terms_days:30},{id:"CUS-0002",status:"inactive",name:"Bo",address:"",terms_days:null});
  shipping("shipment",sent("SH-0001",4),sent("SH-0002",3,{status:"packed",shipped_date:null}));
  await until(v=>v.data.sales[0].filled===4,desk);
  assert.deepEqual((await get("/api/shipping")).customers,[{id:"CUS-0001",name:"Ada",address:"1 Main St"}]);
  shipping("shipment",sent("SH-0003",9));
  const {waiting}=await until(v=>v.waiting.length,()=>get("/api/shipping"));
  assert.match(waiting[0].reason,/Only 6 of 9/);
  assert.equal((await act({type:"shipment",shipment:"SH-0002",recorded:true})).status,400);
  assert.equal((await act({type:"shipment",shipment:"SH-0003",recorded:true})).status,200);
  assert.deepEqual((await get("/api/shipping")).waiting,[]);
  const file=shipping("shipment",sent("SH-0001",4,{status:"cancelled"}));
  await until(v=>v.data.sales[0].filled===0,desk);
  shipping("shipment",sent("SH-0004",5));
  await until(v=>v.data.sales[0].filled===5,desk);
  shipping("arrival",back("AV-0001",2),back("AV-0002",2,0,{kind:"purchase",purchase_order:"PO-1001"}));
  const list=(await until(v=>v.waiting.length,()=>get("/api/shipping"))).waiting;
  assert.deepEqual(list.map(v=>[v.id,v.kind,v.cancelled]),[["AV-0001","return",false]]);
  assert.equal((await act({type:"return",arrival:"AV-0002",refund:true,location:"Main"})).status,400);
  assert.equal((await act({type:"return",arrival:"AV-0001",refund:false,location:"Annex"})).status,200);
  assert.deepEqual([(await desk()).data.sales[0].filled,(await get("/api/shipping")).waiting],[3,[]]);
  shipping("arrival",back("AV-0001",2,0,{status:"cancelled"}));
  await until(v=>v.data.sales[0].filled===5,desk);
  const changes=(await get("/api/changes?desk=bikes")).changes.filter(c=>c.record_type==="shipment");
  assert.deepEqual(changes.map(c=>[c.record_id,c.user_name]),[["SH-0004","Shipping & Receiving"],["SH-0001","Shipping & Receiving"],["SH-0003","Not signed in"],["SH-0001","Shipping & Receiving"]]);
  fs.appendFileSync(file," ");
  const {problems}=await until(v=>v.problems.length,()=>get("/api/shipping"));
  assert.match(problems[0],/contents changed/);
  assert.equal((await desk()).data.sales[0].filled,5);
});
