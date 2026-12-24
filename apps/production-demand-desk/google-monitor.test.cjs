const test=require("node:test");
const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs/promises");
const path=require("node:path");
const profiles=require("./profiles.js");
const {startSharing}=require("./sharing.cjs");
const {inspect}=require("./google-permissions.cjs");
const google="Google Drive";
test("renewal metadata stays private and transient errors do not request sign-in",()=>{
  const {tokenExpiry,driveError}=require("./google-permissions.cjs");
  const expiry="2026-12-22T18:00:00Z";
  const ini=token=>"[other]\r\ntoken = {}\r\n[deskgoogle]\r\ntoken = "+JSON.stringify(token)+"\r\n";
  assert.equal(tokenExpiry(ini({expiry,refresh_token:"example"})),Date.parse(expiry));
  assert.throws(()=>tokenExpiry(ini({expiry})),e=>e.reauthorize);
  assert.throws(()=>tokenExpiry("[deskgoogle]\n[other]\ntoken = {}"),e=>e.reauthorize);
  assert.throws(()=>tokenExpiry("[deskgoogle]\ntoken = confidential"),/Cannot read Google Drive renewal status/);
  for(const detail of ["invalid_grant","Token has been expired or revoked.","empty token found","no refresh token"]){
    const e=driveError(1,detail+" confidential");
    assert.ok(e.reauthorize);
    assert.doesNotMatch(e.message,/confidential/);
  }
  for(const detail of ["timeout","429","temporarily_unavailable","503","connection refused"])
    assert.ok(!driveError(1,detail).reauthorize);
});

