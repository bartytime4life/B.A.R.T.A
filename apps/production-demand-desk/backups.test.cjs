const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {once}=require("node:events");
const {DatabaseSync}=require("node:sqlite");
const {startBackups}=require("./backups.cjs");
const start=require("./server.cjs");
const config={name:"Backed up",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  strategy:"MTO",approved:false,budget:1e6,rate:6000,forecast:[0,0,0,0],capacity:{Shop:1000},
  items:[{name:"Kit",lead:0,minutes:10,center:"Shop",parts:{}}]};
const sale=id=>({type:"sale",source:"Shop",id,item:"Kit",qty:1,week:2,price:100});
function folder(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-backup-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}
function store(t,options){
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE business(id TEXT PRIMARY KEY,name TEXT);CREATE TABLE desk(id TEXT PRIMARY KEY,version INTEGER,data TEXT)");
  const set=n=>db.prepare("INSERT OR REPLACE INTO desk VALUES('a',?,?)").run(n,"{}");
  const make=()=>{const b=startBackups({db,...options});t.after(b.close);return b};
  t.after(()=>db.close());
  return {db,set,make};
}
test("copies only changed data and recognizes the latest copy after a restart",t=>{
  const directory=path.join(folder(t),"nested");
  const {set,make}=store(t,{directory});
  const b=make();
  assert.equal(b.status().files.length,0);
  set(1);
  assert.match(b.create(),/^desk-.*\.sqlite$/);
  assert.equal(b.create(),null);
  assert.equal(make().status().files.length,1);
  set(2);
  assert.equal(make().status().files.length,2);
  assert.ok(fs.readdirSync(directory).every(n=>n.endsWith("Z.sqlite")));
});
test("keeps recent copies and one per day, and leaves other files alone",t=>{
  const directory=folder(t);
  let at=Date.parse("2026-01-01T00:00Z");
  const {set,make}=store(t,{directory,recent:3,days:4,now:()=>at});
  fs.writeFileSync(path.join(directory,"notes.txt"),"keep");
  const b=make();
  for(let i=1;i<=18;i++){set(i);b.create();at+=8*3600000}
  // Six days with three copies each: newest three, then one for each of the three prior days.
  assert.deepEqual(b.status().files.map(f=>new Date(f.at).toISOString().slice(5,13)),
    ["01-06T16","01-06T08","01-06T00","01-05T16","01-04T16","01-03T16"]);
  assert.ok(fs.existsSync(path.join(directory,"notes.txt")));
});
test("a failed backup is reported and leaves no partial copy",t=>{
  const root=folder(t),directory=path.join(root,"blocked");
  const {set,make}=store(t,{directory});
  const b=make();
  set(1);
  fs.writeFileSync(directory,"a file, not a folder");
  assert.throws(()=>b.create());
  assert.ok(b.status().error);
  fs.unlinkSync(directory);
  b.create();
  assert.equal(b.status().error,null);
  assert.equal(fs.readdirSync(directory).length,1);
});
test("restore replaces one desk, keeps the replaced state and rejects stale pages",async t=>{
  const directory=folder(t);
  const server=start(":memory:",0,undefined,{backups:directory});
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin="http://127.0.0.1:"+server.address().port;
  const send=(url,body,from=origin)=>fetch(origin+"/api/"+url,{method:"POST",headers:{origin:from,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const good=async(url,body)=>{const r=await send(url,body);assert.equal(r.status,200,await r.clone().text());return r.json()};
  const status=async()=>(await fetch(origin+"/api/backups")).json();
  await good("desks",{id:"one",version:0,action:{type:"create",config}});
  const {name}=await good("backups",{command:"create"});
  await good("desks",{id:"one",version:1,action:sale("late")});
  await good("desks",{id:"two",version:0,action:{type:"create",config}});
  const restore={command:"restore",name,id:"one",version:2};
  assert.equal((await send("backups",{...restore,version:1})).status,400);
  assert.equal((await send("backups",{...restore,id:"two",version:1})).status,400);
  assert.equal((await send("backups",{...restore,name:"../desk.sqlite"})).status,400);
  assert.equal((await send("backups",restore,"http://example.com")).status,403);
  assert.equal((await status()).files.length,1);
  assert.deepEqual(await good("backups",restore),{version:3});
  let desks=await (await fetch(origin+"/api/desks")).json();
  assert.deepEqual(desks.map(d=>[d.id,d.version,d.data.sales.length]),[["one",3,0],["two",1,0]]);
  assert.equal((await send("desks",{id:"one",version:2,action:sale("stale")})).status,409);
  const {files}=await status();
  assert.equal(files.length,2);
  await good("backups",{...restore,name:files[0].name,version:3});
  desks=await (await fetch(origin+"/api/desks")).json();
  assert.equal(desks[0].data.sales[0].id,"late");
  fs.writeFileSync(path.join(directory,name),"not a database");
  assert.match(await (await send("backups",{...restore,version:4})).text(),/damaged/);
});
test("a deleted newest copy does not hide unsaved data",t=>{
  const directory=folder(t);
  const {set,make}=store(t,{directory});
  const b=make();
  set(1);const first=b.create();
  set(2);fs.unlinkSync(path.join(directory,b.create()));
  assert.match(b.create(),/^desk-/);
  assert.equal(b.status().files.length,2);
  // An older copy that already matches the desk is still enough.
  fs.unlinkSync(path.join(directory,b.status().files[0].name));
  set(1);
  assert.equal(b.create(),null);
  assert.deepEqual(b.status().files.map(f=>f.name),[first]);
});
test("restore puts the restored suppliers back under access checks",async t=>{
  const server=start(":memory:",0,undefined,{backups:folder(t)});
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin="http://127.0.0.1:"+server.address().port;
  const good=async(url,body)=>{
    const r=await fetch(origin+"/api/"+url,{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal(r.status,200,await r.clone().text());return r.json();
  };
  const watched=async()=>(await (await fetch(origin+"/api/sharing")).json()).results.map(r=>r.name);
  let version=0;
  const act=async action=>{await good("desks",{id:"one",version,action});version++};
  await act({type:"create",config});
  await act({type:"supplier",name:"West",drive:"OneDrive"});
  assert.deepEqual(await watched(),["West"]);
  const {name}=await good("backups",{command:"create"});
  await act({type:"supplierAccess",name:"West",drive:"Google Drive",editors:[]});
  await act({type:"supplier",name:"East",drive:"OneDrive"});
  assert.deepEqual(await watched(),["East"]);
  await good("backups",{command:"restore",name,id:"one",version});
  assert.deepEqual(await watched(),["West"]);
});
