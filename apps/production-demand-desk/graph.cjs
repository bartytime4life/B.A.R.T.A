const {spawn}=require("node:child_process");
const path=require("node:path");
const fs=require("node:fs/promises");
const {createHash}=require("node:crypto");

function inside(root,file){
  const rel=path.relative(root,file);
  return !path.isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+path.sep);
}
function checkItem(item){
  const m=item?.Metadata;
  if(!m||!m.permissions)throw Error("Permission metadata unavailable. Check OneDrive.");
  let rows;
  try{rows=JSON.parse(m.permissions)}catch{throw Error("Unreadable OneDrive permissions.")}
  // Personal OneDrive returns a webUrl even on the owner's own permission.
  if((Array.isArray(rows)&&rows.some(p=>p?.link?.scope||p?.link?.type||p?.invitation||
    p?.roles?.some(role=>role==="write"||role==="read")))||m["shared-scope"]||m["shared-by-id"])
    throw Object.assign(Error("Sharing detected. Review Manage access in OneDrive."),{sharing:true});
  const p=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  const user=p?.grantedToV2?.user?.id||p?.grantedTo?.user?.id;
  if(!user||p.roles?.length!==1||p.roles[0]!=="owner"||p.invitation||
    (p.link&&Object.keys(p.link).some(k=>k!=="webUrl"))||
    m["shared-scope"]||m["shared-by-id"])throw Error("Review sharing in OneDrive. Owner-only access could not be confirmed.");
  return user;
}
function loginLink(message){
  const match=message.match(/http:\/\/127\.0\.0\.1:53682\/auth\?state=[a-zA-Z0-9_.~%=-]+(?=\s|$)/);
  return match?.[0];
}

