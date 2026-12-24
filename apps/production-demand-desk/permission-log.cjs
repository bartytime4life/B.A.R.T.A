// Append-only check results. Incidents retain their original event until a verified recovery.
function permissionLog(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS permission_events (
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, scope TEXT NOT NULL,
      desk TEXT NOT NULL, business TEXT NOT NULL, profile TEXT NOT NULL, supplier TEXT NOT NULL,
      source TEXT NOT NULL, outcome TEXT NOT NULL, message TEXT NOT NULL, transition TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS permission_profile ON permission_events(profile,id);
    CREATE TABLE IF NOT EXISTS permission_alerts (
      event INTEGER PRIMARY KEY REFERENCES permission_events(id), subject TEXT NOT NULL UNIQUE,
      acknowledged INTEGER, latest INTEGER NOT NULL REFERENCES permission_events(id)
    ) STRICT;
  `);
  const insert=db.prepare("INSERT INTO permission_events(at,scope,desk,business,profile,supplier,source,outcome,message,transition) VALUES(?,?,?,?,?,?,?,?,?,?)");
  const find=db.prepare("SELECT a.*,e.outcome FROM permission_alerts a JOIN permission_events e ON a.event=e.id WHERE subject=?");
  const open=db.prepare("INSERT OR REPLACE INTO permission_alerts(event,subject,latest) VALUES(?,?,?)");
  const remove=db.prepare("DELETE FROM permission_alerts WHERE subject=?");
  function record({scope,desk="",business="",profile="",supplier="",source="Cloud",outcome,message,at=Date.now()}){
    const google=source==="Google Drive";
    const key=JSON.stringify([scope,desk,supplier,scope==="test"?profile:"",...(google?[source]:[])]);
    const prior=find.get(key);
    const problem=["offline","shared","unknown","reauthorize"].includes(outcome);
    const clear=prior&&(source==="Cloud"||google)&&["private","connected"].includes(outcome);
    const alert=problem&&(!prior||(["shared","reauthorize"].includes(outcome)&&prior.outcome!==outcome));
    const transition=clear?"Recovered":alert?"Alert":problem?"Ongoing":"Check";
    db.exec("SAVEPOINT permission_write");
    try{
      const id=insert.run(at,scope,desk,business,profile,supplier,source,outcome,message,transition).lastInsertRowid;
      if(clear)remove.run(key);
      else if(alert)open.run(id,key,id);
      else if(problem)db.prepare("UPDATE permission_alerts SET latest=? WHERE subject=?").run(id,key);
      db.exec("RELEASE permission_write");
    }catch(e){
      db.exec("ROLLBACK TO permission_write; RELEASE permission_write");throw e;
    }
  }
  function acknowledge(id){
    if(!Number.isSafeInteger(id))throw Error("Invalid alert");
    const row=db.prepare("SELECT e.* FROM permission_alerts a JOIN permission_events e ON e.id=a.event WHERE a.event=? AND acknowledged IS NULL").get(id);
    if(!row)return false;
    const at=Date.now();
    db.exec("SAVEPOINT permission_ack");
    try{
      db.prepare("UPDATE permission_alerts SET acknowledged=? WHERE event=?").run(at,id);
      insert.run(at,row.scope,row.desk,row.business,row.profile,row.supplier,row.source,row.outcome,"Alert acknowledged. Verification still pending.","Acknowledged");
      db.exec("RELEASE permission_ack");
    }catch(e){db.exec("ROLLBACK TO permission_ack; RELEASE permission_ack");throw e}
    return true;
  }
  db.function("desk_fold",{deterministic:true},value=>value.normalize("NFC").toLowerCase());
  function view({profile="",before="",changes=false,desk="",from=null,until=null,supplier=""}={}){
    const filters=[],args=[];
    if(from!=null||until!=null){
      if(![from,until].every(v=>/^-?\d+$/.test(String(v))&&Number.isSafeInteger(Number(v)))||Number(from)>=Number(until))
        throw Error("Invalid history dates");
      filters.push("at>=? AND at<?");args.push(Number(from),Number(until));
    }
    if(profile){filters.push("profile=?");args.push(profile)}
    supplier=(supplier||"").trim();
    if(supplier){
      filters.push("scope='supplier' AND instr(desk_fold(supplier),desk_fold(?))>0");
      args.push(supplier);
    }
    if(desk){filters.push("desk=?");args.push(desk)}
    if(before){
      if(!Number.isSafeInteger(Number(before)))throw Error("Invalid cursor");
      filters.push("id<?");args.push(Number(before));
    }
    if(changes)filters.push("transition IN ('Alert','Recovered','Acknowledged')");
    const history=db.prepare("SELECT * FROM permission_events "+(filters.length?"WHERE "+filters.join(" AND "):"")+" ORDER BY id DESC LIMIT 51").all(...args);
    const alerts=db.prepare(`SELECT e.*,a.acknowledged,l.at AS checked,l.message AS latestMessage
      FROM permission_alerts a JOIN permission_events e ON e.id=a.event JOIN permission_events l ON l.id=a.latest
      ORDER BY a.acknowledged IS NOT NULL,e.id DESC`).all();
    return {alerts,history:history.slice(0,50),more:history.length>50,supplier};
  }
  return {record,acknowledge,view};
}
module.exports=permissionLog;
