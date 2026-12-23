// What backup software needs from the desk: a list of the files to copy, a pause so the copies
// agree with each other and with the other apps' copies, and every record in an open format.
const {randomUUID}=require("node:crypto");
const fs=require("node:fs");
const path=require("node:path");
const Ops=require("./core/operations.js");
const {spec,records}=require("./outbox.cjs");
const {readSite}=require("./dataroot.cjs");
const fail=(message,status)=>{throw Object.assign(Error(message),{status})};

// Paths are relative to the shared data folder, unless a setting keeps the database elsewhere.
function manifest(root,file){
  const inside=path.relative(root,file),outside=inside.startsWith("..")||path.isAbsolute(inside);
  return {spec,module:"desk",
    capture:[{path:outside?file:inside.split(path.sep).join("/"),kind:"sqlite"},
      {path:"outbox/desk",kind:"folder",optional:true}],
    excluded:["Files in supplier cloud folders, which belong to the supplier",
      "Settings saved in Windows whose names start with DESK_, which have to be entered again"]};
}

function startContract({db,root,file,idle=()=>true,before=()=>{},after=()=>{},wait=25000,now=Date.now}){
  let held=null;
  if(root)try{
    const target=path.join(root,"desk","backup-manifest.json"),text=JSON.stringify(manifest(root,file),null,2)+"\n";
    let current;
    try{current=fs.readFileSync(target,"utf8")}catch{}
    if(current!==text){
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target+".partial",text,{flush:true});
      fs.renameSync(target+".partial",target);
    }
  }catch(e){console.error("Backup list not written: "+e.message)}

  function release(){
    if(!held)return;
    clearTimeout(held.timer);
    if(held.until)db.exec("PRAGMA query_only=OFF");
    held=null;
    after();
  }
  // New work stops at once. Work already running gets to finish, then the database is locked.
  // The pause ends by itself, so backup software that crashes cannot lock the desk.
  async function pause(seconds=120){
    if(!Number.isSafeInteger(seconds)||seconds<1||seconds>300)fail("Pause for 1 to 300 seconds.",400);
    if(held)fail("The desk is already paused for a backup.",409);
    const mine=held={id:randomUUID()},limit=now()+wait;
    try{
      while(!idle()){
        if(now()>=limit)fail("A drive check is still running. Try again shortly.",503);
        await new Promise(resolve=>setTimeout(resolve,50));
        if(held!==mine)fail("The desk is closing.",503);
      }
      before();
      db.exec("PRAGMA query_only=ON");
    }catch(e){if(held===mine)release();throw e}
    mine.until=now()+seconds*1000;
    mine.timer=setTimeout(release,seconds*1000);
    mine.timer.unref();
    return {id:mine.id,pausedUntil:mine.until};
  }
  // Fails when the pause ended early, because the desk may have changed during the copy.
  function resume(id){
    if(!held?.until||held.id!==id)fail("That pause has already ended. Files copied during it may not agree. Pause and copy again.",409);
    release();
    return {resumed:true};
  }

  // One JSON object on each line, in the format of docs/alignment/outbox.md. Demand signals and
  // requirements use their shared shape. Everything else the desk holds has a type starting desk_.
  function lines({desk,people=false}={}){
    const site=root?readSite(root)?.site??null:null,at=new Date(now()).toISOString(),out=[];
    const add=(type,id,rev,when,by,record,extra)=>out.push(JSON.stringify({spec,site,module:"desk",type,id:String(id),rev,at:when,by,...extra,record}));
    const published=db.prepare("SELECT rev,at,by,record FROM outbox_line WHERE type=? AND id=? ORDER BY rev DESC LIMIT 1");
    const exporting=db.prepare("SELECT desk FROM outbox_desk").get()?.desk;
    const rows=desk===undefined?db.prepare("SELECT * FROM desk ORDER BY rowid").all():db.prepare("SELECT * FROM desk WHERE id=?").all(desk);
    if(desk!==undefined&&!rows.length)fail("Unknown desk",404);
    const change=r=>add("desk_change",r.id,1,r.at,r.user_id??"desk",{...r,before:JSON.parse(r.before),after:JSON.parse(r.after),source:JSON.parse(r.source)},{desk:r.desk});
    for(const {id,version,data:text} of rows){
      const data=JSON.parse(text),extra={desk:id};
      const last=db.prepare("SELECT at,user_id FROM change_record WHERE desk=? ORDER BY id DESC LIMIT 1").get(id);
      const when=last?.at??at,by=last?.user_id??"desk";
      // Shared records carry real dates, so they need the Week 1 Monday.
      if(Ops.normalize(data.config).weekStart)for(const r of records(data)){
        const line=exporting===id&&published.get(r.type,r.id);
        if(line)add(r.type,r.id,line.rev,line.at,line.by,JSON.parse(line.record),extra);
        else add(r.type,r.id,version,when,by,{id:r.id,...r.record,updated_at:when,updated_by:by},extra);
      }
      for(const [name,value] of Object.entries(data)){
        const type="desk_"+name.replace(/[A-Z]/g,c=>"_"+c.toLowerCase());
        if(!Array.isArray(value)){add(type,id,version,when,by,value,extra);continue}
        value.forEach((v,i)=>{
          const record=v&&typeof v==="object"?v:{name:v};
          add(type,record.signal??record.id??record.name??i+1,version,when,by,record,extra);
        });
      }
      for(const r of db.prepare("SELECT * FROM change_record WHERE desk=? ORDER BY id").iterate(id))change(r);
    }
    if(people){
      // Never the password column.
      for(const u of db.prepare("SELECT id,name,roles,active FROM desk_user ORDER BY id").all())
        add("desk_user","u-"+u.id,1,at,"desk",{name:u.name,roles:JSON.parse(u.roles),status:u.active?"active":"inactive"});
      for(const r of db.prepare("SELECT * FROM change_record WHERE desk IS NULL ORDER BY id").iterate())change(r);
    }
    return out.map(l=>l+"\n").join("");
  }
  return {pause,resume,lines,paused:()=>!!held,until:()=>held?.until??null,
    close(){after=()=>{};release()}};
}
module.exports={startContract,manifest};
