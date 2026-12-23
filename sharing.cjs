const path=require("node:path");
const fs=require("node:fs/promises");
const profiles=require("./profiles.js");
const encode=encodeURIComponent;
function check(ok,reason){if(!ok)throw Error(reason)}
function list(result){
  check(Array.isArray(result?.value)&&!result["@odata.nextLink"],"Incomplete OneDrive listing. Review access manually.");
  return result.value;
}
function address(p){
  return (p.grantedToV2?.user?.email||p.grantedTo?.user?.email||"").toLowerCase();
}
function direct(p){
  return p.id&&!p.link&&!p.inheritedFrom&&!p.grantedToV2?.group&&!p.grantedTo?.group&&
    p.roles?.length===1&&p.roles[0]==="write"&&address(p);
}
async function reconcile(request,relative,editors,record,persist){
  const folder=await request("GET","root:/"+relative.split("/").map(encode).join("/"));
  check(folder?.folder&&folder.id&&!folder.remoteItem&&folder.parentReference?.driveId,"Check OneDrive folder ownership.");
  const identity=JSON.stringify([folder.parentReference.driveId,folder.id]);
  check(!record.identity||record.identity===identity,"Drive or folder changed. Review the original folder in OneDrive.");
  const item="items/"+encode(folder.id);
  const permissions=item+"/permissions";
  const current=async()=>{
    const rows=list(await request("GET",permissions));
    check(rows.length,"No folder permissions returned.");
    return rows.filter(p=>!p.roles?.includes("owner"));
  };
  let grants=await current();
  // Only delete a matching, direct grant whose ID was returned by our own invite.
  for(const grant of record.managed.slice()){
    if(editors.includes(grant.email))continue;
    const p=grants.find(r=>r.id===grant.id);
    if(p){
      check(direct(p)===grant.email,"Grant changed. Review removal in OneDrive.");
      await request("DELETE",permissions+"/"+encode(p.id));
      grants=await current();
      check(!grants.some(r=>r.id===grant.id),"Removal awaiting OneDrive verification.");
    }
    record.managed=record.managed.filter(r=>r.id!==grant.id);persist();
  }
  const safe=p=>direct(p)&&editors.includes(address(p));
  const unexpected="Unexpected link, inherited access or editor. Review Manage access in OneDrive.";
  check(grants.every(safe),unexpected);
  const files=list(await request("GET",item+"/children"));
  check(files.length===1&&files[0].name==="shipments.csv"&&files[0].file&&!files[0].remoteItem&&files[0].id,
    "Waiting for a folder containing only shipments.csv.");
  const fileACL=async()=>{
    const rows=list(await request("GET","items/"+encode(files[0].id)+"/permissions"));
    check(rows.length&&rows.every(p=>p.roles?.includes("owner")||(!p.link&&p.roles?.length===1&&p.roles[0]==="write"&&editors.includes(address(p)))),unexpected);
  };
  await fileACL();
  record.identity=identity;persist();
  for(const email of editors){
    if(grants.some(p=>address(p)===email))continue;
    const reply=await request("POST",item+"/invite",{recipients:[{email}],roles:["write"],requireSignIn:true,sendInvitation:false});
    const added=list(reply);
    check(added.length===1&&added[0].id&&!added[0].link&&!added[0].inheritedFrom&&added[0].roles?.includes("write")&&
      (!address(added[0])||address(added[0])===email),"Grant uncertain. Review OneDrive before retrying.");
    record.managed.push({email,id:added[0].id});persist();
    grants=await current();
    check(grants.every(safe)&&grants.some(p=>p.id===added[0].id&&address(p)===email),"Editor not verified. Review OneDrive.");
  }
  grants=await current();
  check(grants.every(safe)&&editors.every(email=>grants.some(p=>address(p)===email)),unexpected);
  await fileACL();
}

