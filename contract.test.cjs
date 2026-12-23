const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {once}=require("node:events");
const {DatabaseSync}=require("node:sqlite");
const {startContract,manifest}=require("./contract.cjs");
const start=require("./server.cjs");
const site=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","site.example.json"),"utf8"));
const config={name:"Copied",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  weekStart:"2027-01-04",timeZone:"America/Chicago",strategy:"MTO",approved:false,budget:1e6,rate:6000,forecast:[0,0,0,5],
  capacity:{Shop:1000},items:[{name:"Kit",lead:1,minutes:10,center:"Shop",parts:{Tube:2}},{name:"Tube",lead:1,cost:100}]};
const sale=id=>({type:"sale",source:"Shop",id,item:"Kit",qty:10,week:4,price:2000});

async function open(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-contract-")),file=path.join(root,"desk","desk.sqlite");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(path.join(root,"site.json"),JSON.stringify(site));
  const keyFile=path.join(root,"desk.key");
  const server=start(file,0,"pos-token",{dataRoot:root,backups:path.join(root,"snapshots","desk"),keyFile});
  t.after(async()=>{
    await new Promise(done=>{server.close(done);server.closeAllConnections()});
    fs.rmSync(root,{recursive:true,force:true});
  });
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port,key=()=>({"X-Desk-Key":fs.readFileSync(keyFile,"utf8")});
  const post=async(url,body,headers={})=>{
    const r=await fetch(base+url,{method:"POST",headers:{Origin:base,"Content-Type":"application/json",...headers},body:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),headers:r.headers};
  };
  const version=async()=>(await (await fetch(base+"/api/desks")).json())[0]?.version??0;
  const act=async action=>post("/api/desks",{id:"a",version:await version(),action});
  assert.equal((await act({type:"create",config})).status,200);
  return {root,file,base,key,post,act};
}

test("the list of files to copy uses paths inside the shared folder when it can",async t=>{
  const {root}=await open(t);
  const list=JSON.parse(fs.readFileSync(path.join(root,"desk","backup-manifest.json"),"utf8"));
  assert.equal(list.module,"desk");
  assert.deepEqual(list.capture.map(c=>[c.path,c.kind]),[["desk/desk.sqlite","sqlite"],["outbox/desk","folder"]]);
  const elsewhere=path.join(path.dirname(root),"other.sqlite");
  assert.equal(manifest(root,elsewhere).capture[0].path,elsewhere);
});

test("a paused desk can be read and copied but not changed",async t=>{
  const {file,base,post,act}=await open(t);
  await post("/api/outbox",{command:"enable",id:"a"});
  const pause=await post("/api/backups",{command:"pause"});
  assert.equal(pause.status,200);
  assert.ok(pause.body.pausedUntil>Date.now()+60000);
  const before=fs.readFileSync(file);
  for(const r of [await act(sale("1")),await post("/api/backups",{command:"create"}),await post("/api/outbox",{command:"publish"}),
    await post("/api/pos",{id:"a",action:sale("2")},{Authorization:"Bearer pos-token"})]){
    assert.equal(r.status,503);
    assert.match(r.body,/paused while a backup is copied/);
    assert.equal(r.headers.get("retry-after"),"10");
  }
  assert.equal((await post("/api/backups",{command:"pause"})).status,409);
  assert.equal((await fetch(base+"/api/desks")).status,200);
  assert.equal((await (await fetch(base+"/api/backups")).json()).pausedUntil,pause.body.pausedUntil);
  assert.ok(fs.readFileSync(file).equals(before));
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(),["backup-manifest.json","desk.sqlite"]);
  assert.equal((await post("/api/backups",{command:"resume",id:"wrong"})).status,409);
  assert.equal((await post("/api/backups",{command:"resume",id:pause.body.id})).status,200);
  assert.equal((await act(sale("1"))).status,200);
  assert.equal((await (await fetch(base+"/api/backups")).json()).pausedUntil,null);
});

test("a pause ends by itself, and resuming late says the copy cannot be trusted",async t=>{
  const {post,act}=await open(t);
  const {body}=await post("/api/backups",{command:"pause",seconds:1});
  assert.equal((await act(sale("1"))).status,503);
  await new Promise(done=>setTimeout(done,1300));
  assert.equal((await act(sale("1"))).status,200);
  const late=await post("/api/backups",{command:"resume",id:body.id});
  assert.equal(late.status,409);
  assert.match(late.body,/may not agree/);
  for(const seconds of [0,301,"60"])assert.equal((await post("/api/backups",{command:"pause",seconds})).status,400);
});

