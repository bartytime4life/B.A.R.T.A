const path=require("node:path");
const fs=require("node:fs/promises");
const {execFile}=require("node:child_process");
const {createHash}=require("node:crypto");

function reauthorize(){
  return Object.assign(Error("Google Drive cannot renew access. Choose Connect Google Drive in Purchasing."),{reauthorize:true});
}

// Never forward rclone diagnostics or credential material to the event log.
function driveError(code,stderr){
  if(/\binvalid_grant\b|token has been expired or revoked|refresh token (?:is )?(?:missing|expired|revoked)|empty token found|no refresh token|token expired and there's no refresh token/i.test(stderr))
    return reauthorize();
  return Object.assign(Error("Check Google Drive connection and sync."),{status:[3,4].includes(code)?404:503});
}

function tokenExpiry(config){
  const section=config.replace(/^\uFEFF/,"").split(/^\s*\[deskgoogle\]\s*$/m)[1]?.split(/^\s*\[/m)[0];
  const entry=section?.match(/^\s*token\s*=\s*(.+)$/m);
  if(!entry)throw reauthorize();
  let token;
  try{token=JSON.parse(entry[1])}catch{throw Error("Cannot read Google Drive renewal status.")}
  if(!token?.refresh_token)throw reauthorize();
  const expires=Date.parse(token.expiry);
  if(!Number.isFinite(expires))throw Error("Google Drive expiration time unavailable.");
  return expires;
}

function desktopClient(json){
  const client=json?.installed;
  if(!/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(client?.client_id||"")||
    typeof client.client_secret!=="string"||!client.client_secret.trim()||
    !client.redirect_uris?.includes("http://localhost"))
    throw Error("Expected Google OAuth credentials for a desktop application.");
  return {RCLONE_CONFIG_DESKGOOGLE_CLIENT_ID:client.client_id,
    RCLONE_CONFIG_DESKGOOGLE_CLIENT_SECRET:client.client_secret,
    RCLONE_CONFIG_DESKGOOGLE_SCOPE:"drive.metadata.readonly"};
}

function validateGoogleRequest(redirect,clientID){
  const url=new URL(redirect);
  const q=url.searchParams;
  if(url.origin!=="https://accounts.google.com"||
    q.getAll("client_id").length!==1||q.get("client_id")!==clientID||
    q.getAll("scope").length!==1||q.get("scope")!=="https://www.googleapis.com/auth/drive.metadata.readonly"||
    q.get("redirect_uri")!=="http://127.0.0.1:53682/"||q.get("response_type")!=="code")
    throw Error("Unexpected Google sign-in request.");
}

function inspect(item,subject){
  const meta=item?.Metadata;
  let grants;
  try{grants=JSON.parse(meta?.permissions)}catch{}
  if(Array.isArray(grants)&&grants.some(p=>p?.role&&p.role!=="owner"))
    throw Object.assign(Error(subject+" shared. Review access in Google Drive."),{sharing:true,subject});
  if(!item?.ID||!meta?.owner||!Array.isArray(grants)||grants.length!==1||
    grants[0]?.role!=="owner"||grants[0].type!=="user"||grants[0].deleted||
    grants[0].emailAddress?.toLowerCase()!==meta.owner.toLowerCase())
    throw Error(subject+" owner-only access could not be confirmed.");
  return meta.owner.toLowerCase();
}

function googlePermissions(env){
  const home=path.join(env.LOCALAPPDATA||"","ProductionDemandDesk");
  const config=path.join(home,"desk-google-drive.conf");
  const credentials=path.join(home,"google-desktop.json");
  const arch=(process.env.PROCESSOR_ARCHITEW6432||process.env.PROCESSOR_ARCHITECTURE||"").toLowerCase()==="arm64"?"arm64":"amd64";
  const exe=env.DESK_RCLONE||path.join(home,"rclone-v1.76.1-windows-"+arch,"rclone.exe");
  const mount=env.DESK_GOOGLE_MY_DRIVE||"G:/My Drive";
  const directory=env.DESK_GOOGLE_DRIVE_DIR;
  const remote="deskgoogle:";
  const flags=["--drive-skip-shortcuts","--drive-auth-owner-only","--metadata","--drive-metadata-permissions","read"];
  let child,owner,base,page="";
  async function run(args,login=false){
    let options;
    try{options=desktopClient(JSON.parse((await fs.readFile(credentials,"utf8")).replace(/^\uFEFF/,"")))}
    catch{throw Error("Install the Google desktop client JSON in the local Demand Desk folder.")}
    return new Promise((resolve,reject)=>{
      if(child)return reject(Error("Google Drive check in progress."));
      const proc=child=execFile(exe,["--config",config,"--ask-password=false","--retries","1",
        "--low-level-retries","2",...args],{env:{...process.env,...options},windowsHide:true,timeout:login?600000:45000,maxBuffer:2000000},
        (err,out,stderr)=>{
          if(child===proc){child=null;page=""}
          if(err)return reject(login?Error("Google sign-in incomplete."):driveError(err.code,stderr));
          if(login)return resolve();
          try{resolve(JSON.parse(out))}catch{reject(Error("Google Drive metadata unavailable."))}
        });
      if(login){
        let buffer="",checking=false;
        proc.stderr.on("data",async chunk=>{
          if(checking||child!==proc)return;
          buffer=(buffer+chunk).slice(-4096);
          const link=buffer.match(/http:\/\/127\.0\.0\.1:53682\/auth\?state=[a-zA-Z0-9_.~%=-]+(?=\s)/)?.[0];
          if(!link)return;
          checking=true;
          try{
            const response=await fetch(link,{redirect:"manual",signal:AbortSignal.timeout(5000)});
            validateGoogleRequest(response.headers.get("location"),options.RCLONE_CONFIG_DESKGOOGLE_CLIENT_ID);
            if(child===proc)page=link;
          }catch{proc.kill()}
        });
      }
    });
  }
  function setup(){
    if(!env.LOCALAPPDATA||!directory||!path.isAbsolute(directory)||!path.isAbsolute(mount))
      throw Error("Configure Google Drive for desktop.");
    base=path.relative(mount,directory).split(path.sep).join("/");
    if(!base||path.isAbsolute(base)||base.split("/").some(s=>!s||s===".."||s===".")||/[\\:*?{}\[\]]/.test(base))
      throw Error("Choose a dedicated supplier folder inside My Drive.");
  }
  async function folder(relative){
    const parts=relative.split("/");
    const name=parts.pop();
    const rows=await run(["lsjson",remote+parts.join("/"),"--dirs-only","--include","/"+name+"/",...flags]);
    const match=rows.filter(r=>r.IsDir&&r.Name===name);
    if(!match.length)throw Object.assign(Error("Waiting for Google Drive sync."),{status:404});
    if(match.length!==1||!match[0].ID)throw Error("Ambiguous Google Drive folder.");
    return match[0];
  }
  async function probe(){
    setup();
    const item=await folder(base);
    if(!item.Metadata?.owner)throw Error("Google Drive owner unavailable.");
    owner=item.Metadata.owner.toLowerCase();
    return createHash("sha256").update(item.ID+"|"+owner).digest("hex");
  }
  async function connect(authorize=false){
    setup();
    await fs.access(mount);
    await fs.mkdir(directory,{recursive:true});
    if(authorize){
      await fs.mkdir(home,{recursive:true});
      // Continuing OAuth in a fresh rclone process can reset the requested scope.
      await run(["config","create","deskgoogle","drive","scope","drive.metadata.readonly",
        "metadata_permissions","read","config_auth_no_browser","true","--drive-scope","drive.metadata.readonly"],true);
    }
    // A random local folder proves the OAuth account sees this particular mount.
    const marker=await fs.mkdtemp(path.join(directory,"desk-check-"));
    try{
      for(let attempt=0;attempt<20;attempt++){
        try{await folder(base+"/"+path.basename(marker));return await probe()}
        catch(e){if(e.status!==404)throw e}
        await new Promise(resolve=>setTimeout(resolve,3000));
      }
      throw Error("Confirm Google Drive sync and choose the account mounted on this PC.");
    }finally{await fs.rmdir(marker)}
  }
  async function checkPrivate(relative){
    if(!owner||!relative.startsWith(base+"/")||relative.split("/").some(s=>!s||s==="."||s==="..")||/[\\:]/.test(relative))
      throw Error("Folder outside the connected Google Drive.");
    const dir=await folder(relative);
    if(inspect(dir,"Supplier folder")!==owner)throw Error("Unexpected supplier folder owner.");
    const rows=await run(["lsjson",remote+relative,...flags]);
    if(rows.length!==1||rows[0].IsDir||rows[0].Name!=="shipments.csv")
      throw Error("Waiting for a folder containing only shipments.csv.");
    if(inspect(rows[0],"Shipment CSV")!==owner)throw Error("Unexpected shipment file owner.");
  }
  function close(){child?.kill();owner=null}
  async function expiry(){
    let contents;
    try{contents=await fs.readFile(config,"utf8")}catch(e){
      if(e.code==="ENOENT")throw reauthorize();
      throw Error("Cannot read Google Drive renewal status.");
    }
    return tokenExpiry(contents);
  }
  return {connect,probe,checkPrivate,expiry,close,mount,directory,get page(){return page},
    async disconnect(){close();await fs.rm(config,{force:true})}};
}
module.exports=googlePermissions;
module.exports.inspect=inspect;
module.exports.desktopClient=desktopClient;
module.exports.validateGoogleRequest=validateGoogleRequest;
module.exports.tokenExpiry=tokenExpiry;
module.exports.driveError=driveError;