function graph(env){
  const home=path.join(env.LOCALAPPDATA||"","ProductionDemandDesk");
  const arch=(process.env.PROCESSOR_ARCHITEW6432||process.env.PROCESSOR_ARCHITECTURE||"").toLowerCase()==="arm64"?"arm64":"amd64";
  const exe=env.DESK_RCLONE||path.join(home,"rclone-v1.76.1-windows-"+arch,"rclone.exe");
  const config=path.join(home,"private-onedrive.conf");
  let page="",account="",child,identity="";
  const remote="desk:";
  const base=env.OneDrive&&path.relative(env.OneDrive,__dirname).split(path.sep).join("/");
  function run(args,onLink){
    return new Promise((resolve,reject)=>{
      if(child)return reject(Error("OneDrive is busy."));
      const proc=child=spawn(exe,["--config",config,"--ask-password=false","--retries","1","--low-level-retries","2",...args],
        {windowsHide:true,stdio:["ignore","pipe","pipe"],timeout:onLink?600000:60000});
      let out="",err="",failed=false;
      proc.stdout.setEncoding("utf8");proc.stderr.setEncoding("utf8");
      proc.stdout.on("data",s=>{
        out+=s;
        if(out.length>2000000){failed=true;proc.kill()}
      });
      proc.stderr.on("data",s=>{
        err=(err+s).slice(-4096);
        if(onLink&&!page&&child===proc&&err.includes("\n")){
          const url=loginLink(err.split("\n").slice(0,-1).join("\n"));
          if(url){page=url;onLink()}
        }
      });
      proc.on("error",()=>{failed=true});
      proc.on("close",code=>{
        if(child!==proc)return reject(Error("OneDrive request canceled."));
        child=null;page="";
        if(failed)return reject(Error("Check the rclone installation and response size."));
        if(code!==0){
          if(/invalid_grant|unauthorized|refresh token|401 /i.test(err))return reject(Object.assign(Error("Microsoft requires a new sign-in."),{status:401}));
          if([3,4].includes(code)||/not found|404 /i.test(err))return reject(Object.assign(Error("Waiting for OneDrive sync."),{status:404}));
          return reject(Object.assign(Error(onLink?"Microsoft sign-in did not complete. Retry in the browser.":"OneDrive request failed. Check the connection."),{transient:!onLink}));
        }
        if(!out.trim()&&args[0]==="config")return resolve({});
        try{resolve(JSON.parse(out))}catch{reject(Error("Invalid OneDrive response."))}
      });
    });
  }
  async function folder(relative,flags=[]){
    // Directory --stat returns a synthetic root without an ID or permissions.
    const index=relative.lastIndexOf("/");
    const name=relative.slice(index+1);
    const parent=index<0?"":relative.slice(0,index);
    const entries=await run(["lsjson",remote+parent,"--dirs-only","--include","/"+name+"/","--no-mimetype",...flags]);
    const match=entries.filter(e=>e.Name===name&&e.IsDir);
    if(match.length!==1)throw Object.assign(Error("Waiting for OneDrive sync."),{status:404});
    return match[0];
  }
  async function probe(){
    const entry=await folder(base);
    if(!entry?.ID||!entry.IsDir)throw Error("Cannot identify the synced project folder.");
    return "rclone:"+createHash("sha256").update(entry.ID).digest("hex");
  }
  async function authorize(notify){
    const options=["access_scopes","Files.Read offline_access","metadata_permissions","read","config_auth_no_browser","true","--non-interactive"];
    let step=await run(["config","create","desk","onedrive",...options]);
    for(let n=0;n<8&&step.State;n++){
      if(step.Error)throw Error("Microsoft could not select the OneDrive library.");
      let answer="true";
      const question=step.Option?.Name;
      if(question==="config_type")answer="onedrive";
      else if(question==="config_driveid"){
        const drives=step.Option.Examples||[];
        const candidates=drives.length===1?drives:drives.filter(d=>/^OneDrive \((personal|business)\)$/i.test(d.Help));
        if(candidates.length!==1||!candidates[0].Value)throw Error("No unique OneDrive library found.");
        answer=candidates[0].Value;
      }else if(!["config_refresh_token","config_is_local","config_drive_ok"].includes(question))
        throw Error("Unexpected OneDrive setup prompt.");
      step=await run(["config","update","desk",...options,"--continue","--state",step.State,"--result",answer],
        question==="config_is_local"?notify:undefined);
    }
    if(step.State||step.Error)throw Error("OneDrive setup incomplete.");
  }
  async function connect(notify,personal,expected){
    if(!env.LOCALAPPDATA||!base||!inside(env.OneDrive,__dirname)||inside(env.OneDrive,home))
      throw Error("Keep the desk inside OneDrive and the client configuration outside it.");
    await fs.mkdir(home,{recursive:true});
    let id;
    try{id=await probe()}catch(e){
      if(expected)throw e;
      await authorize(notify);
      id=await probe();
    }
    if(expected&&expected!==id)throw Error("OneDrive account changed. Check the synced folder.");
    identity=id;account="Cloud monitoring";
    return id;
  }
  async function checkPrivate(relative){
    if(!account||!relative.startsWith(base+"/")||relative.split("/").some(p=>!p||p==="."||p==="..")||/[\\:]/.test(relative))
      throw Error("Folder outside the connected desk.");
    const target=remote+relative;
    const flags=["--metadata","--onedrive-metadata-permissions","read"];
    const dir=await folder(relative,flags);
    if(!dir.IsDir)throw Error("Unexpected supplier path.");
    const inspect=(item,subject)=>{
      try{return checkItem(item)}catch(e){e.subject=subject;throw e}
    };
    const owner=inspect(dir,"Supplier folder");
    const files=await run(["lsjson",target,...flags]);
    if(!Array.isArray(files)||files.length!==1||files[0].Name!=="shipments.csv"||files[0].IsDir)
      throw Error("Waiting for a folder containing only shipments.csv.");
    if(owner!==inspect(files[0],"Shipment CSV"))throw Error("Folder and shipment file owners differ.");
  }
  async function verifyResume(expected=identity){
    if(!expected||await probe()!==expected)throw Error("OneDrive account changed. Check the synced folder.");
  }
  function close(){child?.kill();child=null;page="";account="";identity=""}
  async function disconnect(){close();await fs.rm(config,{force:true})}
  return {connect,close,disconnect,checkPrivate,verifyResume,readOnly:true,
    get page(){return page},get account(){return account}};
}
module.exports=graph;
module.exports.checkItem=checkItem;
module.exports.loginLink=loginLink;
