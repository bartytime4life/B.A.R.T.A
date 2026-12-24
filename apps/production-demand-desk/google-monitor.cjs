const path=require("node:path");
const {supplierDrive}=require("./core/operations.js");
const profiles=require("./profiles.js");

module.exports=function startGoogle({db,state,connectors,client,log,notify,clock,privateAudit,settings}){
  db.exec("CREATE TABLE IF NOT EXISTS google_connection(slot INTEGER PRIMARY KEY,identity TEXT NOT NULL)");
  let identity=db.prepare("SELECT identity FROM google_connection WHERE slot=1").get()?.identity;
  let busy=false,stopped=false,connected=false,lastProbe=0,lastAttempt=0,error="",audit=[],requested=false;
  const results=new Map();
  const key=(id,name)=>JSON.stringify([id,name]);
  const source="Google Drive";
  let expiresAt=0,lastRenewal=0,needsSignIn=false;
  const suppliers=()=>state().flatMap(({id,data})=>(data.suppliers||[])
    .filter(name=>supplierDrive(data,name)===source).map(name=>({id,name,data})));
  function record(event){
    if(!stopped)log.record({...event,source});
  }
  function connection(ok,message,reauth=false){
    connected=ok;
    needsSignIn=reauth;
    if(ok)lastProbe=clock();
    record({scope:"connection",outcome:ok?"connected":reauth?"reauthorize":"offline",message});
  }
  function observe(details,failure){
    const outcome=!failure?"private":failure.sharing?"shared":"unknown";
    const message=!failure?"Owner only verified in Google Drive":failure.sharing?
      (failure.subject||"Supplier access")+" shared. Review Google Drive permissions.":
      "Google Drive check incomplete. Check sync and permissions.";
    record({...details,outcome,message});
    return {verified:!failure,message,checked:clock()};
  }
  function status(){
    return {configured:!!identity,connected,busy,error,lastProbe,audit,expiresAt,lastRenewal,needsSignIn,page:client.page||undefined,results:[...results.values()],
      overdue:connected&&!settings().paused&&clock()-lastProbe>settings().minutes*180000};
  }
  async function cycle(mode="poll"){
    if(stopped||busy||settings().paused||settings().held)return;
    busy=true;requested=false;error="";lastAttempt=clock();notify();
    try{
      if(mode==="disconnect"){
        await client.disconnect();
        db.exec("DELETE FROM google_connection");
        identity=null;results.clear();audit=[];expiresAt=lastRenewal=0;
        connection(false,"Google Drive disconnected. Monitoring paused.");
        return;
      }
      const login=mode==="authorize";
      const before=!login&&client.expiry&&(identity||mode==="connect")?await client.expiry():0;
      if(stopped)return;
      if(mode==="connect"||login){
        const next=await client.connect(mode==="authorize");
        if(stopped)return;
        if(!next||identity&&identity!==next)throw Error("Google Drive account or supplier root changed.");
        db.prepare("INSERT OR REPLACE INTO google_connection VALUES(1,?)").run(next);
        identity=next;
      }else{
        if(!identity){
          if(suppliers().length)connection(false,"Connect Google Drive in Purchasing to check permissions.");
          return;
        }
        const current=await client.probe();
        if(stopped)return;
        if(current!==identity)throw Error("Google Drive account or supplier root changed.");
      }
      if(login)expiresAt=lastRenewal=0;
      if(mode==="audit"||mode==="authorize"){
        audit=profiles.map(({id,name})=>({id,name,message:"Waiting for Google Drive sync"}));
        notify();
        try{
          await privateAudit({directory:client.directory,env:{OneDrive:client.mount},db,graph:client,
            stopped:()=>stopped||settings().paused,report(id,message,verified,failure){
              if(stopped)return;
              if(failure?.reauthorize)throw failure;
              Object.assign(audit.find(r=>r.id===id),observe({scope:"test",profile:id},verified?null:failure||{}));
              notify();
            }});
        }catch(e){
          if(e.reauthorize)throw e;
          error=e.message;
          for(const r of audit.filter(r=>!r.checked))Object.assign(r,observe({scope:"test",profile:r.id},e));
        }
      }
      for(const {id,name,data} of suppliers()){
        if(stopped||settings().paused)return;
        const k=key(id,name);
        const result={id,name,message:"Checking Google Drive…"};
        results.set(k,result);
        let failure;
        try{
          const file=connectors.status().files.find(f=>f.desk===id&&f.supplier===name&&f.drive===source);
          if(!file?.file)throw Error("Waiting for local file.");
          const relative=path.relative(client.mount,path.dirname(file.file)).split(path.sep).join("/");
          await client.checkPrivate(relative);
        }catch(e){if(e.reauthorize)throw e;failure=e}
        if(stopped||results.get(k)!==result)continue;
        Object.assign(result,observe({scope:"supplier",desk:id,supplier:name,
          business:data.config?.name,profile:data.config?.profile},failure));
      }
      if(stopped)return;
      // rclone refreshes during metadata requests. Count only an observed
      // advance during a non-interactive check with a verified account.
      const after=client.expiry?await client.expiry():0;
      if(stopped)return;
      expiresAt=after;
      if(after&&after<=clock())throw Error("Google Drive renewal pending. Check the connection and retry.");
      const renewed=before>0&&after>before;
      if(renewed)lastRenewal=clock();
      connection(true,renewed?"Google Drive access renewed automatically.":"Google Drive connection verified.");
    }catch(e){
      if(!stopped){
        error=e.message;results.clear();
        if(e.reauthorize){audit=[];expiresAt=0}
        connection(false,e.reauthorize?e.message:"Google Drive unavailable. Check the connection in Purchasing.",!!e.reauthorize);
      }
    }finally{
      busy=false;
      if(!stopped)notify();
    }
  }
  function poll(force=false){
    if(force)requested=true;
    if(stopped||busy||settings().paused||settings().held)return;
    if(requested||!lastAttempt||clock()-lastAttempt>=settings().minutes*60000)return cycle();
  }
  function changed(id,name,google){
    results.delete(key(id,name));
    if(google)requested=true;
  }
  return {status,poll,changed,async command(mode){
    if(!["connect","authorize","audit","disconnect","probe"].includes(mode))throw Error("Unknown Google Drive command.");
    if(busy||settings().paused)throw Error("Resume monitoring or wait for the current Google Drive check.");
    if(mode==="audit"&&!connected)throw Error("Connect Google Drive first.");
    if(mode==="authorize"||mode==="audit"){void cycle(mode);return}
    await cycle(mode);
  },close(){stopped=true;client.close()}};
};
