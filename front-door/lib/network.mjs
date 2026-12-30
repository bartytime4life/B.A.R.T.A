// Per-installation localhost choices. Selected numbers are not reservations: open sockets are.
import { createServer } from 'node:net';
import { networkInterfaces, homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, lstatSync, rmSync, realpathSync, existsSync } from 'node:fs';
import { isAbsolute, join, resolve, relative, dirname } from 'node:path';

export class NetworkError extends Error {}
export const portNumber = value => {
  if (!/^[0-9]+$/.test(String(value)) || !Number.isInteger(Number(value)) || Number(value)<1024 || Number(value)>65535)
    throw new NetworkError('Choose a whole port number from 1024 to 65535.');
  return Number(value);
};
export function assignedAddresses(interfaces, readInterfaces=networkInterfaces) {
  if (interfaces === undefined) {
    try { interfaces = readInterfaces(); }
    catch (error) {
      // Local practice needs no adapter list. Never offer an unverified LAN address.
      if (error?.syscall === 'uv_interface_addresses' || ['EPERM','EACCES'].includes(error?.code)) return [];
      throw error;
    }
  }
  return [...new Set(Object.values(interfaces).flat().filter(x=>x && !x.internal && x.family==='IPv4' &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>x.address))];
}
export const defaultDirectory = env => join(env.LOCALAPPDATA || join(homedir(), '.local','share'), 'Business Suite','Network');
function privateFolder(path) {
  mkdirSync(path,{recursive:true,mode:0o700});
  const s=lstatSync(path);
  if(s.isSymbolicLink() || !s.isDirectory() || process.platform!=='win32' && (s.uid!==process.getuid() || s.mode & 0o077))
    throw new NetworkError('Use a private installation folder owned by your account.');
}
function keys(object, allowed) {
  if(!object || typeof object!=='object' || Array.isArray(object) || Object.keys(object).some(k=>!allowed.includes(k)))
    throw new NetworkError('Unexpected network settings. Do not put passwords or keys in this file.');
}
export function validate(config,defaults,mode,addresses=assignedAddresses()) {
  keys(config,['version','id','mode','allocation','bind','ports','lanAddress']);
  if(config.version!==1 || !/^[0-9a-f-]{36}$/.test(config.id) || config.mode!==mode || config.bind!=='127.0.0.1' || !['automatic','manual'].includes(config.allocation))
    throw new NetworkError('This network file does not belong to the selected practice/live installation.');
  keys(config.ports,Object.keys(defaults));
  if(Object.keys(config.ports).length!==Object.keys(defaults).length) throw new NetworkError('Select a port for every app.');
  const ports=Object.values(config.ports).map(portNumber);
  if(new Set(ports).size!==ports.length) throw new NetworkError('Two apps cannot use the same port.');
  if(config.lanAddress!==null && !addresses.includes(config.lanAddress))
    throw new NetworkError('Choose a private address already assigned to this computer. Nothing was changed.');
  return config;
}
function hold(port) {
  return new Promise((yes,no)=>{
    const server=createServer(socket=>socket.destroy());
    server.once('error',no);
    server.listen({host:'127.0.0.1',port,exclusive:true},()=>{server.removeListener('error',no);server.on('error',()=>{});yes(server);});
  });
}
const close=server=>new Promise(done=>server.close(done));
async function available(preferred,used) {
  for(let port=preferred, tries=0;tries<1000;tries++,port=port===65535?1024:port+1) {
    if(used.has(port))continue;
    try{return {port,server:await hold(port)};}catch(e){if(e.code!=='EADDRINUSE' && e.code!=='EACCES')throw e;}
  }
  throw new NetworkError('No available local port was found. Choose another range manually.');
}
export class NetworkRuntime {
  held=new Map();
  constructor(directory,mode,defaults) {
    if(!isAbsolute(directory))throw new NetworkError('Use an absolute private installation folder.');
    const repo=resolve(import.meta.dirname,'../..');
    if(!relative(repo,directory).startsWith('..') && !isAbsolute(relative(repo,directory)))throw new NetworkError('Keep installation settings outside the repository.');
    this.directory=join(directory,mode); this.mode=mode; this.defaults=defaults;
    privateFolder(this.directory);
    for(let parent=realpathSync(this.directory);;parent=dirname(parent)) {
      if(existsSync(join(parent,'.git')))throw new NetworkError('Keep installation settings outside every Git repository.');
      if(dirname(parent)===parent)break;
    }
    this.file=join(this.directory,'network.json');this.lock=join(this.directory,'launcher.lock');
  }
  static async open(directory,mode,defaults,{reconfigure=false,ports=null}={}) {
    const runtime=new NetworkRuntime(directory,mode,defaults);
    try {mkdirSync(runtime.lock,{mode:0o700});}catch(e){
      if(e.code==='EEXIST')throw new NetworkError('This installation is already open, or its last launch did not close cleanly. Reopen its saved address; do not start another copy.');
      throw e;
    }
    runtime.ownsLock=true;
    writeFileSync(join(runtime.lock,'owner.json'),JSON.stringify({pid:process.pid}),{mode:0o600});
    try {
      let saved;
      try{const file=lstatSync(runtime.file);if(file.isSymbolicLink() || !file.isFile() || process.platform!=='win32' && (file.uid!==process.getuid() || file.mode & 0o077))throw new NetworkError('Network settings must be a private regular file owned by your account.');saved=JSON.parse(readFileSync(runtime.file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
      if(saved)validate(saved,defaults,mode);
      if(saved && !reconfigure) {
        validate(saved,defaults,mode);runtime.config=saved;
        for(const [id,port] of Object.entries(saved.ports)) {
          try{runtime.held.set(id,await hold(port));}catch(e){throw new NetworkError(`Port ${port} for ${id} is occupied. Use network setup to choose replacements; the other program was left running.`);}
        }
      } else {
        runtime.config={version:1,id:saved?.id??randomUUID(),mode,allocation:ports?'manual':'automatic',bind:'127.0.0.1',ports:{},lanAddress:null};
        if(ports)validate({...runtime.config,ports},defaults,mode);
        const used=new Set();
        for(const [id,wanted] of Object.entries(ports??defaults)) {
          let selected;
          try{selected=ports?{port:wanted,server:await hold(wanted)}:await available(wanted,used);}
          catch{throw new NetworkError(`Port ${wanted} for ${id} is occupied. Choose Automatic or another port.`);}
          const {port,server}=selected;used.add(port);runtime.config.ports[id]=port;runtime.held.set(id,server);
        }
        runtime.save();
      }
      return runtime;
    } catch(e){await runtime.close();throw e;}
  }
  save() {
    validate(this.config,this.defaults,this.mode);
    const file=join(this.directory,randomUUID()+'.tmp');
    writeFileSync(file,JSON.stringify(this.config,null,2)+'\n',{flag:'wx',mode:0o600});renameSync(file,this.file);
  }
  urls() {return Object.fromEntries(Object.entries(this.config.ports).map(([id,p])=>[id,`http://127.0.0.1:${p}`]));}
  environment() {return {BARTA_NETWORK_ID:this.config.id,BARTA_NETWORK_URLS:JSON.stringify(this.urls()),SALES_DESK_PORT:String(this.config.ports.desk)};}
  async release(id) {const s=this.held.get(id);if(s){this.held.delete(id);await close(s);}}
  async reserve(id) {
    if(this.held.has(id))return;
    try{this.held.set(id,await hold(this.config.ports[id]));}catch(e){throw new NetworkError(`Port ${this.config.ports[id]} is now occupied. Stop the apps and choose replacements in Network setup.`);}
  }
  async configure(input) {
    keys(input,['allocation','ports','lanAddress']);
    const candidate={...this.config,allocation:input.allocation,lanAddress:input.lanAddress??null,ports:input.ports??this.config.ports};
    validate(candidate,this.defaults,this.mode);
    if(candidate.ports.barta!==this.config.ports.barta)throw new NetworkError('Change the launcher port while it is stopped, using the manual setup command.');
    const old=this.held, next=new Map(), acquired=[];const used=new Set([candidate.ports.barta]);
    try {
      for(const [id,wanted] of Object.entries(candidate.ports)) {
        const existing=[...old.values()].find(s=>s.address().port===wanted);
        if(existing && existing.address().port===wanted) {next.set(id,existing);used.add(wanted);continue;}
        if(id==='barta'){continue;}
        let result;
        if(candidate.allocation==='automatic')result=await available(wanted,used);
        else {try{result={port:wanted,server:await hold(wanted)};}catch{const suggestion=await available(wanted,used);await close(suggestion.server);throw new NetworkError(`Port ${wanted} is occupied. Try ${suggestion.port} (available when checked, not reserved), or choose Automatic. The other program was left running.`);}}
        used.add(result.port);candidate.ports={...candidate.ports,[id]:result.port};next.set(id,result.server);acquired.push(result.server);
      }
      validate(candidate,this.defaults,this.mode);const previous=this.config;this.config=candidate;
      try{this.save();}catch(e){this.config=previous;throw e;}
      this.held=next;
      for(const s of old.values())if(![...next.values()].includes(s))await close(s);
    }catch(e){for(const s of acquired)await close(s);throw e;}
  }
  async close() {
    await Promise.all([...this.held.values()].map(close));this.held.clear();
    if(this.ownsLock){rmSync(this.lock,{recursive:true});this.ownsLock=false;}
  }
}
