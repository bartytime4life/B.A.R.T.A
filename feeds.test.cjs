const test=require("node:test");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const Ops=require("./core/operations.js");
const start=require("./server.cjs");
const config={weekStart:"2026-03-02",timeZone:"America/Chicago",name:"Desk",currency:"USD",profile:"manufacture",
  budget:0,rate:0,threshold:2,observed:2,horizon:2,capacity:{Line:480},
  calendars:[{center:"Line",shifts:[{name:"Day",day:1,start:"08:00",end:"16:00"}]}],
  products:[{name:"Kit",unit:"kit",stocked:true,approved:true,strategy:"MTS",forecast:[10,0]}],
  items:[{name:"Kit",lead:0,minutes:10,center:"Line",parts:{Part:1}},{name:"Part",cost:1,lead:0}]};
const actions=[{type:"supplier",name:"West"},{type:"purchase",item:"Part",qty:10,price:1,supplier:"West",due:1,placed:1},
  ...["carrier","supplier"].map(source=>({type:"tracking",id:1,source,reference:source+"-1"}))];
const desk=()=>actions.reduce(Ops.change,Ops.create(config));
const event=(n,eta,source="carrier")=>({source,reference:source+"-1",desk:"one",po:1,id:1,type:"delivery",
  observedAt:"2026-03-02T0"+n+":00Z",eventId:"scan-"+n,status:"delayed",eta});
