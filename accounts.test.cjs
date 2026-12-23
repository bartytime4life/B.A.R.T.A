const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {once}=require("node:events");
const {execFileSync}=require("node:child_process");
const {DatabaseSync}=require("node:sqlite");
const {startAccounts,difference,roles}=require("./accounts.cjs");
const start=require("./server.cjs");
const spec=JSON.parse(fs.readFileSync(path.join(__dirname,"docs","alignment","roles.json"),"utf8"));
const config={name:"People",unit:"unit",profile:"manufacture",stocked:true,currency:"USD",observed:4,threshold:1.5,
  strategy:"MTO",approved:false,budget:1e6,rate:6000,forecast:[0,0,0,0],capacity:{Shop:1000},
  items:[{name:"Kit",lead:0,minutes:10,center:"Shop",parts:{}}]};
const sale=id=>({type:"sale",source:"Shop",id,item:"Kit",qty:1,week:2,price:100});
const secret="correct horse battery";
async function open(t,options={},name){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-people-")),file=name?path.join(root,name):":memory:";
  const keyFile=path.join(root,"desk.key");
  const server=start(file,0,"pos-token",{keyFile,backups:path.join(root,"backups"),env:{DESK_DELIVERY_TOKEN:"feed-token"},...options});
  await once(server,"listening");
  // The database closes with the server. Windows cannot delete it before then.
  t.after(async()=>{server.closeAllConnections();server.close();await once(server,"close");fs.rmSync(root,{recursive:true,force:true})});
  const origin="http://127.0.0.1:"+server.address().port;
  const person=()=>{
    let cookie="";
    return async(url,body,headers={})=>{
      const r=await fetch(origin+"/api/"+url,{method:body?"POST":"GET",body:body&&JSON.stringify(body),
        headers:{origin,"Content-Type":"application/json",cookie,...headers}});
      const set=r.headers.get("set-cookie");
      if(set){assert.match(set,/HttpOnly; SameSite=Strict/);cookie=set.split(";")[0]}
      return {status:r.status,body:await r.json()};
    };
  };
  return {origin,person,file,key:()=>fs.readFileSync(keyFile,"utf8")};
}

