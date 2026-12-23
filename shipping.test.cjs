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
test("a customer return may use each arrival and shipment line only once per record",t=>{
  const out=ship(sold(),sent("SH-0001",4)),arrival=back("AV-0001",2),[first]=arrival.lines;
  const count={refund:false,location:"Main"};
  const repeated={...arrival,lines:[first,{...first,line:2}]};
  // Both copies fit within the four units shipped. Only two actually came back.
  assert.throws(()=>giveBack(out,repeated,count),/each.*line once/);
  assert.deepEqual([out.sales[0].filled,Ops.balance(out,"Bike")],[4,16]);
  const partial=giveBack(out,arrival,count);
  assert.equal(giveBack(partial,back("AV-0002",2),count).sales[0].filled,0);
  const read=record=>{
    const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-arrival-"));
    t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    publisher(root,"shipping")("arrival",record);
    return require("./purchasing.cjs").reader(path.join(root,"outbox","shipping"),site,"shipping")().arrival;
  };
  assert.throws(()=>read(repeated),/each.*line once/);
  assert.throws(()=>read({...arrival,lines:[first,{...first,po_line:2}]}),/each.*line once/);
  for(const field of ["line","po_line"])for(const invalid of [0,-1,1.5,null]){
    assert.throws(()=>read({...arrival,lines:[{...first,[field]:invalid}]}),/line/);
  }
  assert.equal(read({...arrival,lines:[first,{...first,line:2,po_line:3}]}).length,1);
});
const manual=(d,qty,more)=>Ops.change(d,{type:"returnSale",source:"Phone",id:"r1",qty,refund:false,location:"Main",reason:"Returned",...more});
const fill=(d,qty)=>Ops.change(d,{type:"fill",source:"Phone",id:"r1",qty,location:"Main"});
const cancel=(d,id,qty,more)=>ship(d,sent(id,qty,{status:"cancelled"}),more);
test("cancelling a returned shipment leaves later shipments and manual replacements alone",()=>{
  const out=ship(sold(),sent("SH-0001",4));
  const returned=manual(out,4);
  assert.deepEqual(signal(returned).shipments,["SH-0001"]);
  const sentAgain=ship(returned,sent("SH-0002",6));
  const d=cancel(sentAgain,"SH-0001",4);
  assert.deepEqual([Ops.balance(d,"Bike"),signal(d).fulfilled_qty,signal(d).shipments],[14,6,["SH-0002"]]);
  assert.equal(cancel(d,"SH-0001",4),d);
  const replaced=cancel(fill(manual(out,3),3),"SH-0001",4);
  assert.deepEqual([Ops.balance(replaced,"Bike"),replaced.sales[0].filled],[17,3]);
});
test("manual returns choose an outstanding line or a manual fulfillment, never a different source",()=>{
  const d=fill(ship(ship(sold(),sent("SH-0001",4)),sent("SH-0002",3)),2);
  const from={shipment:"SH-0001",line:1};
  assert.throws(()=>manual(d,1),/Choose/);
  assert.throws(()=>manual(d,5,from),/Only 4/);
  assert.throws(()=>manual(d,3,{shipment:null}),/Only 2/);
  assert.throws(()=>manual(d,1,{...from,line:2}),/line/);
  const returned=manual(manual(d,1,{shipment:null}),3,{...from,location:"Annex",refund:true});
  assert.deepEqual(returned.sales[0].changes.map(e=>e.shipment),[null,"SH-0001"]);
  const left=cancel(returned,"SH-0001",4);
  assert.deepEqual([Ops.balance(left,"Bike","Main"),Ops.balance(left,"Bike","Annex"),left.sales[0].filled,Ops.saleUnits(left.sales[0])],[13,3,4,7]);
});
test("an imported return is limited to the named shipment line, including damaged units",()=>{
  const first=sent("SH-0001",4),second={...first.lines[0],line:2,qty:3};
  const out=ship(sold(),{...first,lines:[...first.lines,second]});
  const line={...back("AV-0001",2,1).lines[0],po_line:2};
  const receive=(d,id,more)=>giveBack(d,back(id,2,1,{lines:[line],...more}),{refund:false,location:"Annex"});
  assert.throws(()=>receive(out,"AV-0001",{shipment:"SH-9999"}),/shipment/i);
  assert.throws(()=>receive(out,"AV-0001",{lines:[{...line,po_line:3}]}),/line/);
  assert.throws(()=>receive(out,"AV-0001",{lines:[line,{...line,line:2,po_line:1,qty:5}]}),/Only 4/);
  assert.deepEqual([out.sales[0].filled,Ops.balance(out,"Bike","Annex")],[7,0]);
  const d=receive(out,"AV-0001");
  assert.deepEqual([d.sales[0].filled,Ops.balance(d,"Bike","Annex"),...Ops.returnSources(d,d.sales[0]).map(l=>l.qty)],[5,1,4,1]);
  assert.throws(()=>receive(d,"AV-0002"),/Only 1/);
  const undone=receive(d,"AV-0001",{status:"cancelled"});
  assert.deepEqual([undone.sales[0].filled,Ops.balance(undone,"Bike","Annex"),...Ops.returnSources(undone,undone.sales[0]).map(l=>l.qty)],[7,0,4,3]);
  assert.equal(Ops.balance(cancel(undone,"SH-0001",7),"Bike"),20);
});
test("a shipment already recorded with Fulfill can only draw on those manual units",()=>{
  const mixed=ship(fill(sold(),3),sent("SH-0002",7));
  const out=ship(mixed,sent("SH-0001",3),{recorded:true});
  const count={refund:false,location:"Main"};
  assert.throws(()=>giveBack(out,back("AV-0001",4),count),/Only 3/);
  const returned=giveBack(out,back("AV-0001",3,1),count);
  assert.deepEqual([Ops.balance(returned,"Bike"),returned.sales[0].filled],[12,7]);
  assert.throws(()=>cancel(returned,"SH-0001",3),/Settle return AV-0001/);
  const undone=giveBack(returned,back("AV-0001",3,1,{status:"cancelled"}));
  const left=cancel(undone,"SH-0001",3);
  assert.deepEqual([Ops.balance(left,"Bike"),left.sales[0].filled],[10,10]);
  const onlyAuto=ship(sold(),sent("SH-0002",7));
  assert.throws(()=>ship(onlyAuto,sent("SH-0001",3),{recorded:true}),/Only 0 of 3/);
});
test("a shipment must have separate manual coverage for every line, once",()=>{
  const d=fill(sold(),3),first=sent("SH-0001",2);
  const claim=(d,shipment)=>ship(d,shipment,{recorded:true});
  assert.throws(()=>claim(sold(),first),/Only 0 of 2/);
  assert.throws(()=>claim(d,sent("SH-0001",4)),/Only 3 of 4/);
  assert.throws(()=>claim(d,{...first,lines:[{...first.lines[0],item:"OTHER"}]}),/another product/);
  assert.throws(()=>claim(d,{...first,lines:[...first.lines,{...first.lines[0],line:2}]}),/Only 1 of 2/);
  assert.deepEqual([signal(d).shipments,signal(d).fulfilled_qty,Ops.balance(d,"Bike")],[[],3,17]);
  const matched=claim(d,first);
  assert.equal(claim(matched,first),matched);
  assert.throws(()=>claim(matched,sent("SH-0002",2)),/Only 1 of 2/);
  const both=claim(matched,sent("SH-0002",1));
  assert.deepEqual([signal(both).shipments,signal(both).fulfilled_qty,Ops.balance(both,"Bike")],[["SH-0001","SH-0002"],3,17]);
});
test("a later shipment waits for a decision when the sale already has unlinked manual units",()=>{
  const d=fill(sold(),4),first=sent("SH-0001",4);
  assert.throws(()=>ship(d,first,{automatic:true}),/fulfilled separately/);
  const matched=ship(d,first,{recorded:true}),additional=ship(d,first);
  assert.deepEqual([signal(matched).fulfilled_qty,Ops.balance(matched,"Bike")],[4,16]);
  assert.deepEqual([signal(additional).fulfilled_qty,Ops.balance(additional,"Bike")],[8,12]);
  const next=ship(matched,sent("SH-0002",3),{automatic:true});
  assert.deepEqual([signal(next).fulfilled_qty,Ops.balance(next,"Bike")],[7,13]);
});
test("unsupported old acknowledgements stay out of exports until the missing lines are settled",()=>{
  const d=Ops.change(fill(sold(),4),{...sale,id:"r2"});
  const first=sent("SH-0001",4),second={...first.lines[0],line:2,demand_signal:"DS-0002",qty:2};
  const shipment={...first,lines:[...first.lines,second]};
  d.shipments=[{id:first.id,lines:[{signal:"DS-0001",line:1,item:"BIKE",qty:0,manual:4},
    {signal:"DS-0002",line:2,item:"BIKE",qty:0,manual:0}]}];
  const exported=d=>records(d).filter(r=>r.type==="demand_signal").map(r=>r.record.shipments);
  assert.deepEqual(exported(d),[["SH-0001"],[]]);
  assert.throws(()=>ship(d,shipment,{automatic:true}),/Earlier confirmation/);
  assert.throws(()=>ship(d,shipment,{recorded:true}),/Only 0 of 2/);
  const counted=ship(d,shipment);
  assert.deepEqual(counted.sales.map(s=>s.filled),[4,2]);
  assert.equal(Ops.balance(counted,"Bike"),14);
  assert.deepEqual(exported(counted),[["SH-0001"],["SH-0001"]]);
  assert.equal(ship(counted,shipment),counted);
  const fixed=ship(Ops.change(d,{type:"fill",source:"Phone",id:"r2",qty:2,location:"Main"}),shipment,{recorded:true});
  assert.equal(Ops.balance(fixed,"Bike"),14);
  assert.deepEqual(exported(fixed),exported(counted));
});
test("matching a manual return is limited to unused units on the exact shipment line",()=>{
  const d=ship(ship(sold(),sent("SH-0001",5)),sent("SH-0002",5));
  const entered=manual(d,3,{shipment:"SH-0001",line:1});
  const acknowledge=(d,arrival)=>giveBack(d,arrival,{recorded:true});
  const first=back("AV-0001",2);
  assert.throws(()=>acknowledge(entered,{...first,shipment:"SH-0002"}),/Only 0 of 2/);
  assert.throws(()=>acknowledge(entered,{...first,shipment:"SH-0003"}),/original shipment/);
  const matched=acknowledge(entered,first);
  assert.equal(acknowledge(matched,first),matched);
  assert.throws(()=>acknowledge(matched,back("AV-0002",2)),/Only 1 of 2/);
  const extra=giveBack(matched,back("AV-0002",1),{refund:false,location:"Main"});
  assert.throws(()=>acknowledge(extra,back("AV-0003",2)),/Only 1 of 2/);
  const all=acknowledge(extra,back("AV-0003",1));
  assert.deepEqual([signal(all).returns,all.sales[0].filled,Ops.balance(all,"Bike")],[["AV-0001","AV-0002","AV-0003"],6,14]);
  const undone=giveBack(all,{...first,status:"cancelled"});
  assert.deepEqual([signal(undone).returns,undone.sales[0].filled,Ops.balance(undone,"Bike")],[["AV-0002","AV-0003"],6,14]);
});
test("an arrival must match the original sale, product and shipment line, even across sales of the same item",()=>{
  const two=Ops.change(sold(),{...sale,id:"r2"});
  const first=sent("SH-0001",4),second={...first.lines[0],line:2,demand_signal:"DS-0002"};
  const out=ship(two,{...first,lines:[...first.lines,second]});
  const line={...back("AV-0001",2).lines[0],po_line:2,demand_signal:second.demand_signal};
  const receive=more=>giveBack(out,back("AV-0001",2,0,{lines:[{...line,...more}]}),{refund:true,location:"Annex"});
  assert.throws(()=>receive({po_line:1}),/original shipment line/);
  assert.throws(()=>receive({item:"OTHER"}),/original shipment line/);
  assert.throws(()=>receive({damaged_qty:3}),/integer/);
  const d=receive({});
  assert.deepEqual(d.sales.map(s=>[s.filled,Ops.saleUnits(s)]),[[4,10],[2,8]]);
  assert.deepEqual(d.returns[0].lines.map(l=>l.line),[2]);
  assert.equal(Ops.balance(d,"Bike","Annex"),2);
});
test("older shipments use verified lines and hold ambiguous cancellations for manual correction",()=>{
  const first=sent("SH-0001",4);
  const old=ship(sold(),first);
  old.shipments[0].lines=[{signal:"DS-0001",qty:4,location:"Main"}];
  const receive=(d,original)=>giveBack(d,back("AV-0001",1),{original,refund:false,location:"Main"});
  assert.throws(()=>receive(old,sent("SH-0001",3).lines),/original shipment line/);
  const received=receive(old,first.lines);
  assert.deepEqual([received.shipments[0].lines[0].line,received.sales[0].filled],[1,3]);
  assert.equal(Ops.balance(cancel(old,"SH-0001",4),"Bike"),20);
  // This saved desk had returned three, then fulfilled three more by hand.
  // The total still matches the old shipment, masking the earlier return.
  const legacy=fill(manual(old,3),3);
  delete legacy.shipments[0].lines[0].returned;
  delete legacy.sales[0].changes[0].shipment;
  delete legacy.sales[0].changes[0].line;
  assert.throws(()=>cancel(legacy,"SH-0001",4),/earlier returns/);
  assert.throws(()=>receive(legacy,first.lines),/earlier returns/);
  const mixed=ship(legacy,sent("SH-0002",6));
  assert.deepEqual(Ops.returnSources(mixed,mixed.sales[0]).map(v=>[v.shipment,v.qty]),[["SH-0002",6],[null,4]]);
  const corrected=cancel(manual(mixed,1,{shipment:null}),"SH-0001",4,{recorded:true});
  assert.deepEqual([Ops.balance(corrected,"Bike"),corrected.sales[0].filled,signal(corrected).shipments],[11,9,["SH-0002"]]);
});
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
  assert.throws(()=>giveBack(out,back("AV-0001",3),{recorded:true}),/Only 0 of 3/);
  const entered=manual(out,3,{refund:true});
  assert.deepEqual(state(giveBack(entered,back("AV-0001",3),{recorded:true})),[13,7,7,"fulfilled",["AV-0001"]]);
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
  const first=await until(v=>v.data.sales[0].filled===4,desk);
  assert.deepEqual((await get("/api/shipping")).customers,[{id:"CUS-0001",name:"Ada",address:"1 Main St"}]);
  shipping("shipment",sent("SH-0003",9));
  const {waiting}=await until(v=>v.waiting.length,()=>get("/api/shipping"));
  assert.match(waiting[0].reason,/Only 6 of 9/);
  assert.equal((await act({type:"shipment",shipment:"SH-0002",recorded:true})).status,400);
  // The four units already shipped are not manual fulfillment for SH-0003.
  const claim=await act({type:"shipment",shipment:"SH-0003",recorded:true});
  assert.equal(claim.status,400);
  assert.match(await claim.json(),/Only 0 of 9/);
  assert.deepEqual((await get("/api/shipping")).waiting,waiting);
  assert.deepEqual(await desk(),first);
  shipping("shipment",sent("SH-0003",9,{status:"cancelled"}));
  await until(v=>!v.waiting.length,()=>get("/api/shipping"));
  const unchanged=await desk();
  assert.deepEqual(unchanged,first);
  assert.deepEqual([Ops.balance(unchanged.data,"Bike"),signal(unchanged.data).shipments],[16,["SH-0001"]]);
  const file=shipping("shipment",sent("SH-0001",4,{status:"cancelled"}));
  await until(v=>v.data.sales[0].filled===0,desk);
  shipping("shipment",sent("SH-0004",5));
  const delivered=await until(v=>v.data.sales[0].filled===5,desk);
  const returned=back("AV-0001",2,0,{shipment:"SH-0004"});
  const events=(await fetch(origin+"/api/events",{signal:AbortSignal.timeout(5000)})).body.getReader();
  await events.read(); // Initial desk sync.
  shipping("arrival",returned,back("AV-0002",2,0,{kind:"purchase",purchase_order:"PO-1001",shipment:null}));
  assert.match(new TextDecoder().decode((await events.read()).value),/event: shipping\ndata: review/);
  await events.cancel();
  const list=(await until(v=>v.waiting.length,()=>get("/api/shipping"))).waiting;
  assert.deepEqual(list.map(v=>[v.id,v.kind,v.cancelled,v.shipment]),[["AV-0001","return",false,"SH-0004"]]);
  assert.equal((await act({type:"return",arrival:"AV-0002",refund:true,location:"Main"})).status,400);
  // No manual return has been entered for this shipment.
  assert.equal((await act({type:"return",arrival:"AV-0001",recorded:true})).status,400);
  assert.deepEqual((await get("/api/shipping")).waiting,list);
  assert.deepEqual(await desk(),delivered);
  assert.equal((await act({type:"return",arrival:"AV-0001",shipment:"SH-0001",lines:[{po_line:99}],refund:false,location:"Annex"})).status,200);
  const saved=(await desk()).data;
  assert.deepEqual([saved.returns[0].shipment,saved.returns[0].lines[0].line],["SH-0004",1]);
  assert.deepEqual([saved.sales[0].filled,Ops.balance(saved,"Bike","Annex"),(await get("/api/shipping")).waiting],[3,2,[]]);
  shipping("arrival",{...returned,status:"cancelled"});
  await until(v=>v.data.sales[0].filled===5,desk);
  const changes=(await get("/api/changes?desk=bikes")).changes.filter(c=>c.record_type==="shipment");
  assert.deepEqual(changes.map(c=>[c.record_id,c.user_name]),[["SH-0004","Shipping & Receiving"],["SH-0001","Shipping & Receiving"],["SH-0001","Shipping & Receiving"]]);
  // Finish the sale, then replace two units returned from SH-0004.
  shipping("shipment",sent("SH-0005",5));
  await until(v=>v.data.sales[0].filled===10,desk);
  const replaced=back("AV-0003",2,0,{shipment:"SH-0004"});
  shipping("arrival",replaced);
  await until(v=>v.waiting.some(w=>w.id==="AV-0003"),()=>get("/api/shipping"));
  assert.equal((await act({type:"return",arrival:"AV-0003",refund:false,location:"Main"})).status,200);
  const owed=(await desk()).data;
  assert.deepEqual([owed.sales[0].filled,Ops.balance(owed,"Bike")],[8,12]);
  shipping("shipment",sent("SH-0006",2));
  const before=await until(v=>v.data.sales[0].filled===10,desk);
  assert.equal(Ops.balance(before.data,"Bike"),10);
  // Both cancellations arrive in one poll. Neither can move stock until someone settles the return.
  shipping("arrival",{...replaced,status:"cancelled"});
  shipping("shipment",sent("SH-0004",5,{status:"cancelled"}));
  const blocked=await until(v=>v.waiting.some(w=>w.id==="SH-0004"),()=>get("/api/shipping"));
  assert.deepEqual(blocked.waiting.map(w=>[w.id,w.cancelled]).sort(),[["AV-0003",true],["SH-0004",true]]);
  assert.match(blocked.waiting.find(w=>w.id==="AV-0003").reason,/shipped again/);
  assert.match(blocked.waiting.find(w=>w.id==="SH-0004").reason,/AV-0003/);
  assert.equal((await act({type:"shipment",shipment:"SH-0004",cancelled:true,recorded:true})).status,400);
  assert.deepEqual(await desk(),before);
  assert.equal((await act({type:"return",arrival:"AV-0003",recorded:true})).status,200);
  assert.deepEqual((await get("/api/shipping")).waiting,[]);
  const after=(await desk()).data,published=signal(after);
  // Only the three units still out on SH-0004 come back. SH-0005 and SH-0006 stay fulfilled.
  assert.deepEqual([after.sales[0].filled,Ops.balance(after,"Bike","Main"),Ops.balance(after,"Bike","Annex")],[7,13,0]);
  assert.deepEqual([published.shipments,published.returns],[["SH-0005","SH-0006"],[]]);
  fs.appendFileSync(file," ");
  const {problems}=await until(v=>v.problems.length,()=>get("/api/shipping"));
  assert.match(problems[0],/contents changed/);
  assert.equal((await desk()).data.sales[0].filled,7);
});
