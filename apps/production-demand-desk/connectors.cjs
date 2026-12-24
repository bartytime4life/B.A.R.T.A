const fs=require("node:fs/promises");
const path=require("node:path");
const crypto=require("node:crypto");
const deskClock=require("./core/time.js");
const {supplierDrive}=require("./core/operations.js");

// Read the supplier's table directly. Quoted fields can contain commas,
// escaped double quotes and line breaks.
function csv(text){
  const rows=[];
  let row=[],field="",quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted&&c==='"'&&text[i+1]==='"'){field+=c;i++;continue}
    if(c==='"'){quoted=!quoted;continue}
    if(!quoted&&(c===","||c==="\n"||c==="\r")){
      row.push(field);field="";
      if(c!==","){
        rows.push(row);row=[];
        if(c==="\r"&&text[i+1]==="\n")i++;
      }
    }else field+=c;
  }
  if(quoted)throw Error("Incomplete CSV");
  if(field||row.length)rows.push([...row,field]);
  return rows;
}

function supplierRows(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error("Missing supplier data");
  const keys=rows[0].map(k=>String(k).trim().toLowerCase());
  if(!["reference","status","observedat"].every(k=>keys.includes(k)))throw Error("Invalid supplier columns");
  return rows.slice(1).map(row=>{
    const cell=k=>String(row[keys.indexOf(k)]??"").trim();
    return {reference:cell("reference"),observedAt:cell("observedat"),status:cell("status").toLowerCase().replaceAll(" ","_"),eta:cell("eta")||null};
  });
}

function dhlEvent(payload,ref,config){
  const shipments=payload.shipments??[];
  const matches=shipments.filter(s=>String(s.id).toUpperCase()===ref.toUpperCase());
  const shipment=matches.length===1?matches[0]:null;
  if(!shipment)return null;
  const status=shipment.status;
  const code=({"pre-transit":"scheduled",transit:"in_transit",delivered:"delivered",failure:"exception",
    "out-for-delivery":"out_for_delivery",delayed:"delayed"})[status?.statusCode];
  if(!code||!status?.timestamp)return null;
  function timestamp(value){
    if(!value)return null;
    if(/[zZ]$|[+-]\d\d:\d\d$/.test(value))return value;
    // Unzoned destination ETAs are interpreted in the receiving desk's zone.
    const wall=/^\d{4}-\d\d-\d\d$/.test(value)?value+"T23:59":value.slice(0,16);
    return new Date(deskClock(config).arrival(wall)*60000).toISOString();
  }
  return {reference:ref,status:code,observedAt:timestamp(status.timestamp),
    eta:code==="delivered"?null:timestamp(shipment.estimatedTimeOfDelivery)};
}

