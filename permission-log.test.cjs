const test=require("node:test");
const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const permissionLog=require("./permission-log.cjs");
const {startSharing}=require("./sharing.cjs");
const {checkItem}=require("./graph.cjs");
const profiles=require("./profiles.js");
const path=require("node:path");

test("supplier search treats punctuation literally and filters before paging",t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const log=permissionLog(db);
  for(const {id} of profiles){
    for(let at=1;at<=55;at++)log.record({at,scope:"supplier",desk:id,profile:id,supplier:"Café 10%_A & B",outcome:"private",message:"ok"});
    log.record({scope:"supplier",desk:id,profile:id,supplier:"Other",outcome:"shared",message:"attention"});
  }
  log.record({scope:"connection",outcome:"offline",message:"offline"});
  const query={supplier:" FÉ 10%_a & ",profile:"crew",from:2,until:54};
  const first=log.view(query);
  assert.equal(first.history.length,50);
  assert.equal(first.alerts.length,11);
  assert.deepEqual(log.view({...query,before:first.history.at(-1).id}).history.map(e=>e.at),[3,2]);
  assert.equal(log.view({supplier:"Other",changes:true}).history.length,10);
  assert.equal(log.view({supplier:"%_%"}).history.length,0);
});

test("date windows precede paging and leave current warnings unfiltered",t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const log=permissionLog(db);
  for(let at=0;at<55;at++)log.record({at,scope:"test",profile:"crew",outcome:"private",message:"ok"});
  log.record({at:56,scope:"connection",outcome:"offline",message:"lost"});
  const range={from:"1",until:"54",profile:"crew"};
  const page=log.view(range);
  assert.equal(page.alerts.length,1);
  assert.equal(page.history[0].at,53);
  assert.equal(page.more,true);
  assert.deepEqual(log.view({...range,before:page.history.at(-1).id}).history.map(r=>r.at),[3,2,1]);
  assert.equal(log.view({...range,changes:true}).history.length,0);
  for(const from of ["",null,"NaN","54","55"])assert.throws(()=>log.view({...range,from}),/Invalid history dates/);
});

