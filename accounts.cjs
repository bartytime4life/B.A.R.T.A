// Who may use the desk, and an uneditable record of what each person changed.
// Roles and control rules: docs/alignment/roles.json. Sign-in turns on when the first account is made.
const {randomBytes,randomUUID,scrypt,timingSafeEqual}=require("node:crypto");
const {promisify}=require("node:util");
const derive=promisify(scrypt);
const COST={N:32768,r:8,p:1,maxmem:67108864}, IDLE=12*3600000, LOCKOUT=60000;
const roles={planner:"Planner",buyer:"Buyer",receiver:"Receiver",site_admin:"Site admin"};
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status})};

async function seal(password){
  check(typeof password==="string"&&password.length>=10&&password.length<=200,"Use a password of 10 to 200 characters.");
  const salt=randomBytes(16);
  return salt.toString("hex")+":"+(await derive(password,salt,32,COST)).toString("hex");
}
async function matches(password,sealed){
  const [salt,hash]=sealed.split(":").map(v=>Buffer.from(v,"hex"));
  return timingSafeEqual(await derive(String(password).slice(0,200),salt,32,COST),hash);
}

// Only what differs between two versions of a record, so an entry stays readable.
function difference(before,after){
  if(JSON.stringify(before)===JSON.stringify(after))return null;
  const [a,b]=[before,after].map(index);
  if(!a||!b)return [before,after];
  const old=Object.create(null),next=Object.create(null);
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
    const change=difference(a[key],b[key]);
    if(!change)continue;
    if(change[0]!==undefined)old[key]=change[0];
    if(change[1]!==undefined)next[key]=change[1];
  }
  return [old,next];
}
// Lists of records are compared by name or ID, not by position.
function index(value){
  if(!value||typeof value!=="object")return null;
  if(!Array.isArray(value))return value;
  if(!value.every(v=>v&&typeof v==="object"))return null;
  const key=["signal","name","id"].find(k=>value.every(v=>v[k]!==undefined)&&new Set(value.map(v=>v[k])).size===value.length);
  const map=Object.create(null);
  value.forEach((v,i)=>{map[key?v[key]:i]=v});
  return map;
}
function subject(action,data,desk){
  const type=action.type;
  if(["sale","fill","cancelSale","returnSale","correctSale","saleBuyer"].includes(type))
    return ["demand_signal",data.sales.find(s=>s.source===action.source&&s.id===action.id)?.signal];
  if(type==="purchase")return ["purchase_order",data.purchases.at(-1).id];
  if(["arrival","tracking","delivery","cancel","receive"].includes(type))return ["purchase_order",action.id];
  if(["supplier","supplierAccess"].includes(type))return ["vendor",action.name];
  if(["adjust","transfer","build"].includes(type))return ["stock_movement",action.item];
  if(["lock","unlock"].includes(type))return ["production_order",action.id];
  if(type==="shipment")return ["shipment",action.shipment.id];
  if(type==="return")return ["arrival",action.arrival.id];
  if(type==="location")return ["location",action.name];
  return ["desk",desk];
}

