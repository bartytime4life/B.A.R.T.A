// Called only inside each app's host/origin and account checks.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID,createHash} = require('node:crypto');
const home = path.join(process.env.USERPROFILE || require('node:os').homedir(),'Central Storage Backups');
const limit = 1048576;
const valid = /^\d{1,10}(-\d{1,10}){3}$/;

function read(file) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > limit) throw Error();
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function put(dir, name, value) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if (fs.lstatSync(dir).isSymbolicLink()) throw Error();
  const tmp = path.join(dir,randomUUID()+'.part');
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), {flag:'wx',flush:true,mode:0o600});
    fs.renameSync(tmp, path.join(dir,name));
  } finally { fs.rmSync(tmp,{force:true}); }
}

function storage() {
  const config = path.join(home,'draft-sync.json');
  if (!fs.existsSync(config)) return;
  const {folder,space} = read(config);
  if (!folder) return;
  if (!path.isAbsolute(folder) || fs.lstatSync(folder).isSymbolicLink() ||
      !space || read(path.join(folder,'workspace.json')).space !== space) throw Error();
  return path.join(folder,'records');
}

function exchange(identity, data) {
  const app = ({Desk:'Production Demand Desk', 'Demand Desk':'Production Demand Desk',
    Planner:'Production Demand Desk', Shipping:'Shipping & Receiving',
    Purchasing:'Purchasing Manager'})[identity[0]] || identity[0];
  const prefix = createHash('sha256').update(JSON.stringify(identity)).digest('hex')+'_';
  const local = path.join(home,'Drafts');
  const entries = Object.create(null), mirrored = new Map();
  const name = id => prefix+id+'.json';
  let status = 'Local only', remote;
  function merge(dir) {
    if (!dir || !fs.existsSync(dir)) return;
    if (fs.lstatSync(dir).isSymbolicLink()) throw Error();
    const files = data.slot ? [name(data.slot)] : fs.readdirSync(dir);
    for (const file of files) {
      const id = file.slice(prefix.length,-5);
      if (!file.startsWith(prefix) || !valid.test(id) || name(id)!==file) continue;
      const full = path.join(dir,file);
      if (!fs.existsSync(full)) continue;
      const entry = read(full);
      if (dir !== local) mirrored.set(id,entry.time);
      if (Number.isSafeInteger(entry.time) && entry.time > (entries[id]?.time || 0)) {
        entries[id] = entry;
        if (dir !== local) put(local,file,entry);
      }
    }
  }
  if ('slot' in data && (typeof data.slot!=='string' || !valid.test(data.slot))) throw Error();
  merge(local);
  // Older profiles did not label files. Attribute only the authenticated scope.
  for (const [id,entry] of Object.entries(entries)) {
    if (!entry.app) {
      entry.app = app;
      put(local,name(id),entry);
    }
  }
  try {
    remote = storage();
    merge(remote);
    // Flush edits made while Drive was offline when the account next connects.
    if (remote) for (const [id,entry] of Object.entries(entries)) {
      if (entry.time > (mirrored.get(id) || 0)) put(remote,name(id),entry);
    }
    if (remote) status = 'Google Drive folder connected';
  } catch { remote = null; status = 'Google Drive unavailable'; }
  if (!data.slot) return {entries,status};
  const {slot,entry} = data;
  if (!Number.isSafeInteger(entry?.time) || entry.time<=0 || entry.time>Date.now()+86400000 ||
      (!entry.deleted && !Array.isArray(entry.items))) throw Error();
  if (entry.time > (entries[slot]?.time || 0)) {
    entry.app = app;
    put(local,name(slot),entry);
    if (remote) {
      try { put(remote,name(slot),entry); }
      catch { status = 'Google Drive unavailable'; }
    }
  }
  return {status};
}

module.exports = async function drafts(req,res,app,user,data) {
  function send(code,body) {
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(body));
  }
  if (req.method!=='POST' || req.headers['content-type']!=='application/json' ||
      !req.headers.origin || req.headers['x-suite-drafts']!=='1' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin') ||
      !user) return send(403,{});
  try {
    if (!data) {
      let size=0;
      const chunks=[];
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>limit) return send(413,{});
        chunks.push(chunk);
      }
      data=JSON.parse(Buffer.concat(chunks));
    }
    if (Buffer.byteLength(JSON.stringify(data))>limit) return send(413,{});
    const {owner} = data;
    if (!Array.isArray(owner) || owner.length>5 || owner.some(v=>v!=null && !['string','number'].includes(typeof v)))
      return send(400,{});
    // Never accept a client-supplied user as the storage principal.
    let identity;
    if (app==='Operations' && owner[0]===app) identity=owner;
    if (app==='Desk' && ['Demand Desk','Planner'].includes(owner[0]) &&
        owner[1]===(user.id ?? 'local')) identity=[owner[0],user.name,user.roles,owner[2]];
    if (app==='Shipping' && owner[0]===app && owner[2]===user.id && owner[3]===user.role)
      identity=[app,user.login,user.role,owner[1]];
    if (app==='Purchasing' && owner[0]===app && owner[1]===user.id && owner[2]===user.role)
      identity=[app,user.login,user.role,owner[3]];
    if (['Sales','Workflow'].includes(app) && owner[0]===app && owner[1]===user.login && owner[2]===user.role)
      identity=[app,user.login,user.role,owner[3]];
    if (!identity) return send(403,{});
    return send(200,exchange(identity,data));
  } catch { return send(400,{error:'Draft unavailable'}); }
};