test("alerts persist, acknowledge once, escalate, recover and recur across profiles",t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  let log=permissionLog(db);
  const report=(p,outcome,source="Cloud")=>log.record({scope:"supplier",desk:p.id,profile:p.id,supplier:"same",source,outcome,message:outcome});
  for(const p of profiles){
    report(p,"private");report(p,"unknown");report(p,"shared");report(p,"shared");
  }
  assert.equal(log.view().alerts.length,10);
  const alert=log.view().alerts[0];
  assert.equal(log.acknowledge(alert.id),true);
  assert.equal(log.acknowledge(alert.id),false);
  log=permissionLog(db);
  assert.ok(log.view().alerts.find(r=>r.id===alert.id).acknowledged);
  for(const p of profiles){report(p,"local","Windows");report(p,"unknown")}
  assert.equal(log.view().alerts.length,10);
  assert.ok(log.view().alerts.every(a=>a.outcome==="shared"));
  for(const p of profiles)report(p,"private");
  assert.deepEqual(log.view().alerts,[]);
  assert.equal(log.view({changes:true}).history.filter(e=>e.transition==="Recovered").length,10);
  report(profiles[0],"shared");
  assert.equal(log.view().alerts[0].acknowledged,null);
  const page=log.view();
  assert.ok(page.more);
  assert.equal(page.history.length+log.view({before:page.history.at(-1).id}).history.length,72);
  assert.ok(log.view({profile:"crew"}).history.every(r=>r.desk==="crew"));
  assert.equal(log.view({profile:"crew",desk:"service"}).history.length,0);
});
test("live monitor detects sharing, repeated failures, lost connection and restored cloud privacy on ten desks",async t=>{
  const db=new DatabaseSync(":memory:");
  const data=profiles.map(({id})=>({id,data:{config:{name:id,profile:id},suppliers:["Pilot"]}}));
  const files=data.map(({id})=>({desk:id,supplier:"Pilot",file:path.resolve("feeds","suppliers","desk-"+id,"supplier-pilot","shipments.csv"),state:"Ready"}));
  let exposed=false,lost=false,clock=100000;
  const graph={readOnly:true,account:"",async connect(){this.account="test";return "one"},
    async verifyResume(){if(lost)throw Error("offline")},
    close(){this.account=""},
    async checkPrivate(){
      if(exposed)checkItem({Metadata:{permissions:JSON.stringify([{roles:["owner"]},{roles:["read"],link:{scope:"anonymous"}}])}});
    }};
  db.exec("CREATE TABLE graph_connection(slot INTEGER PRIMARY KEY,drive TEXT,privateOnly INTEGER);INSERT INTO graph_connection VALUES(1,'one',1)");
  const opts={db,graph,clock:()=>clock,state:()=>data,connectors:{status:()=>({files})},env:{OneDrive:process.cwd()},notify(){}};
  let app=startSharing(opts);
  t.after(()=>{app.close();db.close()});
  const settle=()=>new Promise(setImmediate);
  async function poll(){clock+=301000;await app.poll();await settle()}
  await settle();
  assert.equal(app.log.view().history.filter(e=>e.outcome==="private").length,10);
  assert.deepEqual(Object.keys(app.status().profileNames),profiles.map(p=>p.id));
  await app.command({command:"pause"});
  await assert.rejects(app.command({command:"probe"}),/Resume monitoring/);
  await poll();
  assert.equal(app.log.view().history.length,11);
  await app.command({command:"resume"});await settle();
  assert.equal(app.status().lastProbe,clock);
  assert.equal(app.log.view().history.length,22);
  await app.command({command:"pause"});
  clock+=1800000;await app.poll();await settle();
  assert.equal(app.status().pausedUntil,0);
  assert.equal(app.log.view().history.length,33);
  await app.command({command:"probe"});await settle();
  assert.equal(app.log.view().history.length,44);
  exposed=true;await poll();await poll();
  assert.equal(app.log.view().alerts.length,10);
  assert.ok(app.log.view().alerts.every(e=>e.outcome==="shared"));
  lost=true;await poll();
  assert.equal(app.log.view().alerts.length,11);
  assert.equal(app.log.view().alerts[0].outcome,"offline");
  app.close();lost=false;exposed=false;app=startSharing(opts);await settle();
  assert.equal(app.log.view().alerts.length,0);
  assert.equal(app.log.view({changes:true}).history.filter(e=>e.transition==="Recovered").length,11);
  assert.equal(app.status().intervalMinutes,5);
  for(const minutes of [0,"1",3,999,null])await assert.rejects(app.command({command:"interval",minutes}),/Invalid monitoring/);
  await app.command({command:"pause"});
  await app.command({command:"interval",minutes:1});
  clock+=181000;
  await app.poll();
  assert.ok(app.status().pausedUntil);
  assert.equal(app.status().overdue,false);
  await app.command({command:"resume"});await settle();
  for(const minutes of [1,2,5,10,15]){
    await app.command({command:"interval",minutes});
    const previous=app.status().lastProbe;
    clock+=minutes*60000-1;
    await app.poll();await settle();
    assert.equal(app.status().lastProbe,previous);
    clock++;await app.poll();await settle();
    assert.equal(app.status().lastProbe,clock);
    assert.equal(app.log.view().history.slice(0,10).filter(e=>e.outcome==="private").length,10);
  }
  app.close();app=startSharing(opts);await settle();
  assert.equal(app.status().intervalMinutes,15);
  clock+=45*60000;
  assert.equal(app.status().overdue,false);
  clock++;
  assert.equal(app.status().overdue,true);
  await app.command({command:"probe"});await settle();
  assert.equal(app.status().overdue,false);
});