async function privateAudit({directory,env,db,graph,report,stopped,desktop}){
  check(directory&&env.OneDrive,"Choose a synced OneDrive feed folder.");
  const relative=path.relative(env.OneDrive,directory);
  check(!relative.startsWith("..")&&!path.isAbsolute(relative),"Feed folder outside OneDrive.");
  const root=await fs.mkdtemp(path.join(directory,"permission-review-"));
  const state=()=>profiles.map(({id})=>({id,data:{suppliers:["Pilot"],purchases:[]}}));
  const pilot=require("./connectors.cjs").startConnectors({directory:root,db,state,provision:true,notify(){}});
  const get=(method,url)=>{
    check(method==="GET"&&!stopped(),"Read-only check stopped.");
    return graph.request(method,url);
  };
  try{
    await pilot.tick();
    const files=pilot.status().files;
    pilot.close();
    check(files.length===profiles.length&&files.every(f=>f.state==="Ready"),"Could not provision private test folders.");
    const deadline=Date.now()+180000;
    const remaining=new Set(files);
    while(remaining.size&&!stopped()){
      if(desktop){
        const batch=[...remaining];
        const flags=await require("./sync-status.cjs")(batch.map(f=>f.file),env);
        flags.forEach((message,i)=>{
          if((message.startsWith("Waiting")||message.includes("unavailable"))&&Date.now()<deadline)return;
          report(batch[i].desk,message,false);
          remaining.delete(batch[i]);
        });
        if(remaining.size)await new Promise(resolve=>setTimeout(resolve,3000));
        continue;
      }
      for(const f of remaining){
        if(stopped())return;
        const remote=path.relative(env.OneDrive,path.dirname(f.file)).split(path.sep).join("/");
        try{
          if(graph.checkPrivate)await graph.checkPrivate(remote);
          else await reconcile(get,remote,[],{managed:[]},()=>{});
          report(f.desk,"Owner only verified",true);
        }catch(e){
          if((e.status===404||e.transient||e.message.startsWith("Waiting for"))&&Date.now()<deadline)continue;
          report(f.desk,e.message,false,e);
        }
        remaining.delete(f);
      }
      if(remaining.size)await new Promise(resolve=>setTimeout(resolve,3000));
    }
  }finally{
    pilot.close();
    for(const {file} of pilot.status().files){
      check((await fs.readFile(file,"utf8")).trim()==="reference,status,observedAt,eta","Test file changed. Review before cleanup.");
      await fs.unlink(file);
      await fs.rmdir(path.dirname(file));
      await fs.rmdir(path.dirname(path.dirname(file)));
    }
    await fs.rmdir(path.join(root,"suppliers"));await fs.rmdir(root);
  }
}