test("a pause waits for running work and gives up when it does not finish",async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE t(n)");
  let ready=false;
  const events=[];
  const c=startContract({db,idle:()=>ready,before:()=>events.push("before"),after:()=>events.push("after"),wait:150});
  await assert.rejects(c.pause(),e=>e.status===503&&/still running/.test(e.message));
  assert.equal(c.paused(),false);
  const waiting=c.pause();
  assert.equal(c.paused(),true);
  // The running work can still finish its write.
  db.exec("INSERT INTO t VALUES(1)");
  ready=true;
  const {id}=await waiting;
  assert.throws(()=>db.exec("INSERT INTO t VALUES(2)"),/readonly/);
  c.resume(id);
  db.exec("INSERT INTO t VALUES(3)");
  assert.deepEqual(events,["after","before","after"]);
  c.close();db.close();
});

test("only a site admin or the local key can pause once sign-in is on",async t=>{
  const {base,key,post}=await open(t);
  const admin=await post("/api/accounts",{command:"create",name:"Ana",password:"correct horse battery"});
  const cookie=r=>({Cookie:r.headers.get("set-cookie").split(";")[0]});
  await post("/api/accounts",{command:"create",name:"Pat",password:"another long phrase",roles:["planner"]},cookie(admin));
  const planner=await post("/api/session",{name:"Pat",password:"another long phrase"});
  assert.equal((await post("/api/backups",{command:"pause"})).status,401);
  assert.equal((await post("/api/backups",{command:"pause"},cookie(planner))).status,403);
  const pause=await post("/api/backups",{command:"pause"},key());
  assert.equal(pause.status,200);
  // Signing in changes nothing in the database.
  assert.equal((await post("/api/session",{name:"Pat",password:"another long phrase"})).status,200);
  assert.equal((await post("/api/backups",{command:"resume",id:pause.body.id},key())).status,200);

  const read=async headers=>(await fetch(base+"/api/export",{headers})).text();
  assert.equal((await fetch(base+"/api/export")).status,401);
  const all=await read(key());
  assert.match(all,/"type":"desk_user"/);
  assert.doesNotMatch(await read(cookie(planner)),/"type":"desk_user"/);
  assert.doesNotMatch(all,/password":|[0-9a-f]{64}/);
});

test("the open-format records hold everything on the desk",async t=>{
  const {base,post,act}=await open(t);
  await act(sale("1"));
  await act({type:"supplier",name:"Example Rim Co."});
  const read=async()=>(await (await fetch(base+"/api/export?desk=a")).text()).trim().split("\n").map(l=>JSON.parse(l));
  let lines=await read();
  const {data,version}=(await (await fetch(base+"/api/desks")).json())[0];
  for(const l of lines){
    assert.equal(l.module,"desk");assert.equal(l.site,site.site);assert.equal(l.desk,"a");
    assert.match(l.type,/^[a-z]+(_[a-z]+)*$/);assert.ok(l.id&&l.at&&l.by&&l.rev&&l.record);
  }
  const of=type=>lines.filter(l=>l.type===type);
  // Rebuild the desk from the lines: nothing may be missing.
  for(const [name,value] of Object.entries(data)){
    const found=of("desk_"+name.replace(/[A-Z]/g,c=>"_"+c.toLowerCase())).map(l=>l.record);
    assert.deepEqual(found,Array.isArray(value)?value.map(v=>typeof v==="object"?v:{name:v}):[value],name);
  }
  assert.deepEqual(of("demand_signal").map(l=>l.record.id),["DS-0002","DS-0001"]);
  assert.ok(of("material_requirement").every(l=>l.rev===version&&l.record.updated_at));
  assert.equal(of("desk_change").length,3);
  // With export files on, shared records keep the revision they were published with.
  await post("/api/outbox",{command:"enable",id:"a"});
  lines=await read();
  assert.deepEqual([...new Set(of("demand_signal").map(l=>l.rev))],[1]);
  assert.equal((await fetch(base+"/api/export?desk=none")).status,404);
});
