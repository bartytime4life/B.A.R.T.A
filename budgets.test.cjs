// A desk takes its purchasing budget from the files Ledger shares, and keeps the last amount when it can't.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {once}=require("node:events");
const start=require("./server.cjs");
const site=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","site.example.json"),"utf8"));
const config={name:"Bikes",unit:"bike",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  weekStart:"2027-01-04",timeZone:"America/Chicago",strategy:"MTS",approved:false,budget:1e7,rate:6000,
  forecast:[0,0,0,0,100,0],capacity:{Shop:10000},items:[{name:"Bike",id:"BIKE",lead:0,minutes:10,center:"Shop",parts:{Wheel:2}},{name:"Wheel",id:"WHEEL-26",lead:1,cost:2500}]};
const budget=(id,more)=>({id,status:"active",account:"5000",name:"Cost of goods sold",period_start:"2027-01-01",period_end:"2027-12-31",
  amount:800000,currency:"USD",...more});

test("the server follows one Ledger budget per desk",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-budget-")),dir=path.join(root,"outbox","ledger"),files=[];
  t.mock.method(console,"error",()=>{});
  fs.writeFileSync(path.join(root,"site.json"),JSON.stringify(site));
  fs.mkdirSync(dir,{recursive:true});
  let rev=0;
  const put=(type,...records)=>{
    rev++;
    const name=`ledger.${type}.${String(files.filter(f=>f.name.includes("."+type+".")).length+1).padStart(6,"0")}.jsonl`;
    const body=records.map(r=>JSON.stringify({spec:"0.2.3",site:site.site,module:"ledger",type,id:r.id,rev,at:"2027-01-04T12:00:00Z",by:"u-1",
      record:{...r,updated_at:"2027-01-04T12:00:00Z",updated_by:"u-1"}})+"\n").join("");
    fs.writeFileSync(path.join(dir,name),body);
    files.push({name,bytes:Buffer.byteLength(body),sha256:createHash("sha256").update(body).digest("hex"),records:records.length});
    fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify({spec:"0.2.3",site:site.site,module:"ledger",files}));
    return path.join(dir,name);
  };
  const server=start(":memory:",0,"pos",{dataRoot:root});
  await once(server,"listening");
  t.after(async()=>{server.closeAllConnections();server.close();await once(server,"close");fs.rmSync(root,{recursive:true,force:true})});
  const origin="http://127.0.0.1:"+server.address().port;
  const get=async url=>(await fetch(origin+url)).json();
  const desk=async id=>(await get("/api/desks")).find(r=>r.id===id);
  const post=async(id,action)=>{
    const r=await fetch(origin+"/api/desks",{method:"POST",headers:{"Content-Type":"application/json",origin},
      body:JSON.stringify({id,version:(await desk(id))?.version??0,action})});
    return [r.status,await r.json()];
  };
  // Any saved change also reads Ledger's files again.
  const touch=async rate=>assert.equal((await post("a",{type:"config",config:{...(await desk("a")).data.config,rate,budget:1}}))[0],200);
  const amount=async()=>(await desk("a")).data.config.budget;
  await post("a",{type:"create",config});await post("b",{type:"create",config});
  assert.match((await get("/api/budgets")).error,/Ledger has not shared any files/);
  put("customer",{id:"CUS-0001",status:"active",name:"Shop",address:"",terms_days:null});
  put("budget",budget("BUD-0001"),budget("BUD-0002",{amount:2e9}),budget("BUD-0003",{status:"inactive"}),budget("BUD-0004",{currency:"EUR"}));
  assert.deepEqual((await get("/api/budgets")).budgets.map(b=>b.id),["BUD-0001","BUD-0004"]);
  for(const [id,why] of [["BUD-0002",/more than a desk can hold/],["BUD-0003",/no longer shares/],["BUD-0004",/is in EUR/],["BUD-0009",/do not list/]])
    assert.match((await post("a",{type:"budget",id}))[1],why);
  // An amount sent by a page is ignored.
  assert.equal((await post("a",{type:"budget",id:"BUD-0001",budget:{amount:5}}))[0],200);
  assert.equal(await amount(),800000);
  assert.match((await post("b",{type:"budget",id:"BUD-0001"}))[1],/Desk a already uses BUD-0001/);
  assert.deepEqual((await get("/api/budgets")).budgets.map(b=>b.id),["BUD-0004"]);
  // The desk can't change it. Ledger can.
  await touch(6001);
  assert.equal(await amount(),800000);
  put("budget",budget("BUD-0001",{amount:900000}));
  await touch(6002);
  assert.equal(await amount(),900000);
  const [last]=(await get("/api/changes?desk=a")).changes;
  assert.deepEqual([last.user_name,last.action,last.source.kind],["Ledger","budget","import_file"]);
  // Withdrawn or unreadable, the last amount stays.
  put("budget",budget("BUD-0001",{amount:900000,status:"inactive"}));
  await touch(6003);
  assert.deepEqual([await amount(),(await desk("a")).data.ledgerBudget.active],[900000,false]);
  fs.appendFileSync(put("budget",budget("BUD-0001",{amount:1})),"x");
  await touch(6004);
  assert.equal(await amount(),900000);
  assert.match((await get("/api/budgets")).problems.a,/changed after it was written/);
  assert.equal((await post("a",{type:"budget",id:null}))[0],200);
  await touch(6005);
  assert.equal(await amount(),1);
  assert.equal((await desk("a")).data.ledgerBudget,undefined);
});