function startConnectors({directory,env={},request=fetch,apply,notify,state,db,now=Date.now,provision=false,paused=()=>false}){
  const health=new Map(),next=new Map();
  const files=new Map();
  let stopped=false,busy=false,token,expires=0,rerun=false;
  db.exec("CREATE TABLE IF NOT EXISTS connector_poll (name TEXT PRIMARY KEY, checked INTEGER NOT NULL)");
  const last=db.prepare("SELECT checked FROM connector_poll WHERE name=?");
  const mark=db.prepare("INSERT OR REPLACE INTO connector_poll VALUES (?,?)");
  const supplierDir=env.DESK_SUPPLIER_DIR||directory;
  const googleDir=env.DESK_GOOGLE_DRIVE_DIR;
  const googleReady=googleDir&&path.isAbsolute(googleDir)&&
    (!supplierDir||path.relative(supplierDir,googleDir)!=="");
  const enabled={dhl:Boolean(env.DESK_DHL_KEY),sheets:Boolean(env.DESK_GOOGLE_CREDENTIALS),csv:Boolean(supplierDir||googleReady)};
  function status(){return {enabled,supplierDrives:["OneDrive","Google Drive"],checks:[...health.values()],files:[...files.values()]}}

  function supplierFile(desk,supplier,drive){
    const root=drive==="Google Drive"?(googleReady?googleDir:null):supplierDir;
    if(!root)return null;
    const slug=supplier.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,32);
    const suffix=crypto.createHash("sha256").update(supplier).digest("hex").slice(0,20);
    return path.join(root,"suppliers","desk-"+desk,"supplier-"+slug+"-"+suffix,"shipments.csv");
  }
  async function prepare(desk,supplier,drive){
    if(!/^[-a-z0-9_]{1,60}$/.test(desk))return;
    const key=JSON.stringify([desk,supplier]);
    const file=supplierFile(desk,supplier,drive);
    const previous=files.get(key);
    const record={desk,supplier,drive,file};
    try{
      if(!file)throw Error("Missing supplier root");
      if(previous?.file!==file||!previous.provisioned){
        if(drive==="Google Drive")await fs.access(path.dirname(googleDir));
        await fs.mkdir(path.dirname(file),{recursive:true});
        try{await fs.writeFile(file,"reference,status,observedAt,eta\r\n",{flag:"wx"})}
        catch(e){if(e.code!=="EEXIST")throw e}
      }
      record.provisioned=true;
      const info=await fs.stat(file);
      if(!info.isFile()||info.size>2000000)throw Error("Invalid supplier file");
      if(previous?.file===file&&previous?.state==="Ready"&&previous.modified===info.mtimeMs)return;
      supplierRows(csv((await fs.readFile(file,"utf8")).replace(/^\uFEFF/,"")));
      files.set(key,{...record,state:"Ready",modified:info.mtimeMs});
      if(previous?.state!=="Ready"||previous.file!==file)notify();
    }catch(e){
      const message=!file?"Configure a separate absolute supplier directory":
        drive==="Google Drive"&&!record.provisioned?"Check Google Drive mount or DESK_GOOGLE_DRIVE_DIR":
        e.code==="ENOENT"?"Waiting for file":"Check CSV header or file access";
      const changed=previous?.state!==message||previous?.file!==file;
      files.set(key,{...record,state:message});
      if(changed)notify();
    }
  }
  async function json(url,options){
    const response=await request(url,{...options,redirect:"error",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error("HTTP "+response.status);
    let size=0;
    const chunks=[];
    for await(const bytes of response.body){
      if((size+=bytes.length)>2000000)throw Error("Response too large");
      chunks.push(bytes);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }
  async function googleToken(){
    if(token&&now()<expires)return token;
    const key=JSON.parse(await fs.readFile(env.DESK_GOOGLE_CREDENTIALS,"utf8"));
    if(key.type!=="service_account")throw Error("Invalid credentials");
    const encode=obj=>Buffer.from(JSON.stringify(obj)).toString("base64url");
    const aud="https://oauth2.googleapis.com/token",iat=Math.floor(now()/1000);
    const claims={iss:key.client_email,scope:"https://www.googleapis.com/auth/spreadsheets.readonly",aud,iat,exp:iat+3600};
    const input=encode({alg:"RS256",typ:"JWT"})+"."+encode(claims);
    const assertion=input+"."+crypto.sign("RSA-SHA256",Buffer.from(input),key.private_key).toString("base64url");
    const data=await json(aud,{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
    if(!data.access_token)throw Error("Google authentication failed");
    token=data.access_token;expires=now()+(data.expires_in-120)*1000;
    return token;
  }
  async function read(group){
    const {provider,desk,sheet,reference}=group[0];
    if(provider==="dhl"){
      const url=new URL("https://api-eu.dhl.com/track/shipments");
      url.searchParams.set("trackingNumber",reference);
      const payload=await json(url,{headers:{"DHL-API-Key":env.DESK_DHL_KEY}});
      return group.map(link=>dhlEvent(payload,link.reference,link.config));
    }
    let rows;
    if(provider==="sheets"){
      if(!/^[\w-]{10,160}$/.test(sheet))throw Error("Invalid sheet ID");
      const url="https://sheets.googleapis.com/v4/spreadsheets/"+sheet+"/values/Shipments!A:D";
      rows=(await json(url,{headers:{Authorization:"Bearer "+await googleToken()}})).values;
    }else{
      if(!/^[-a-z0-9_]{1,60}$/.test(desk))throw Error("Invalid desk");
      const file=provision?supplierFile(desk,group[0].supplier,group[0].drive):path.join(supplierDir,desk+".csv");
      if(!file)throw Error("Supplier directory unavailable");
      if((await fs.stat(file)).size>2000000)throw Error("Supplier file too large");
      rows=csv((await fs.readFile(file,"utf8")).replace(/^\uFEFF/,""));
    }
    const updates=supplierRows(rows);
    return group.map(link=>updates.filter(u=>u.reference===link.reference)
      .sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt))[0]);
  }
  function report(link,message){
    const key=JSON.stringify([link.desk,link.po,link.source]);
    const old=health.get(key);
    health.set(key,{desk:link.desk,po:link.po,source:link.source,provider:link.provider,message,checked:now()});
    if(old?.message!==message)notify();
  }
  async function tick(){
    if(stopped||paused())return;
    if(busy){rerun=true;return}
    busy=true;
    try{
      const groups=new Map();
      for(const {id:desk,data} of state()){
        if(provision)for(const supplier of data.suppliers)await prepare(desk,supplier,supplierDrive(data,supplier));
        if(stopped)return;
        for(const p of data.purchases){
          if(p.cancelled||p.received===p.qty||p.shippingStatus==="delivered")continue;
          for(const [source,ref] of Object.entries(p.tracking??{})){
            const {provider,sheet}=p.connectors?.[source]??{};
            if(!Object.hasOwn(enabled,provider))continue;
            const link={desk,supplier:p.supplier,po:p.id,source,reference:ref,provider,sheet,config:data.config};
            if(!enabled[provider]){report(link,"Setup required");continue}
            if(provider==="csv"&&provision)link.drive=supplierDrive(data,p.supplier);
            const key=link.drive?JSON.stringify([provider,desk,p.supplier,link.drive]):provider+":"+(sheet??(provider==="dhl"?ref:desk));
            if(!groups.has(key))groups.set(key,[]);
            groups.get(key).push(link);
          }
        }
      }
      const order=[...groups].sort(([a],[b])=>(last.get(a)?.checked??0)-(last.get(b)?.checked??0));
      for(const [key,group] of order){
        if(stopped||paused())return;
        const provider=group[0].provider;
        if(provider==="dhl"){
          // One pooled request per six minutes across desks, including restarts.
          if(now()-(last.get("dhl")?.checked??0)<360000){
            for(const l of group)if(!health.has(JSON.stringify([l.desk,l.po,l.source])))report(l,"Queued");
            continue;
          }
          mark.run("dhl",now());mark.run(key,now());
        }else{
          if(next.get(key)>now())continue;
          next.set(key,now()+(provider==="csv"?5000:60000));
        }
        try{
          const events=await read(group);
          if(stopped||paused())return;
          group.forEach((link,i)=>{
            const event=events[i];
            if(!event)return report(link,"Reference or scan not found");
            try{
              const eventId=provider+"-"+crypto.createHash("sha256").update(JSON.stringify(event)).digest("hex");
              const {desk,po,source}=link;
              apply({...event,provider,desk,po,source,eventId,sheet:link.sheet,drive:link.drive});
              report(link,"Connected");
            }catch{report(link,"Check shipment data and planning dates")}
          });
        }catch(e){
          if(stopped)return;
          const message=e.code==="ENOENT"?"Waiting for file":/^HTTP \d+$/.test(e.message)?e.message:"Check connection or source format";
          for(const l of group)report(l,message);
        }
      }
    }finally{
      busy=false;
      if(rerun){rerun=false;queueMicrotask(wake)}
    }
  }
  function wake(){tick().catch(()=>console.error("Shipment connector cycle failed"))}
  const timer=setInterval(wake,5000).unref();
  return {status,wake,tick,close(){stopped=true;clearInterval(timer)}};
}
module.exports={startConnectors,dhlEvent,supplierRows,csv};