test("scheduled refresh, account-wide escalation, deduplication and all-profile recovery",async t=>{
  const db=new DatabaseSync(":memory:"),log=require("./permission-log.cjs")(db);
  const state=()=>profiles.map(({id})=>({id,data:{config:{profile:id},suppliers:["West"],supplierAccess:[{name:"West",drive:google}]}}));
  const files=profiles.map(({id})=>({desk:id,supplier:"West",drive:google,file:path.resolve(id,"shipments.csv")}));
  let now=1000000,expiry=now+500,mode="",count=0;
  const denied=()=>require("./google-permissions.cjs").driveError(1,"invalid_grant private");
  const client={mount:path.resolve("."),close(){},async expiry(){return expiry},async connect(){return "user"},
    async probe(){
      if(mode==="network")throw Error("Offline");
      if(mode==="revoked")throw denied();
      if(expiry<=now)expiry=now+3600000;
      return "user";
    },async checkPrivate(){if(++count===5&&mode==="midway")throw denied()}};
  const start=()=>require("./google-monitor.cjs")({db,state,client,log,clock:()=>now,notify(){},
    connectors:{status:()=>({files})},settings:()=>({minutes:5,paused:false})});
  let monitor=start();
  t.after(()=>{monitor.close();db.close()});
  const step=async next=>{now+=300001;mode=next;count=0;await monitor.poll()};
  await monitor.command("connect");
  await step("ok");
  assert.equal(monitor.status().lastRenewal,now);
  assert.equal(monitor.status().expiresAt,expiry);
  assert.equal(count,10);
  await step("network");
  assert.equal(log.view().alerts[0].outcome,"offline");
  await step("revoked");
  const incident=log.view().alerts[0];
  assert.equal(incident.outcome,"reauthorize");
  assert.equal(monitor.status().needsSignIn,true);
  assert.equal(monitor.status().results.length,0);
  monitor.close();monitor=start();
  await step("midway");
  assert.equal(count,5);
  assert.deepEqual(log.view().alerts.map(a=>a.id),[incident.id]);
  assert.doesNotMatch(JSON.stringify(log.view()),/invalid_grant| private"/);
  await step("ok");
  assert.equal(monitor.status().needsSignIn,false);
  assert.equal(monitor.status().results.filter(r=>r.verified).length,10);
  assert.equal(log.view().alerts.length,0);
  assert.equal(log.view({changes:true}).history[0].transition,"Recovered");
});
test("dedicated OAuth requires desktop credentials and metadata-only access",()=>{
  const {desktopClient}=require("./google-permissions.cjs");
  const installed={client_id:"123-demo.apps.googleusercontent.com",client_secret:"sample",redirect_uris:["http://localhost"]};
  assert.throws(()=>desktopClient({web:installed}));
  assert.throws(()=>desktopClient({installed:{...installed,client_secret:""}}));
  const env=desktopClient({installed});
  assert.equal(env.RCLONE_CONFIG_DESKGOOGLE_CLIENT_ID,installed.client_id);
  assert.equal(env.RCLONE_CONFIG_DESKGOOGLE_SCOPE,"drive.metadata.readonly");
  const {validateGoogleRequest}=require("./google-permissions.cjs");
  const url="https://accounts.google.com/o/oauth2/auth?client_id="+installed.client_id+
    "&scope=https://www.googleapis.com/auth/drive.metadata.readonly&response_type=code&redirect_uri=http://127.0.0.1:53682/";
  validateGoogleRequest(url,installed.client_id);
  assert.throws(()=>validateGoogleRequest(url,"shared-client"));
  assert.throws(()=>validateGoogleRequest(url.replace(".metadata.readonly",""),installed.client_id));
  assert.throws(()=>validateGoogleRequest(url+"&scope=other",installed.client_id));
});

test("Google Drive metadata requires an explicit owner and rejects sharing or missing evidence",()=>{
  const owner="owner@example.invalid";
  const grant={role:"owner",type:"user",emailAddress:owner};
  const item=rows=>({ID:"item",Metadata:{owner,permissions:JSON.stringify(rows)}});
  assert.equal(inspect(item([grant]),"CSV"),owner);
  for(const type of ["domain","group","anyone","user"]){
    for(const role of ["reader","commenter","writer"]){
      assert.throws(()=>inspect(item([grant,{role,type}]),"CSV"),e=>e.sharing&&e.subject==="CSV");
    }
  }
  for(const rows of [undefined,[],[{}],[grant,grant],[{...grant,deleted:true}],[{...grant,emailAddress:"other"}]])
    assert.throws(()=>inspect(item(rows),"CSV"),/could not be confirmed/);
});

test("Google Drive checks, incidents, restart and recovery stay separate across all profiles",async t=>{
  const db=new DatabaseSync(":memory:");
  const mount=await fs.mkdtemp(path.join(require("node:os").tmpdir(),"desk-google-"));
  const directory=path.join(mount,"Desk");
  await fs.mkdir(directory);
  const state=()=>profiles.map(({id})=>({id,data:{config:{name:id,profile:id},suppliers:["West","East"],
    supplierAccess:[{name:"West",drive:google,editors:[]}]}}));
  const files=profiles.map(({id})=>({desk:id,supplier:"West",drive:google,
    file:path.join(directory,"suppliers","desk-"+id,"supplier-west","shipments.csv")}));
  let mode="ok",calls=0,stamp=1000000;
  const googleClient={mount,directory,async connect(){return "identity"},close(){},
    async probe(){return mode==="changed"?"other":"identity"},
    async checkPrivate(relative){
      calls++;
      assert.match(relative,/^Desk\/(permission-review-[^/]+\/)?suppliers\/desk-[a-z]+\/supplier-/);
      if(mode==="shared")throw Object.assign(Error("Shared"),{sharing:true,subject:"Shipment CSV"});
      if(mode==="unknown")throw Error("Missing evidence");
    }};
  const start=()=>startSharing({db,googleClient,clock:()=>stamp,state,connectors:{status:()=>({files})},
    graph:{readOnly:true,close(){}},notify(){}});
  let app=start();
  t.after(async()=>{app.close();db.close();await fs.rmdir(directory);await fs.rmdir(mount)});
  const wait=async()=>{
    for(let n=0;n<300&&app.status().google.busy;n++)await new Promise(r=>setTimeout(r,10));
    assert.equal(app.status().google.busy,false);
  };
  const go=async command=>{await app.command({command});await wait()};
  await go("google-connect");
  assert.equal(app.status().google.results.filter(r=>r.verified).length,10);
  assert.equal(app.log.view().alerts.length,0);
  await go("google-audit");
  assert.equal(app.status().google.audit.filter(r=>r.verified).length,10);
  mode="shared";
  await go("google-probe");
  const alerts=app.log.view().alerts;
  assert.equal(alerts.length,10);
  assert.ok(alerts.every(r=>r.source===google&&r.outcome==="shared"&&r.supplier==="West"));
  assert.ok(app.log.acknowledge(alerts[0].id));
  for(const r of alerts)app.log.record({...r,source:"Cloud",outcome:"private",message:"OneDrive only"});
  assert.equal(app.log.view().alerts.length,10);
  mode="unknown";
  await go("google-probe");
  assert.equal(app.log.view().alerts.filter(r=>r.outcome==="shared").length,10);
  assert.equal(app.log.view().alerts.filter(r=>r.acknowledged).length,1);
  await go("pause");
  const before=calls;
  stamp+=600000;app.poll();await wait();
  assert.equal(calls,before);
  mode="changed";await go("resume");
  assert.equal(app.status().google.connected,false);
  assert.equal(app.log.view().alerts.filter(r=>r.outcome==="offline").length,1);
  mode="ok";app.close();app=start();await wait();
  assert.equal(app.status().google.connected,true);
  assert.equal(app.log.view().alerts.length,0);
  assert.equal(app.log.view({changes:true}).history.filter(r=>r.transition==="Recovered"&&r.scope==="supplier").length,10);
  mode="unknown";stamp+=300001;app.poll();await wait();
  assert.equal(app.log.view().alerts.filter(r=>r.outcome==="unknown").length,10);
});