function startSharing({db,state,connectors,directory,env={},graph=require("./graph.cjs")(env),
  googleClient=require("./google-permissions.cjs")(env),notify,clock=Date.now,held=()=>false}){
  const log=require("./permission-log.cjs")(db);
  const connection=(ok,message)=>{if(!stopped)log.record({scope:"connection",outcome:ok?"connected":"offline",message})};
  function observation(details,desktop,verified,failure,message){
    if(stopped)return;
    const outcome=desktop?"local":verified?"private":failure?.sharing?"shared":"unknown";
    const description=desktop?message:verified?"Owner only verified":failure?.sharing?
      (failure.subject||"Supplier access")+" · sharing detected. Review Manage access in OneDrive.":
      "Privacy check incomplete. Check sync and OneDrive access.";
    log.record({...details,source:desktop?"Windows":"Cloud",outcome,message:description});
  }
  db.exec("CREATE TABLE IF NOT EXISTS graph_connection (slot INTEGER PRIMARY KEY,drive TEXT,privateOnly INTEGER)");
  const saved=()=>db.prepare("SELECT * FROM graph_connection WHERE slot=1").get();
  db.exec("CREATE TABLE IF NOT EXISTS supplier_grants (key TEXT PRIMARY KEY, data TEXT NOT NULL)");
  const read=db.prepare("SELECT data FROM supplier_grants WHERE key=?");
  const save=db.prepare("INSERT OR REPLACE INTO supplier_grants VALUES (?,?)");
  const results=new Map(),queue=new Set();
  let busy=false,connecting=false,error="",stopped=false;
  let privateOnly=!!graph.readOnly||!!saved()?.privateOnly,audit=[],auditing=false,retryAt=0;
  let desktopAudit=false,lastProbe=0;
  const native=!!(graph.readOnly&&env.OneDrive&&env.SystemRoot&&directory);
  const profileNames=Object.fromEntries(profiles.map(p=>[p.id,p.name]));
  let pausedUntil=0, requested=false;
  const intervals=[1,2,5,10,15];
  db.exec("CREATE TABLE IF NOT EXISTS monitor_settings (slot INTEGER PRIMARY KEY, minutes INTEGER NOT NULL)");
  const savedMinutes=db.prepare("SELECT minutes FROM monitor_settings WHERE slot=1").get()?.minutes;
  let intervalMinutes=intervals.includes(savedMinutes)?savedMinutes:5;
  let resumeVerified=false;
  const googleMonitor=require("./google-monitor.cjs")({db,state,connectors,client:googleClient,log,notify,clock,privateAudit,
    settings:()=>({minutes:intervalMinutes,paused:!!pausedUntil,held:held()})});
  const status=()=>({google:googleMonitor.status(),account:graph.account,configured:!!saved(),connecting,privateOnly,resumeVerified,audit,auditing,native,desktopAudit,lastProbe,pausedUntil,profileNames,
    intervalMinutes,overdue:!!graph.account&&!pausedUntil&&clock()-lastProbe>intervalMinutes*180000,
    checking:busy||requested,page:connecting?graph.page:undefined,error,results:[...results.values()]});
  async function verifyPrivate(desktop=false){
    check((desktop?native:graph.account)&&!busy&&!connecting,"Wait for the current check to finish.");
    desktopAudit=desktop;
    busy=auditing=true;error="";
    audit=profiles.map(({id,name})=>({id,name,message:"Waiting for sync"}));notify();
    try{
      await privateAudit({directory:env.DESK_SUPPLIER_DIR||directory,env,db,graph,desktop,stopped:()=>stopped,
        report(id,message,verified,failure){
          if(stopped)return;
          observation({scope:"test",profile:id},desktop,verified,failure,message);
          Object.assign(audit.find(r=>r.id===id),{message,verified,checked:Date.now()});notify();
        }});
    }catch(e){
      error=e.message;
      for(const row of audit.filter(r=>!r.checked)){
        row.message="Check incomplete";row.checked=Date.now();
        observation({scope:"test",profile:row.id},desktop,false,e,row.message);
      }
    }
    finally{busy=auditing=false;if(!stopped){notify();void drain()}}
  }
  const google=(data,name)=>require("./core/operations.js").supplierDrive(data,name)==="Google Drive";
  function enqueue(id,name,data=state().find(d=>d.id===id)?.data){
    const key=JSON.stringify([id,name]);
    if(arguments.length<3)googleMonitor.changed(id,name,google(data,name));
    if(google(data,name)){queue.delete(key);results.delete(key);return}
    results.set(key,{id,name,message:graph.account||native?"Queued":"Connect OneDrive to verify access."});
    queue.add(key);notify();void drain();
  }
  // A restore can add, drop or move suppliers without a supplier edit.
  function refresh(id){
    const data=state().find(d=>d.id===id)?.data;
    const names=data?.suppliers??data?.supplierAccess?.map(e=>e.name)??[];
    for(const key of new Set([...results.keys(),...queue])){
      const [desk,name]=JSON.parse(key);
      if(desk===id&&!names.includes(name)){results.delete(key);queue.delete(key)}
    }
    for(const name of names)enqueue(id,name,data);
  }
  function all(){
    for(const {id,data} of state())for(const name of data.suppliers??data.supplierAccess?.map(e=>e.name)??[])enqueue(id,name,data);
  }
  async function drain(){
    if(stopped||held()||pausedUntil||busy||connecting||(!graph.account&&!native))return;
    busy=true;
    try{
      while(!stopped&&!held()&&!pausedUntil&&(graph.account||native)&&queue.size){
        const key=queue.values().next().value;
        queue.delete(key);
        const [id,name]=JSON.parse(key);
        const data=state().find(d=>d.id===id)?.data;
        if(google(data,name))continue;
        const entry=data?.supplierAccess?.find(e=>e.name===name);
        const details={scope:"supplier",profile:data?.config?.profile??"",desk:id,business:data?.config?.name??"",supplier:name};
        let failure;
        if(!entry&&!graph.readOnly)continue;
        if(!graph.readOnly&&privateOnly&&entry.editors.length){
          results.set(key,{id,name,message:"Private mode · editor grants paused"});notify();continue;
        }
        const result={id,name,message:"Checking OneDrive…",desktop:!graph.account};
        results.set(key,result);notify();
        try{
          const local=connectors.status().files.find(f=>f.desk===id&&f.supplier===name&&f.drive!=="Google Drive");
          check(local?.file&&(local.state==="Ready"||graph.account&&graph.checkPrivate),"Waiting for local shipment file.");
          check(env.OneDrive,"OneDrive sync root unavailable.");
          const relative=path.relative(env.OneDrive,path.dirname(local.file)).split(path.sep).join("/");
          check(!path.isAbsolute(relative)&&!relative.startsWith("..")&&relative.includes("/suppliers/desk-"+id+"/supplier-"),"Supplier folder is outside OneDrive.");
          if(!graph.account){
            [result.message]=await require("./sync-status.cjs")([local.file],env);
            observation(details,true,false,null,result.message);
            result.checked=Date.now();if(!stopped)notify();continue;
          }
          if(graph.checkPrivate){
            await graph.checkPrivate(relative);
          }else{
          const record=JSON.parse(read.get(key)?.data??'{"managed":[]}');
          await reconcile(async(...args)=>{
            check(!stopped&&!queue.has(key)&&results.get(key)===result,"Roster changed. Checking again.");
            check(!privateOnly||args[0]==="GET","Private mode · permission changes paused.");
            return graph.request(...args);
          },relative,entry.editors,record,()=>{if(!stopped)save.run(key,JSON.stringify(record))});
          }
          result.verified=true;result.message=graph.readOnly||!entry.editors.length?"Owner only verified":"Editors verified";
        }catch(e){
          failure=e;
          result.message=e.status===404?"Waiting for OneDrive sync.":e.message;
          if(e.status===401){graph.close();resumeVerified=false;error="Session expired. Reconnect OneDrive.";connection(false,error)}
        }
        if(results.get(key)!==result)continue;
        observation(details,result.desktop,result.verified,failure,result.message);
        result.checked=Date.now();
        if(!stopped)notify();
      }
    }finally{busy=false}
  }
  async function connect(mode,prior){
    check(!connecting&&!graph.account&&!busy,"Connection already active.");
    connecting=true;error="";retryAt=Date.now()+60000;notify();
    try{
      const readOnly=!!graph.readOnly||(prior?!!prior.privateOnly:mode==="private");
      const drive=await graph.connect(notify,mode!=="connect",prior?.drive,readOnly);
      if(stopped)return;
      check(!prior||drive===prior.drive,"OneDrive account changed. Check the original account.");
      privateOnly=readOnly;
      resumeVerified=!!prior;lastProbe=clock();
      if(drive)db.prepare("INSERT OR REPLACE INTO graph_connection VALUES (1,?,?)").run(drive,+privateOnly);
      connection(true,prior?"Saved OneDrive connection restored":"OneDrive connected");
    }catch(e){
      graph.close();error=e.message;
      connection(false,"OneDrive unavailable. Check the connection in Purchasing.");
      if(/No saved|account changed|did not grant/.test(error))retryAt=Infinity;
    }finally{connecting=false;if(!stopped)notify()}
    if(stopped||!graph.account)return;
    if(mode==="private"){
      await verifyPrivate();
      if(!stopped&&graph.account&&graph.verifyResume){
        try{await graph.verifyResume(saved().drive);resumeVerified=true}
        catch(e){error="Session restore check failed. "+e.message;connection(false,"Session restore check failed.")}
        if(!stopped)notify();
      }
    }
    if(!stopped)all();
  }
  async function command({command,id,name,minutes}){
    if(command?.startsWith("google-")){
      await googleMonitor.command(command.slice(7));
      return status();
    }
    if(command==="interval"){
      check(graph.readOnly&&intervals.includes(minutes),"Invalid monitoring interval.");
      db.prepare("INSERT OR REPLACE INTO monitor_settings VALUES(1,?)").run(minutes);
      intervalMinutes=minutes;
      if(!pausedUntil)void poll();
      notify();
    }else if(["pause","resume","probe"].includes(command)){
      check(graph.readOnly,"Private monitor required.");
      if(command==="pause"){
        pausedUntil=clock()+1800000;
        requested=false;
      }else{
        check(command==="resume"||!pausedUntil,"Resume monitoring first.");
        pausedUntil=0;
        requested=true;
        retryAt=0;
        void poll();
      }
      notify();
    }else if(command==="desktop"){
      await verifyPrivate(true);
    }else if(["connect","personal","private"].includes(command)){
      check(!graph.readOnly||command==="private","Only private monitoring is enabled.");
      await connect(command);
    }else if(command==="audit"){
      await verifyPrivate();
    }else if(command==="disconnect"){
      check(!busy&&!connecting,"Wait for the current check to finish.");
      db.exec("DELETE FROM graph_connection");
      connection(false,"OneDrive disconnected in Purchasing. Cloud checks paused.");
      results.clear();queue.clear();error="";audit=[];privateOnly=!!graph.readOnly;resumeVerified=false;lastProbe=0;
      if(graph.disconnect)await graph.disconnect();else graph.close();
      notify();
    }else{
      check(!pausedUntil,"Resume monitoring first.");
      check(command==="verify"&&state().find(d=>d.id===id)?.data.suppliers?.includes(name),"Unknown supplier roster.");
      check(!google(state().find(d=>d.id===id)?.data,name),"Check access in Google Drive.");
      enqueue(id,name);
    }
    return status();
  }
  function poll(){
    if(stopped||held())return;
    if(pausedUntil){
      if(clock()<pausedUntil)return;
      pausedUntil=0;requested=true;retryAt=0;notify();
    }
    void googleMonitor.poll(requested);
    if(busy||connecting)return;
    if(!graph.account){
      requested=false;
      const prior=saved();
      if(prior&&Date.now()>=retryAt){void connect("resume",prior);return}
      if(!native)return;
    }else if(graph.readOnly&&(requested||clock()-lastProbe>=intervalMinutes*60000)){
      requested=false;
      busy=true;
      return graph.verifyResume().then(()=>{lastProbe=clock();resumeVerified=true;error="";connection(true,"OneDrive connection verified")},e=>{
        graph.close();resumeVerified=false;error=e.message;retryAt=Date.now()+60000;
        connection(false,"OneDrive connection lost. Automatic retry pending.");
      }).finally(()=>{busy=false;if(!stopped){notify();all()}});
    }
    if(queue.size)void drain();
    for(const r of results.values()){
      const delay=r.message.startsWith("Waiting for")?10000:intervalMinutes*60000;
      if(Date.now()-r.checked>=delay)enqueue(r.id,r.name);
    }
  }
  const timer=setInterval(poll,5000).unref();
  void googleMonitor.poll();
  if(saved())void connect("resume",saved());
  else if(native)all();
  return {command,status,idle:()=>!busy&&!connecting&&!googleMonitor.status().busy,enqueue,refresh,poll,log,close(){stopped=true;clearInterval(timer);googleMonitor.close();graph.close()}};
}
module.exports={startSharing,reconcile};