function startAccounts({db,now=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS desk_user(
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, roles TEXT NOT NULL,
      password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1) STRICT;
    CREATE TABLE IF NOT EXISTS change_record(
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id TEXT, user_name TEXT NOT NULL, desk TEXT,
      record_type TEXT NOT NULL, record_id TEXT NOT NULL, action TEXT NOT NULL,
      before TEXT, after TEXT, request_id TEXT NOT NULL, source TEXT NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS change_by_desk ON change_record(desk,id);
    CREATE TRIGGER IF NOT EXISTS keep_change BEFORE UPDATE ON change_record
      BEGIN SELECT RAISE(ABORT,'change records cannot be edited'); END;
    CREATE TRIGGER IF NOT EXISTS keep_changes BEFORE DELETE ON change_record
      BEGIN SELECT RAISE(ABORT,'change records cannot be deleted'); END;`);
  const sessions=new Map(),failures=new Map();
  const key=randomBytes(32).toString("hex"); // For the Windows tray and monitor. New at every start.
  const find=id=>db.prepare("SELECT * FROM desk_user WHERE id=?").get(id);
  const required=()=>!!db.prepare("SELECT 1 FROM desk_user").get();
  const present=u=>({id:"u-"+u.id,name:u.name,roles:JSON.parse(u.roles),active:!!u.active});
  const list=()=>db.prepare("SELECT * FROM desk_user ORDER BY name").all().map(present);
  const open={id:null,name:"Not signed in",roles:["planner","site_admin"]};
  const same=(a,b)=>typeof a==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

  function token(req){return /(?:^|;\s*)desk_session=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie??"")?.[1]}
  // The person behind a request, or null when they have to sign in.
  function identify(req){
    if(!required())return open;
    const session=sessions.get(token(req));
    if(!session)return null;
    const user=find(session.user);
    // A changed password or a closed account ends its sessions.
    if(!user?.active||user.password!==session.password||now()-session.seen>IDLE){sessions.delete(token(req));return null}
    session.seen=now();
    return present(user);
  }
  const local=req=>same(req.headers["x-desk-key"],key)?{id:null,name:"Windows tray",roles:[]}:null;
  function begin(user){
    for(const [k,s] of sessions)if(now()-s.seen>IDLE)sessions.delete(k);
    const id=randomBytes(32).toString("hex");
    sessions.set(id,{user:user.id,password:user.password,seen:now()});
    return id;
  }
  async function signIn({name,password}){
    const typed=String(name??"").trim().replace(/\s+/g," "),who=typed.toLowerCase(),entry=failures.get(who);
    check(!(entry?.count>=5&&now()-entry.at<LOCKOUT),"Too many attempts. Wait a minute, then try again.",429);
    const user=db.prepare("SELECT * FROM desk_user WHERE name=? AND active=1").get(typed);
    // Unknown names take as long as wrong passwords.
    const ok=await matches(password,user?.password??"00".repeat(16)+":"+"00".repeat(32));
    if(!user||!ok){
      if(failures.size>1000)failures.clear();
      failures.set(who,{count:(failures.get(who)?.count??0)+1,at:now()});
      check(false,"The name or password is not right.",401);
    }
    failures.delete(who);
    return {token:begin(user),user:present(user)};
  }
  const signOut=req=>sessions.delete(token(req));

  function record(actor,{desk=null,type,id,action,before=null,after=null,request=randomUUID(),source={kind:"screen"}}){
    db.prepare("INSERT INTO change_record(at,user_id,user_name,desk,record_type,record_id,action,before,after,request_id,source) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .run(new Date(now()).toISOString(),actor.id,actor.name,desk,type,String(id),action,
        before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after),request,JSON.stringify(source));
  }
  // IDs and requirements follow from the change itself, so they are left out.
  const trim=data=>{if(!data)return null;const {counters,forecastSignals,requirements,...rest}=data;return rest};
  function recordDesk(actor,desk,action,before,after,extra){
    const [type,id]=subject(action,after,desk);
    const [old,next]=before?difference(trim(before),trim(after))??[null,null]:[null,trim(after)];
    record(actor,{desk,type,id:id??desk,action:action.type,before:old,after:next,...extra});
  }
  function changes({desk,before,users}){
    const rows=db.prepare(`SELECT * FROM change_record WHERE id<? AND (desk=? OR (desk IS NULL AND ?)) ORDER BY id DESC LIMIT 51`)
      .all(Number(before)||Number.MAX_SAFE_INTEGER,desk??"",users?1:0);
    return {more:rows.length>50,changes:rows.slice(0,50).map(r=>({...r,module:"desk",
      before:JSON.parse(r.before),after:JSON.parse(r.after),source:JSON.parse(r.source)}))};
  }

  function cleanName(name){
    const clean=String(name??"").trim().replace(/\s+/g," ");
    check(clean&&clean.length<=60,"Enter a name of 1 to 60 characters.");
    return clean;
  }
  function cleanRoles(list){
    check(Array.isArray(list)&&list.length&&list.every(r=>Object.hasOwn(roles,r)),"Choose a role.");
    return Object.keys(roles).filter(r=>list.includes(r));
  }
  function transaction(work){
    db.exec("BEGIN IMMEDIATE");
    try{const result=work();db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}
  }
  const note=(actor,user,action,before,after)=>record(actor,{type:"user",id:"u-"+user,action,before,after});
  // The first account always gets both roles, so nobody is locked out of settings.
  async function command(actor,{command,...a}){
    const first=!required(),admin=actor.roles.includes("site_admin");
    if(command==="create"){
      check(admin,"Only a site admin can add people.",403);
      const name=cleanName(a.name),given=first?["planner","site_admin"]:cleanRoles(a.roles),sealed=await seal(a.password);
      return transaction(()=>{
        check(first!==required(),"Someone else just created the first account. Sign in.",409);
        check(!db.prepare("SELECT 1 FROM desk_user WHERE name=?").get(name),"That name is already used.");
        const id=Number(db.prepare("INSERT INTO desk_user(name,roles,password) VALUES(?,?,?)").run(name,JSON.stringify(given),sealed).lastInsertRowid);
        note(first?{id:"u-"+id,name}:actor,id,"create",null,{name,roles:given});
        return {user:present(find(id)),token:first?begin(find(id)):undefined};
      });
    }
    check(!first,"Create the first account first.");
    const id=Number(String(a.id??actor.id).slice(2)),user=find(id);
    check(user,"Unknown person.");
    const own=actor.id==="u-"+id;
    if(command==="password"){
      check(own||admin,"Only a site admin can change someone else's password.",403);
      if(own)check(await matches(a.current,user.password),"Your current password is not right.",403);
      const sealed=await seal(a.password);
      transaction(()=>{
        db.prepare("UPDATE desk_user SET password=? WHERE id=?").run(sealed,id);
        note(actor,id,"password",null,null);
      });
      return {user:present(find(id)),token:own?begin(find(id)):undefined};
    }
    check(command==="update","Unknown account command.");
    check(admin,"Only a site admin can change roles or close accounts.",403);
    const given=cleanRoles(a.roles),active=a.active!==false;
    transaction(()=>{
      const before=present(find(id));
      db.prepare("UPDATE desk_user SET roles=?,active=? WHERE id=?").run(JSON.stringify(given),+active,id);
      check(list().some(u=>u.active&&u.roles.includes("site_admin")),"Keep at least one active site admin.");
      const change=difference({roles:before.roles,active:before.active},{roles:given,active});
      if(change)note(actor,id,"update",...change);
    });
    return {user:present(find(id))};
  }
  // Run on the desk's own computer when nobody can sign in as site admin.
  async function reset(name){
    const user=db.prepare("SELECT * FROM desk_user WHERE name=?").get(cleanName(name));
    check(user,"No account has that name. Accounts: "+(list().map(u=>u.name).join(", ")||"none"));
    const password=randomBytes(9).toString("base64url"),sealed=await seal(password);
    transaction(()=>{
      db.prepare("UPDATE desk_user SET password=?,active=1 WHERE id=?").run(sealed,user.id);
      note({id:null,name:"Command line"},user.id,"password",null,null);
    });
    return password;
  }
  return {key,required,identify,local,signIn,signOut,token,command,list,record,recordDesk,changes,reset,transaction};
}
module.exports={startAccounts,difference,roles};

if(require.main===module)(async()=>{
  const [verb,...name]=process.argv.slice(2);
  if(verb!=="reset"||!name.length)throw Error('Usage: node accounts.cjs reset "Name"');
  const file=require("./server.cjs").paths(process.env).db;
  if(!require("node:fs").existsSync(file))throw Error("No desk data at "+file);
  const {DatabaseSync}=require("node:sqlite");
  const db=new DatabaseSync(file,{timeout:5000});
  try{
    console.log("New password for "+name.join(" ")+": "+await startAccounts({db}).reset(name.join(" ")));
    console.log("Sign in with it, then change it under People & changes.");
  }finally{db.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
