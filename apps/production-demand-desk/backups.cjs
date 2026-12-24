// Verified copies of the desk database. VACUUM INTO writes one consistent,
// self-contained file while the server keeps running.
const {DatabaseSync}=require("node:sqlite");
const {createHash}=require("node:crypto");
const fs=require("node:fs");
const path=require("node:path");
const Ops=require("./core/operations.js");
const HOUR=3600000, pattern=/^desk-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z\.sqlite$/;

function startBackups({db,directory,recent=24,days=30,now=Date.now,paused=()=>false}){
  if(!directory)return {status:()=>({enabled:false,files:[]}),create(){throw Error("Backups are off")},restore(){throw Error("Backups are off")},catchUp(){},close(){}};
  let error=null,saved={},missed=false;
  // Every account change also adds a change record, so the last one stands for them.
  // Published export files are counted too: a copy without them could not publish again.
  const print=source=>createHash("sha256").update(JSON.stringify([
    source.prepare("SELECT id,version,data FROM desk ORDER BY id").all(),
    source.prepare("SELECT 1 FROM sqlite_master WHERE name='change_record'").get()?
      source.prepare("SELECT max(id) AS last FROM change_record").get().last:null,
    source.prepare("SELECT 1 FROM sqlite_master WHERE name='outbox_file'").get()?
      source.prepare("SELECT count(*) AS n FROM outbox_file").get().n:0])).digest("hex");
  function open(name){
    const copy=new DatabaseSync(path.join(directory,name),{readOnly:true});
    try{
      if(copy.prepare("PRAGMA quick_check").get().quick_check!=="ok")throw Error("damaged");
      return copy;
    }catch{copy.close();throw Error("Backup file is damaged: "+name)}
  }
  function list(){
    if(!fs.existsSync(directory))return [];
    return fs.readdirSync(directory).filter(n=>pattern.test(n)).sort().reverse().map(name=>{
      const [,day,h,m,s,ms]=name.match(pattern);
      return {name,at:Date.parse(day+"T"+h+":"+m+":"+s+"."+ms+"Z"),size:fs.statSync(path.join(directory,name)).size};
    });
  }
  // Keep the newest copies plus the last one from each recent day with a backup.
  function prune(){
    const seen=new Set();
    list().forEach(({name},i)=>{
      const day=name.match(pattern)[1],latest=!seen.has(day);
      seen.add(day);
      if(i>=recent&&!(latest&&seen.size<=days))fs.unlinkSync(path.join(directory,name));
    });
  }
  function write(){
    const mark=print(db);
    if(!db.prepare("SELECT 1 FROM desk").get())return null;
    const latest=list()[0];
    // The remembered contents only count while that file is still the newest copy.
    if(latest&&saved.name!==latest.name){
      saved={name:latest.name};
      try{const copy=open(latest.name);try{saved.mark=print(copy)}finally{copy.close()}}catch{}
    }
    if(latest&&saved.mark===mark)return null;
    fs.mkdirSync(directory,{recursive:true});
    const at=Math.max(now(),(latest?.at??0)+1);
    const name="desk-"+new Date(at).toISOString().replace(/[:.]/g,"-")+".sqlite";
    const draft=name+".partial";
    const target=path.join(directory,draft);
    try{
      db.prepare("VACUUM INTO ?").run(target);
      const copy=open(draft);
      try{if(print(copy)!==mark)throw Error("Backup does not match the desk data")}finally{copy.close()}
      fs.renameSync(target,path.join(directory,name));
    }catch(e){fs.rmSync(target,{force:true});throw e}
    saved={name,mark};
    prune();
    return name;
  }
  function create(){
    try{const name=write();error=null;return name}
    catch(e){error=e.message;throw e}
  }
  function restore(name,id,version,record=()=>{}){
    if(!list().some(f=>f.name===name))throw Error("Unknown backup");
    const row=db.prepare("SELECT version,data FROM desk WHERE id=?").get(id);
    if(!row)throw Error("Unknown desk");
    if(row.version!==version)throw Error("Desk changed. Refresh and retry.");
    const copy=open(name);
    let data;
    try{data=copy.prepare("SELECT data FROM desk WHERE id=?").get(id)?.data}finally{copy.close()}
    if(!data)throw Error("This backup was made before the desk was created.");
    const next=Ops.openDesk(JSON.parse(data),JSON.parse(row.data).counters);
    data=JSON.stringify(next);
    if(data===row.data)throw Error("The desk already matches this backup.");
    Ops.analyze(next);
    create(); // Keep the state being replaced.
    db.exec("BEGIN IMMEDIATE");
    try{
      // Move the version forward so other open pages cannot save over it.
      if(!db.prepare("UPDATE desk SET data=?,version=version+1 WHERE id=? AND version=?").run(data,id,version).changes)
        throw Error("Desk changed. Refresh and retry.");
      db.prepare("UPDATE business SET name=? WHERE id=?").run(next.config.name,id);
      record(JSON.parse(row.data),next);
      db.exec("COMMIT");
    }catch(e){db.exec("ROLLBACK");throw e}
    return version+1;
  }
  const attempt=()=>{missed=paused();if(!missed)try{create()}catch(e){console.error("Backup failed: "+e.message)}};
  attempt();
  const timer=setInterval(attempt,HOUR);
  timer.unref();
  return {create,restore,catchUp(){if(missed)attempt()},close:()=>clearInterval(timer),status:()=>{
    try{return {enabled:true,directory,error,files:list()}}
    catch(e){return {enabled:true,directory,error:e.message,files:[]}}
  }};
}
module.exports={startBackups};