const loads=d=>Ops.analyze(d).result.loads;
test("switching a supplier preserves both CSVs and ignores inactive updates",async t=>{
  const {DatabaseSync}=require("node:sqlite");
  const db=new DatabaseSync(":memory:");
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"desk-switch-"));
  let data=Ops.change(desk(),{type:"tracking",id:1,source:"supplier",provider:"csv",reference:"supplier-1"});
  let now=Date.now();
  const change=drive=>Ops.change(data,{type:"supplierAccess",name:"West",drive,editors:[]});
  assert.equal(Ops.supplierDrive(data,"West"),"OneDrive");
  assert.throws(()=>change("unknown"),/Choose OneDrive/);
  const worker=require("./connectors.cjs").startConnectors({db,directory:path.join(root,"one"),
    env:{DESK_GOOGLE_DRIVE_DIR:path.join(root,"google")},provision:true,now:()=>now,
    state:()=>[{id:"one",data}],notify(){},apply:e=>{
      data=Ops.change(data,{...e,type:"delivery",id:e.po});
    }});
  const paths=new Set();
  t.after(async()=>{
    worker.close();db.close();
    for(const file of paths){
      await fs.unlink(file);
      for(let p=path.dirname(file);p!==root&&p.startsWith(root+path.sep);p=path.dirname(p))await fs.rmdir(p);
    }
    await fs.rmdir(root);
  });
  async function poll(){
    now+=6000;
    await worker.tick();
    const {files}=worker.status();
    assert.equal(files.length,1);
    const [active]=files;
    assert.equal(active.drive,Ops.supplierDrive(data,"West"));
    assert.equal(active.state,"Ready");
    paths.add(active.file);
    return active.file;
  }
  const one=await poll();
  data=change("Google Drive");
  data=change(undefined);
  const google=await poll();
  assert.notEqual(one,google);
  await fs.appendFile(one,"supplier-1,in_transit,2026-03-02T02:00Z,2026-03-02T16:00Z\r\n");
  await fs.appendFile(google,"supplier-1,delayed,2026-03-02T01:00Z,2026-03-09T15:00Z\r\n");
  await poll();
  assert.equal(loads(data)[0].week,2);
  data=change("OneDrive");
  assert.equal(await poll(),one);
  assert.equal(loads(data)[0].week,1);
  assert.equal(data.purchases[0].updates.length,2);
  assert.match(await fs.readFile(google,"utf8"),/delayed/);
});
test("automatic desk provisioning and five-second shipment updates move production only on the linked desk",async t=>{
  const google=process.env.DESK_TEST_GOOGLE_DRIVE;
  const remote=!!google||process.env.DESK_TEST_ONEDRIVE==="remote";
  const cloud=!google&&process.env.DESK_TEST_ONEDRIVE==="1";
  const mixed=!!google||(!cloud&&!remote);
  // A checkout outside OneDrive cannot exercise Files On-Demand.
  const oneRoot=cloud||remote ? process.env.DESK_TEST_ONEDRIVE_ROOT||process.env.OneDrive||__dirname : os.tmpdir();
  const directory=await fs.mkdtemp(path.join(google||oneRoot,mixed?"desk-sync-":"desk-onedrive-"));
  const one=mixed?await fs.mkdtemp(path.join(oneRoot,"desk-onedrive-")):directory;
  const profiles=require("./profiles.js");
  const ids=[...profiles.map(p=>p.id),"control"];
  const paths=[];
  // Exercise a separate synced supplier root without needing a desktop sync client in CI.
  const feedRoot=await fs.mkdtemp(path.join(os.tmpdir(),"desk-general-"));
  const server=start(":memory:",0,null,{directory:feedRoot,provision:true,
    env:{DESK_SUPPLIER_DIR:one,DESK_GOOGLE_DRIVE_DIR:mixed?directory:undefined}});
  await once(server,"listening");
  t.after(async()=>{
    server.closeAllConnections();server.close();
    await fs.rmdir(feedRoot);
    for(const base of new Set([one,directory])){
      const names=remote&&base===directory?["original","late","early","processed","suppliers"]:["suppliers"];
      for(const name of names){
        const root=path.join(base,name);
        if(!require("node:fs").existsSync(root))continue;
        for(const file of paths){
          if(!file.startsWith(base+path.sep))continue;
          const target=path.join(root,path.relative(path.join(base,"suppliers"),file));
          await fs.unlink(target);
          await fs.rmdir(path.dirname(target));
        }
        for(const id of ids)await fs.rmdir(path.join(root,"desk-"+id));
        await fs.rmdir(root);
      }
      await fs.rmdir(base);
    }
  });
  const origin="http://127.0.0.1:"+server.address().port;
  const get=async route=>(await fetch(origin+"/api/"+route)).json();
  async function waitFor(check){
    for(let attempt=0;attempt<(remote?4500:80);attempt++){
      const result=await check();
      if(result)return result;
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    assert.fail("Timed out waiting for automatic connector update");
  }
  for(const id of ids){
    const profile=profiles.find(p=>p.id===id)??profiles[0];
    const fixture={...config,name:profile.name,profile:profile.id};
    let version=0;
    for(const action of [{type:"create",config:fixture},{...actions[0],drive:mixed?"Google Drive":"OneDrive"},{...actions[1],supplierReference:"SHARED-1"},
      {type:"supplier",name:"WEST"},{...actions[1],supplier:"WEST",supplierReference:"SHARED-1",qty:1,due:2}]){
      const response=await fetch(origin+"/api/desks",{method:"POST",headers:{origin,"Content-Type":"application/json"},
        body:JSON.stringify({id,version:version++,action})});
      assert.equal(response.status,200);
    }
  }
  const files=await waitFor(async()=>{
    const {files}=(await get("feeds")).connectors;
    return files.length===ids.length*2&&files.every(f=>f.state==="Ready")&&files;
  });
  paths.push(...files.map(f=>f.file));
  for(const f of files){
    const g=mixed&&f.supplier==="West";
    assert.equal(f.drive,g?"Google Drive":"OneDrive");
    assert.equal(path.relative(g?directory:one,f.file).split(path.sep)[0],"suppliers");
  }
  if(mixed)assert.ok((await get("sharing")).results.every(r=>r.name!=="West"));
  assert.equal(new Set(paths.map(p=>p.toLowerCase())).size,ids.length*2);
  const targets=files.filter(f=>f.desk!=="control"&&f.supplier==="West").map(f=>f.file);
  const file=targets[0];
  const header=await fs.readFile(file,"utf8");
  assert.equal(header.trim(),"reference,status,observedAt,eta");
  if(remote){
    const live=path.join(directory,"suppliers");
    for(const [name,row] of [["late","delayed,2026-03-02T01:00Z,2026-03-09T15:00Z"],["early","in_transit,2026-03-02T02:00Z,2026-03-02T16:00Z"]]){
      const stage=path.join(directory,name);
      await fs.cp(live,stage,{recursive:true});
      for(const target of targets)await fs.writeFile(path.join(stage,path.relative(live,target)),header+"SHARED-1,"+row+"\r\n");
    }
    assert.ok((await get("desks")).every(r=>loads(r.data)[0].week===1));
    console.log("Ready for remote folder changes",directory);
  }
  const update=async(status,observed,eta,expected)=>{
    const text=header+"SHARED-1,"+status+","+observed+","+eta+"\r\n";
    if(cloud){
      // Block this isolated test server until the new fixture is online-only.
      const {execFileSync}=require("node:child_process");
      for(const target of targets)require("node:fs").writeFileSync(target,text);
      const attrib=(file,...args)=>execFileSync("attrib.exe",[...args,file],{encoding:"utf8",windowsHide:true});
      const pause=()=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);
      for(let i=0;i<8;i++)pause();
      for(const target of targets)attrib(target,"-P","+U");
      const offline=()=>targets.every(target=>/^[^:]*\sO\s/.test(attrib(target)));
      for(let i=0;i<45&&!offline();i++)pause();
      assert.ok(offline(),"OneDrive did not mark the fixture offline");
      console.log(status,"online-only before polling");
    }else if(!remote)await Promise.all(targets.map(target=>fs.writeFile(target,text)));
    const records=await waitFor(async()=>{
      const desks=await get("desks");
      return desks.slice(0,-1).every(r=>r.data.purchases[0].shippingStatus===status)&&desks;
    });
    assert.deepEqual(records.map(r=>loads(r.data)[0].week),[...targets.map(()=>expected[0]),expected[1]]);
    assert.equal(records.at(-1).version,5);
    for(const {data} of records.slice(0,-1)){
      assert.equal(data.purchases[1].shippingStatus,undefined);
      if(status==="in_transit")assert.equal(loads(data)[0].shifts[0].runs[0].start,600);
    }
    assert.equal(records[0].data.purchases[1].shippingStatus,undefined);
    if(cloud)for(const file of targets){
      const attributes=require("node:child_process").execFileSync("attrib.exe",[file],{encoding:"utf8",windowsHide:true});
      assert.doesNotMatch(attributes,/^[^:]*\sO\s/);
      console.log(status,path.basename(path.dirname(path.dirname(file))),"retrieved",expected[0]);
    }
    assert.equal(await fs.readFile(file,"utf8"),text);
    if(remote)console.log(status,records.map(r=>[r.id,loads(r.data)[0].week,loads(r.data)[0].shifts[0].runs[0].start]));
    return records;
  };
  await update("delayed","2026-03-02T01:00Z","2026-03-09T15:00Z",[2,1]);
  const result=await update("in_transit","2026-03-02T02:00Z","2026-03-02T16:00Z",[1,1]);
  assert.equal(loads(result[0].data)[0].shifts[0].runs[0].start,600);
  assert.equal(result[0].data.purchases[0].updates.length,2);
});
test("DHL, private Sheets and synced CSV retrieve by reference and replan separate desks",async t=>{
  const {DatabaseSync}=require("node:sqlite");
  const db=new DatabaseSync(":memory:");
  const {startConnectors}=require("./connectors.cjs");
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"desk-direct-"));
  const credentials=path.join(directory,"test-account");
  const file=path.join(directory,"local.csv");
  const {privateKey}=require("node:crypto").generateKeyPairSync("rsa",{modulusLength:2048});
  await fs.writeFile(credentials,JSON.stringify({type:"service_account",client_email:"test@example.invalid",
    private_key:privateKey.export({type:"pkcs8",format:"pem"})}));
  const header="reference,status,observedAt,eta\n";
  await fs.writeFile(file,header+'"A,B",delayed,2026-03-02T01:00Z,2026-03-09T15:00Z');
  const connections=[
    ["freight","carrier","dhl","12345678"],["remote","supplier","sheets","S1"],["local","supplier","csv","A,B"]];
  const records=connections.map(([id,source,provider,reference])=>({id,data:Ops.change(desk(),{
    type:"tracking",id:1,source,provider,reference,sheet:"https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit"})}));
  let time=Date.now(),calls=0,grants=0;
  const request=async(url,opts)=>{
    if(String(url).startsWith("https://api-eu.dhl.com/")){
      calls++;
      assert.equal(opts.headers["DHL-API-Key"],"sample");
      assert.equal(url.searchParams.get("trackingNumber"),"12345678");
      return Response.json({shipments:[{id:"12345678",status:{statusCode:"transit",timestamp:"2026-03-02T01:00:00Z"},
        estimatedTimeOfDelivery:"2026-03-09T15:00:00Z"}]});
    }
    if(url==="https://oauth2.googleapis.com/token"){
      grants++;
      assert.equal(opts.body.get("assertion").split(".").length,3);
      return Response.json({access_token:"sample",expires_in:3600});
    }
    assert.equal(url,"https://sheets.googleapis.com/v4/spreadsheets/abcdefghijklmnop/values/Shipments!A:D");
    assert.equal(opts.headers.Authorization,"Bearer sample");
    return Response.json({values:[["reference","status","observedAt","eta"],
      ["S1","in transit","2026-03-02T03:00Z","2026-03-02T17:00Z"],
      ["S1","delayed","2026-03-02T01:00Z","2026-03-09T15:00Z"]]});
  };
  const worker=startConnectors({directory,db,env:{DESK_DHL_KEY:"sample",DESK_GOOGLE_CREDENTIALS:credentials},
    request,state:()=>records,notify(){},now:()=>time,apply:e=>{
      const record=records.find(r=>r.id===e.desk);
      record.data=Ops.change(record.data,{...e,type:"delivery",id:e.po});
    }});
  t.after(async()=>{worker.close();db.close();await fs.unlink(credentials);await fs.unlink(file);await fs.rmdir(directory)});
  await worker.tick();
  assert.deepEqual(worker.status().checks.map(c=>c.message),["Connected","Connected","Connected"]);
  assert.deepEqual(records.map(r=>loads(r.data)[0].week),[2,1,2]);
  assert.equal(loads(records[1].data)[0].shifts[0].runs[0].start,660);
  await fs.writeFile(file,header+'"A,B",in_transit,2026-03-02T02:00Z,2026-03-02T16:00Z');
  time+=61000;await worker.tick();
  assert.equal(calls,1);assert.equal(grants,1);
  assert.deepEqual(records.map(r=>loads(r.data)[0].week),[2,1,1]);
  assert.equal(records[1].data.purchases[0].updates.length,1);
  time+=360000;await worker.tick();
  assert.equal(calls,2);
  assert.equal(records[0].data.purchases[0].updates.length,1);
});
test("delays, missing ETAs, early arrivals, partial receipts and late retries",()=>{
  let d=desk();
  assert.equal(loads(d)[0].week,1);
  const late=event(1,"2026-03-09T15:00Z");
  d=Ops.change(d,late);
  assert.equal(loads(d)[0].week,2);
  assert.equal(Ops.change(d,late),d);
  assert.throws(()=>Ops.change(d,{...late,reference:"other"}));
  d=Ops.change(d,event(2,null,"supplier"));
  assert.equal(loads(d).length,0);
  d=Ops.change(d,event(3,"2026-03-23T15:00Z"));
  assert.equal(loads(d).length,0);
  d=Ops.change(d,event(4,"2026-03-02T16:00Z","supplier"));
  assert.equal(loads(d)[0].week,1);
  assert.equal(loads(d)[0].shifts[0].runs[0].start,600);
  assert.equal(Ops.change(d,event(2,null)),d);
  d=Ops.change(d,{type:"receive",id:1,qty:4,location:"Main"});
  d=Ops.change(d,event(5,"2026-03-09T15:00Z"));
  assert.deepEqual(loads(d).map(l=>l.minutes),[40,60]);
  d=Ops.change(d,{...event(6),status:"delivered",observedAt:"2026-03-02T15:00Z"});
  assert.equal(Ops.balance(d,"Part"),4);
  assert.equal(loads(d)[0].minutes,100);
  assert.equal(Ops.change(d,{...late,observedAt:"2026-03-02T18:00Z"}),d);
});
test("automatic local supplier file and HTTPS carrier polling",async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"desk-feed-"));
  const file=path.join(dir,"supplier.json");
  t.after(async()=>{await fs.rm(file,{force:true});await fs.rmdir(dir)});
  const fileData=[event(1,"2026-03-09T15:00Z","supplier")];
  await fs.writeFile(file,JSON.stringify(fileData));
  const events=[];
  const feeds=require("./feeds.cjs")({directory:dir,env:{DESK_CARRIER_URL:"https://example.invalid/updates"},
    request:async()=>new Response(JSON.stringify([event(2,"2026-03-02T15:00Z")])),
    apply:e=>events.push(e),notify(){}});
  t.after(()=>feeds.close());
  for(let i=0;i<100&&events.length<2;i++)await new Promise(r=>setTimeout(r,20));
  assert.deepEqual(events.map(e=>e.source).sort(),["carrier","supplier"]);
  await fs.writeFile(file,JSON.stringify([event(3,null,"supplier")]));
  for(let i=0;i<150&&events.length<3;i++)await new Promise(r=>setTimeout(r,25));
  assert.equal(events.at(-1).eventId,"scan-3");
});
test("authenticated push stays within desk and cannot replay into received stock",async t=>{
  const server=start(":memory:",0,null,{env:{DESK_DELIVERY_TOKEN:"test"}});
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin="http://127.0.0.1:"+server.address().port;
  const post=(route,data,key="test")=>fetch(origin+"/api/"+route,{method:"POST",headers:{origin,
    Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(data)});
  for(const id of ["one","two"]){
    let version=0;
    for(const action of [{type:"create",config},...actions])
      assert.equal((await post("desks",{id,action,version:version++})).status,200);
  }
  const late=event(1,"2026-03-09T15:00Z");
  assert.equal((await post("deliveries",late,"bad")).status,401);
  assert.equal((await post("deliveries",late)).status,200);
  assert.equal((await (await post("deliveries",late)).json()).ignored,true);
  const data=await (await fetch(origin+"/api/desks")).json();
  assert.deepEqual(data.map(r=>loads(r.data)[0].week),[2,1]);
});
