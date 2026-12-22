const test=require("node:test");
const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const {startSharing,reconcile}=require("./sharing.cjs");
const Ops=require("./core/operations.js");
const path=require("node:path");
const fs=require("node:fs/promises");
const start=require("./server.cjs");
const {once}=require("node:events");
const config={name:"Example",currency:"USD",profile:"manufacture",budget:0,rate:0,threshold:2,
  observed:2,horizon:2,capacity:{Line:480},products:[{name:"Kit",unit:"kit",stocked:true,approved:true,strategy:"MTS",forecast:[10,0]}],
  items:[{name:"Kit",lead:0,minutes:10,center:"Line",parts:{}}]};

const email="buyer@example.invalid";
test("cloud monitoring fails closed on links, extra recipients or missing evidence",()=>{
  const {checkItem,loginLink}=require("./graph.cjs");
  const item=rows=>({Metadata:{permissions:JSON.stringify(rows)}});
  const personal={roles:["owner"],grantedTo:{user:{id:"owner-id"}},link:{webUrl:"https://example.invalid"}};
  assert.equal(checkItem(item([personal])),"owner-id");
  assert.throws(()=>checkItem(item([{...personal,link:{scope:"anonymous"}}])));
  assert.throws(()=>checkItem(item([personal,{roles:["read"]}])));
  for(const value of [{},item([]),item([{roles:["read"]}]),item([{roles:["owner"]},{roles:["write"]}]),
    item([{roles:["owner"],link:{scope:"anonymous"}}])])assert.throws(()=>checkItem(value));
  assert.equal(loginLink("http://other.local:53682/auth?state=invalid"),undefined);
  assert.equal(loginLink("http://127.0.0.1:53682/auth?state=test"),"http://127.0.0.1:53682/auth?state=test");
});
test("read-only connector checks every folder after restart with no sharing calls",async t=>{
  const db=new DatabaseSync(":memory:"),profiles=require("./profiles.js");
  const data=profiles.map(({id})=>({id,data:{suppliers:["Pilot"],supplierAccess:[{name:"Pilot",editors:[email]}]}}));
  const files=data.map(({id})=>({desk:id,supplier:"Pilot",file:path.resolve("feeds","suppliers","desk-"+id,"supplier-pilot","shipments.csv"),state:"Ready"}));
  const calls=[];
  const graph={readOnly:true,account:"",async connect(notify,personal,prior,privateOnly){
    assert.equal(privateOnly,true);assert.equal(prior,"rclone:expected");this.account="Cloud monitoring";return prior;
  },async checkPrivate(folder){calls.push(folder)},close(){this.account=""}};
  const opts={db,graph,state:()=>data,connectors:{status:()=>({files})},env:{OneDrive:process.cwd()},notify(){}};
  db.exec("CREATE TABLE graph_connection(slot INTEGER PRIMARY KEY,drive TEXT,privateOnly INTEGER); INSERT INTO graph_connection VALUES(1,'rclone:expected',1)");
  t.after(()=>db.close());
  for(let i=0;i<2;i++){
    calls.length=0;
    const app=startSharing(opts);
    try{
      await new Promise(setImmediate);
      assert.equal(new Set(calls).size,10);
      assert.equal(app.status().results.filter(r=>r.verified).length,10);
      assert.ok(app.status().resumeVerified);
    }finally{app.close()}
  }
});
test("private audit covers all profiles, resumes the same drive and never sends invitations",async t=>{
  const db=new DatabaseSync(":memory:"),graph=drive();
  const root=await fs.mkdtemp(path.join(require("node:os").tmpdir(),"desk-private-"));
  const directory=path.join(root,"feeds");await fs.mkdir(directory);
  const attempts=[],queries=[];
  let driveId="one";
  graph.connect=async(notify,personal,expected)=>{
    attempts.push({personal,expected});graph.account="test";return driveId;
  };
  const request=graph.request;
  graph.request=async(method,url,body)=>{queries.push(url);return request(method,url,body)};
  const opts={db,directory,env:{OneDrive:root},connectors:{status:()=>({files:[]})},graph,notify(){},
    state:()=>[{id:"one",data:{supplierAccess:[{name:"West",editors:[email]}]}}]};
  let app=startSharing(opts);
  t.after(async()=>{app.close();db.close();await fs.rmdir(directory);await fs.rmdir(root)});
  const result=await app.command({command:"private"});
  assert.equal(result.audit.filter(r=>r.verified).length,10);
  assert.equal(new Set(queries.filter(q=>q.startsWith("root:/"))).size,10);
  assert.equal(result.privateOnly,true);
  assert.deepEqual(graph.writes,[]);
  assert.deepEqual(await fs.readdir(directory),[]);
  app.close();app=startSharing(opts);await new Promise(setImmediate);
  assert.equal(attempts.at(-1).expected,"one");
  assert.equal(app.status().account,"test");
  assert.equal(app.status().privateOnly,true);
  app.close();driveId="other";app=startSharing(opts);await new Promise(setImmediate);
  assert.equal(app.status().account,"");
  assert.match(app.status().error,/account changed/);
  await app.command({command:"disconnect"});app.close();
  app=startSharing(opts);await new Promise(setImmediate);
  assert.equal(attempts.length,3);
  assert.deepEqual(graph.writes,[]);
});
const owner={roles:["owner"]};
const editor=(id,email)=>({id,roles:["write"],grantedToV2:{user:{email}}});
function drive(){
  const acl=[owner],file=[owner],writes=[];
  let n=0;
  async function request(method,url,body){
    if(method!=="GET")writes.push({method,url,body});
    if(url.startsWith("root:/"))return {folder:{},parentReference:{driveId:"drive"},id:"folder"};
    if(url==="items/folder/children")return {value:[{id:"csv",name:"shipments.csv",file:{}}]};
    if(url==="items/csv/permissions")return {value:file};
    if(url==="items/folder/permissions")return {value:acl};
    if(url==="items/folder/invite"){
      const added=editor(String(++n),body.recipients[0].email);
      acl.push(added);
      return {value:[added]};
    }
    if(method==="DELETE"){
      const index=acl.findIndex(p=>p.id===url.split("/").at(-1));
      assert.ok(index>0);
      acl.splice(index,1);return;
    }
    throw Error(url);
  }
  return {acl,file,writes,request,account:"",async connect(){this.account="test"},close(){this.account=""}};
}
test("folder grants are idempotent and only app-created editors are removed",async()=>{
  const g=drive(),state={managed:[]},existing="external@example.invalid";
  g.acl.push(editor("prior",existing));
  const run=list=>reconcile(g.request,"supplier",list,state,()=>{});
  await run([existing,email]);await run([existing,email]);
  assert.equal(g.writes.length,1);
  assert.deepEqual(g.writes[0].body,{recipients:[{email}],roles:["write"],requireSignIn:true,sendInvitation:false});
  await run([existing]);
  assert.equal(g.writes[1].url,"items/folder/permissions/1");
  await assert.rejects(run([]),/Unexpected/);
  assert.equal(g.writes.length,2);
  await assert.rejects(reconcile(g.request,"supplier",[email],{identity:"wrong",managed:[]},()=>{}),/changed/);
});
test("unexpected access on folder or CSV blocks grants and missing readback fails verification",async()=>{
  for(const key of ["acl","file"]){
    const g=drive();
    g[key].push({link:{scope:"anonymous"},roles:["write"]});
    await assert.rejects(reconcile(g.request,"folder",[email],{managed:[]},()=>{}),/Unexpected/);
    assert.equal(g.writes.length,0);
  }
  const g=drive();
  const request=(method,...args)=>method==="POST"?{value:[editor("missing",email)]}:g.request(method,...args);
  await assert.rejects(reconcile(request,"folder",[email],{managed:[]},()=>{}),/not verified/);
});
test("roster validation and disconnected edits, sign-in, sync and removal",async t=>{
  const graph=drive(),db=new DatabaseSync(":memory:");
  const id="one",name="West";
  let data=Ops.change(Ops.create(config),{type:"supplier",name,editors:[email.toUpperCase()]});
  const edit=editors=>Ops.change(data,{type:"supplierAccess",name,editors});
  assert.throws(()=>edit(["bad"]),/valid email/);
  assert.throws(()=>edit([email,email.toUpperCase()]),/duplicate/);
  const file=path.resolve("feeds/suppliers/desk-one/supplier-west/shipments.csv");
  const connectors={status:()=>({files:[{desk:id,supplier:name,file,state:"Ready"}]})};
  const app=startSharing({db,connectors,graph,state:()=>[{id,data}],env:{OneDrive:process.cwd()},notify(){}});
  t.after(()=>{app.close();db.close()});
  app.enqueue(id,name);
  assert.equal(graph.writes.length,0);
  await app.command({command:"connect"});
  await new Promise(setImmediate);
  assert.equal(app.status().results[0].verified,true);
  assert.equal(graph.writes[0].body.recipients[0].email,email);
  data=edit([]);app.enqueue(id,name);
  await new Promise(setImmediate);
  assert.equal(app.status().results[0].verified,true);
  assert.equal(graph.acl.length,1);
  await assert.rejects(app.command({command:"verify",id:"other",name}),/Unknown/);
});
test("local server provisions, signs in, verifies and removes an editor through the app API",async t=>{
  const graph=drive(),root=await fs.mkdtemp(path.join(require("node:os").tmpdir(),"desk-access-"));
  const directory=path.join(root,"feeds");
  const server=start(":memory:",0,null,{directory,env:{OneDrive:root},graph,provision:true});
  await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  const get=async route=>(await fetch(origin+"/api/"+route)).json();
  const post=async(route,data)=>{
    const response=await fetch(origin+"/api/"+route,{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(data)});
    assert.equal(response.status,200,await response.text());
  };
  async function waitFor(check){
    for(let i=0;i<100;i++){
      if(await check())return;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    assert.fail("Timed out waiting for supplier verification");
  }
  t.after(async()=>{
    server.closeAllConnections();server.close();
    await once(server,"close");
    if(path.dirname(root)===require("node:os").tmpdir()&&path.basename(root).startsWith("desk-access-"))
      await fs.rm(root,{recursive:true,force:true});
  });
  const id="service",name="North";
  await post("desks",{id,version:0,action:{type:"create",config}});
  await post("desks",{id,version:1,action:{type:"supplier",name,editors:[email]}});
  await waitFor(async()=>(await get("feeds")).connectors.files[0]?.state==="Ready");
  await post("sharing",{command:"connect"});
  await waitFor(async()=>(await get("sharing")).results[0]?.verified);
  assert.equal(graph.acl.length,2);
  await post("desks",{id,version:2,action:{type:"supplierAccess",name,editors:[]}});
  await waitFor(async()=>(await get("sharing")).results[0]?.message==="Owner only verified");
  assert.equal(graph.acl.length,1);
  await post("sharing",{command:"disconnect"});
  assert.equal((await get("sharing")).account,"");
});
