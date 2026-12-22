if(require.main===module&&process.env.DESK_LOG)require("./log.cjs")(process.env.DESK_LOG);
const http=require("node:http");
const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs");
const path=require("node:path");
const Ops=require("./core/operations.js");
const assets=["index.html","planning.html","planning.js","profiles.js","operations.html","desk.js","permissions.js","desk.css","core/operations.js","core/plan.js","core/level.js","core/calendar.js","core/time.js"];

function start(file,port,token,options={}){
  const db=new DatabaseSync(file);
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='business'").get())
    db.exec(fs.readFileSync(path.join(__dirname,"core/schema.sql"),"utf8"));
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS desk(
      id TEXT PRIMARY KEY REFERENCES business(id), version INTEGER NOT NULL, data TEXT NOT NULL
    ) STRICT;`);
  const backups=require("./backups.cjs").startBackups({db,directory:options.backups});
  // Number desks saved by an older version. The startup backup above keeps the original.
  for(const {id,data} of db.prepare("SELECT id,data FROM desk").all()){
    try{
      const old=JSON.parse(data),next=Ops.upgrade(old);
      if(next!==old)db.prepare("UPDATE desk SET data=?,version=version+1 WHERE id=?").run(JSON.stringify(next),id);
    }catch(e){console.error("Could not add IDs to desk "+id+": "+e.message)}
  }
  const clients=new Set();
  const notify=()=>{for(const c of clients)c.write("data: sync\n\n")};
  function applyDelivery(event){
    const {desk,po}=event;
    if(typeof desk!=="string"||!Number.isSafeInteger(po))throw Error("Desk and PO required");
    const row=db.prepare("SELECT version,data FROM desk WHERE id=?").get(desk);
    if(!row)throw Error("Unknown desk");
    const old=JSON.parse(row.data);
    const purchase=old.purchases.find(p=>p.id===po);
    if(event.provider==="csv"&&event.drive&&event.drive!==Ops.supplierDrive(old,purchase?.supplier))
      return {ignored:true};
    if(purchase&&(purchase.cancelled||purchase.received===purchase.qty||
      purchase.lastUpdate>=Date.parse(event.observedAt)))return {ignored:true};
    const data=Ops.change(old,{...event,id:po,type:"delivery"});
    if(old===data)return {ignored:true};
    if(!db.prepare("UPDATE desk SET data=?,version=version+1 WHERE id=? AND version=?")
      .run(JSON.stringify(data),desk,row.version).changes)throw Error("Concurrent update. Retry event.");
    notify();
    return {version:row.version+1};
  }
  const external=event=>applyDelivery({...event,provider:"feed"});
  const feeds=require("./feeds.cjs")({...options,apply:external,notify});
  const deliveryToken=options.env?.DESK_DELIVERY_TOKEN;
  const state=()=>db.prepare("SELECT * FROM desk ORDER BY rowid").all().map(r=>({...r,data:JSON.parse(r.data)}));
  const connectors=require("./connectors.cjs").startConnectors({...options,state,db,notify,apply:applyDelivery});
  connectors.wake();
  const sharing=require("./sharing.cjs").startSharing({...options,db,state,connectors,notify});
  const server=http.createServer(async(req,res)=>{
    const host="127.0.0.1:"+server.address().port;
    const reply=(code,obj)=>{res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(obj))};
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("X-Frame-Options","DENY");
    if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host)) return reply(403,"Local access only");
    try{
      if(req.method==="GET"){
        if(req.url==="/api/desks") return reply(200,state());
        if(req.url==="/api/sharing")return reply(200,sharing.status());
        if(req.url==="/api/backups")return reply(200,backups.status());
        if(req.url.split("?")[0]==="/api/permissions"){
          const q=new URL(req.url,"http://"+host).searchParams;
          return reply(200,sharing.log.view({profile:q.get("profile"),desk:q.get("desk"),supplier:q.get("supplier"),before:q.get("before"),changes:q.get("changes")==="1",from:q.get("from"),until:q.get("until")}));
        }
        if(req.url==="/api/feeds")return reply(200,{sources:feeds.health,push:!!deliveryToken,connectors:connectors.status()});
        if(req.url==="/api/events"){
          res.writeHead(200,{"Content-Type":"text/event-stream"});
          clients.add(res);res.write("data: sync\n\n");
          res.on("close",()=>clients.delete(res));return;
        }
        const name=req.url==="/"?"operations.html":req.url.slice(1);
        if(!assets.includes(name)) return reply(404,"Not found");
        const content=fs.readFileSync(path.join(__dirname,name));
        res.writeHead(200,{"Content-Type":({".js":"text/javascript",".html":"text/html",".css":"text/css"})[path.extname(name)]+"; charset=utf-8"});
        return res.end(content);
      }
      const pos=req.url==="/api/pos",delivery=req.url==="/api/deliveries";
      if(req.method!=="POST"||(!delivery&&!pos&&req.url!=="/api/desks"&&req.url!=="/api/sharing"&&req.url!=="/api/backups"&&req.url!=="/api/permissions/ack")) return reply(404,"Not found");
      if(delivery&&(!deliveryToken||req.headers.authorization!=="Bearer "+deliveryToken))return reply(401,"Delivery feed disabled or unauthorized");
      if(pos && (!token||req.headers.authorization!=="Bearer "+token)) return reply(401,"POS adapter disabled or unauthorized");
      if(!delivery&&!pos && req.headers.origin!=="http://"+host) return reply(403,"Use the local desk");
      if(req.headers["content-type"]?.split(";")[0]!=="application/json")return reply(415,"JSON required");
      let body="";
      req.setEncoding("utf8");
      for await(const chunk of req){body+=chunk;if(body.length>500000)return reply(413,"Payload too large")}
      const payload=JSON.parse(body);
      if(req.url==="/api/permissions/ack"){
        const changed=sharing.log.acknowledge(payload.id);
        if(changed)notify();
        return reply(200,{changed});
      }
      if(req.url==="/api/sharing")return reply(200,await sharing.command(payload));
      if(req.url==="/api/backups"){
        if(payload.command==="create")return reply(200,{name:backups.create()});
        if(payload.command!=="restore")return reply(400,"Unknown backup command");
        const version=backups.restore(payload.name,payload.id,payload.version);
        notify();connectors.wake();sharing.refresh(payload.id);
        return reply(200,{version});
      }
      if(delivery)return reply(200,external(payload));
      const {id,version,action}=payload;
      if(action.type==="delivery")return reply(403,"Use authenticated delivery endpoint");
      if(typeof id!=="string"||!/^[-a-z0-9_]{1,60}$/.test(id))return reply(400,"Use a lowercase desk ID");
      const row=db.prepare("SELECT * FROM desk WHERE id=?").get(id);
      if(!pos && version!==(row?.version??0)) return reply(409,"Desk changed. Refresh and retry.");
      if(!row&&(pos||action.type!=="create"))return reply(404,"Desk missing");
      const old=row&&JSON.parse(row.data);
      const data=row?Ops.change(old,pos?{...action,type:"sale"}:action):Ops.create(action.config);
      if(data===old)return reply(200,{duplicate:true});
      db.exec("BEGIN IMMEDIATE");
      try{
        if(row){
          if(!db.prepare("UPDATE desk SET data=?,version=version+1 WHERE id=? AND version=?")
            .run(JSON.stringify(data),id,row.version).changes) throw Error("Refresh before editing");
          db.prepare("UPDATE business SET name=? WHERE id=?").run(data.config.name,id);
        }else{
          db.prepare("INSERT INTO business VALUES (?,?)").run(id,data.config.name);
          db.prepare("INSERT INTO desk VALUES (?,1,?)").run(id,JSON.stringify(data));
        }
        db.exec("COMMIT");
      }catch(e){db.exec("ROLLBACK");throw e}
      notify();
      if(["create","tracking","purchase","supplier","supplierAccess"].includes(action.type))connectors.wake();
      if(action.type==="supplierAccess"||action.type==="supplier")sharing.enqueue(id,action.name);
      reply(200,{version:(row?.version??0)+1});
    }catch(e){reply(400,e.message)}
  });
  server.on("close",()=>{backups.close();sharing.close();connectors.close();feeds.close();db.close()});
  server.listen(port,"127.0.0.1",()=>console.log("Production Demand Desk http://127.0.0.1:"+server.address().port));
  return server;
}
// Where the database and backups live. DESK_DB and DESK_BACKUP_DIR win; otherwise a shared
// data root decides, and without one both stay beside the server as before.
start.paths=(env,dir=__dirname)=>{
  const beside=path.resolve(dir,"desk.sqlite");
  const placed=!env.DESK_DB&&env.DESK_DATA_ROOT?require("./dataroot.cjs").locate(env.DESK_DATA_ROOT,"desk","desk.sqlite",beside):null;
  return {db:env.DESK_DB?path.resolve(env.DESK_DB):placed?.db||beside,
    backups:env.DESK_BACKUP_DIR||placed?.backups||path.join(dir,"backups")};
};
const placed=require.main===module&&start.paths(process.env);
if(require.main===module) start(placed.db,Number(process.env.PORT||4387),process.env.DESK_POS_TOKEN,
  {directory:process.env.DESK_FEED_DIR||path.join(__dirname,"feeds"),provision:true,
    backups:placed.backups,
    env:{...process.env,DESK_GOOGLE_DRIVE_DIR:process.env.DESK_GOOGLE_DRIVE_DIR||
      (process.platform==="win32"?"G:/My Drive/Production Demand Desk":undefined)}});
module.exports=start;