test("roles are the shared ones",()=>{
  for(const r of Object.keys(roles))assert.ok(spec.roles[r].desk,r);
});
test("without accounts the desk stays open and still records changes",async t=>{
  const {person}=await open(t),any=person();
  assert.deepEqual((await any("session")).body.required,false);
  assert.equal((await any("desks",{id:"one",version:0,action:{type:"create",config}})).status,200);
  assert.equal((await any("desks",{id:"one",version:1,action:sale("a")})).status,200);
  assert.equal((await any("desks",{id:"one",version:2,action:sale("a")})).body.duplicate,true);
  const {changes}=(await any("changes?desk=one")).body;
  assert.deepEqual(changes.map(c=>[c.user_name,c.record_type,c.record_id,c.action]),
    [["Not signed in","demand_signal","DS-0001","sale"],["Not signed in","desk","one","create"]]);
  assert.deepEqual(changes[0].before,{sales:{}});
  assert.equal(changes[0].after.sales["DS-0001"].qty,1);
  for(const f of spec.change_record.fields)assert.ok(f in changes[0],f);
  assert.ok(spec.change_record.source_kinds.includes(changes[0].source.kind));
});
test("the first account turns on sign-in, and roles decide who can do what",async t=>{
  const {person,key}=await open(t),pat=person(),rex=person(),ada=person(),none=person();
  await pat("desks",{id:"one",version:0,action:{type:"create",config}});
  assert.equal((await pat("accounts",{command:"create",name:"Pat",password:"short"})).status,400);
  assert.deepEqual((await pat("accounts",{command:"create",name:"Pat",password:secret,roles:["buyer"]})).body.user.roles,["planner","site_admin"]);
  for(const url of ["desks","changes?desk=one","backups","sharing","permissions","feeds","events","accounts"])assert.equal((await none(url)).status,401,url);
  assert.equal((await none("accounts",{command:"create",name:"Eve",password:secret})).status,401);
  assert.equal((await none("desks",{id:"one",version:1,action:sale("x")})).status,401);
  assert.equal((await none("session")).body.user,null);
  const add=(name,list)=>pat("accounts",{command:"create",name,password:secret,roles:list});
  assert.equal((await add("Rex",["receiver"])).status,200);
  assert.equal((await add("Ada",["site_admin"])).status,200);
  assert.equal((await add("REX",["planner"])).status,400);
  assert.equal((await add("Max",["owner"])).status,400);
  for(const [who,name] of [[rex,"rex"],[ada,"Ada"]])assert.equal((await who("session",{name,password:secret})).status,200);
  assert.equal((await rex("desks")).status,200);
  for(const [url,body] of [["desks",{id:"one",version:1,action:sale("x")}],["backups",{command:"create"}],["sharing",{command:"pause"}],
    ["accounts",{command:"create",name:"Eve",password:secret,roles:["planner"]}],["accounts",{command:"update",id:"u-2",roles:["site_admin"]}],
    ["accounts",{command:"password",id:"u-1",password:secret}]])assert.equal((await rex(url,body)).status,403,url);
  assert.equal((await rex("accounts")).status,403);
  assert.equal((await ada("desks",{id:"one",version:1,action:sale("x")})).status,403);
  assert.equal((await ada("backups",{command:"create"})).status,200);
  assert.equal((await pat("desks",{id:"one",version:1,action:sale("x")})).status,200);
  assert.equal((await pat("changes?desk=one")).body.changes[0].user_name,"Pat");
  assert.ok((await pat("changes?desk=one")).body.changes.some(c=>c.record_type==="user"));
  assert.ok(!(await rex("changes?desk=one")).body.changes.some(c=>c.record_type==="user"));
  // The tray's key reaches alerts and backups only.
  const tray={"X-Desk-Key":key()};
  for(const url of ["sharing","permissions","backups"])assert.equal((await none(url,undefined,tray)).status,200,url);
  assert.equal((await none("sharing",{command:"pause"},tray)).status,200);
  assert.equal((await none("backups",{command:"restore",name:"x",id:"one",version:2},tray)).status,403);
  assert.equal((await none("desks",undefined,tray)).status,401);
  assert.equal((await none("sharing",undefined,{"X-Desk-Key":"0".repeat(64)})).status,401);
  // Registers and feeds keep using their tokens.
  assert.equal((await none("pos",{id:"one",action:sale("p")},{Authorization:"Bearer pos-token"})).status,200);
  assert.equal((await none("pos",{id:"one",action:sale("q")})).status,401);
  assert.equal((await pat("changes?desk=one")).body.changes.find(c=>c.source.name==="pos").user_name,"Register · Shop");
  // Closing an account or changing a password ends the session at once.
  assert.equal((await pat("accounts",{command:"update",id:"u-2",roles:["receiver"],active:false})).status,200);
  assert.equal((await rex("desks")).status,401);
  assert.equal((await rex("session",{name:"Rex",password:secret})).status,401);
  assert.equal((await pat("accounts",{command:"password",id:"u-3",password:"another password"})).status,200);
  assert.equal((await ada("desks")).status,401);
  assert.equal((await pat("accounts",{command:"password",current:"nope",password:"my new password"})).status,403);
  assert.equal((await pat("accounts",{command:"password",current:secret,password:"my new password"})).status,200);
  assert.equal((await pat("desks")).status,200);
  await pat("accounts",{command:"update",id:"u-3",roles:["buyer"]});
  assert.match((await pat("accounts",{command:"update",id:"u-1",roles:["planner"]})).body,/at least one active site admin/);
  assert.deepEqual((await pat("session")).body.user.roles,["planner","site_admin"]);
  await pat("session",{command:"out"});
  assert.equal((await pat("desks")).status,401);
  const text=JSON.stringify((await none("session")).body);
  assert.ok(!text.includes("password"));
});
test("repeated wrong passwords are slowed down and idle sessions end",async()=>{
  const db=new DatabaseSync(":memory:");
  let at=Date.parse("2026-12-22T00:00Z");
  const people=startAccounts({db,now:()=>at}),open=people.identify({headers:{}});
  const {token}=await people.command(open,{command:"create",name:"Zoë  Pat",password:secret});
  const req={headers:{cookie:"other=1; desk_session="+token}};
  assert.equal(people.identify(req).name,"Zoë Pat");
  for(let i=0;i<5;i++)await assert.rejects(people.signIn({name:"Zoë Pat",password:"wrong"}),{status:401});
  await assert.rejects(people.signIn({name:"Zoë Pat",password:secret}),{status:429});
  at+=61000;
  assert.equal((await people.signIn({name:" zoë pat ",password:secret})).user.id,"u-1");
  at+=13*3600000;
  assert.equal(people.identify(req),null);
  const race=await Promise.allSettled([1,2].map(n=>startAccounts({db:new DatabaseSync(":memory:")}).command(open,{command:"create",name:"N"+n,password:secret})));
  assert.ok(race.every(r=>r.status==="fulfilled"));
  db.close();
});
test("change records cannot be edited, deleted or undone by a restore",async t=>{
  const {person}=await open(t),any=person();
  await any("desks",{id:"one",version:0,action:{type:"create",config}});
  const {name}=(await any("backups",{command:"create"})).body;
  await any("desks",{id:"one",version:1,action:sale("a")});
  assert.equal((await any("backups",{command:"restore",name,id:"one",version:2})).status,200);
  const {changes}=(await any("changes?desk=one")).body;
  assert.deepEqual(changes.map(c=>c.action),["restore","sale","create"]);
  assert.equal(changes[0].before.sales["DS-0001"].id,"a");
  const db=new DatabaseSync(":memory:"),people=startAccounts({db});
  people.record({id:null,name:"Test"},{type:"desk",id:"one",action:"x"});
  assert.throws(()=>db.exec("UPDATE change_record SET user_name='Else'"),/cannot be edited/);
  assert.throws(()=>db.exec("DELETE FROM change_record"),/cannot be deleted/);
  db.close();
});
test("the record shows only what changed",()=>{
  assert.equal(difference({a:1},{a:1}),null);
  const plain=v=>JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(difference({a:1,items:[{name:"A",qty:1},{name:"B",qty:2}]},{a:1,items:[{name:"B",qty:3},{name:"C",qty:1}]})),
    [{items:{A:{name:"A",qty:1},B:{qty:2}}},{items:{B:{qty:3},C:{name:"C",qty:1}}}]);
  assert.deepEqual(plain(difference({f:[0,1]},{f:[0,2]})),[{f:[0,1]},{f:[0,2]}]);
});
test("a forgotten password can be reset on the desk's computer",async t=>{
  const {person,file}=await open(t,{},"desk.sqlite"),pat=person(),env={...process.env,DESK_DB:file};
  await pat("accounts",{command:"create",name:"Pat",password:secret});
  const run=(...args)=>execFileSync(process.execPath,["accounts.cjs",...args],{cwd:__dirname,env,encoding:"utf8",stdio:"pipe"});
  assert.throws(()=>run("reset","Nobody"),/Accounts: Pat/);
  const password=run("reset","pat").match(/New password for pat: (\S+)/)[1];
  assert.equal((await pat("desks")).status,401);
  assert.equal((await pat("session",{name:"Pat",password})).status,200);
});
