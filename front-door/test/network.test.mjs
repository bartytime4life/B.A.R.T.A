import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createConnection} from 'node:net';
import {createServer as tcp} from 'node:net';
import {createServer as http} from 'node:http';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {NetworkRuntime,NetworkError,validate,assignedAddresses} from '../lib/network.mjs';
import {Supervisor,Refused} from '../lib/supervisor.mjs';
import {catalog} from '../lib/catalog.mjs';
import {buildServer} from '../server.mjs';

const listen=(s,port=0)=>new Promise((yes,no)=>{s.once('error',no);s.listen(port,'127.0.0.1',()=>yes(s.address().port));});
const close=s=>new Promise(done=>s.close(done));
async function free(){const s=tcp();const p=await listen(s);await close(s);return p;}
const temporary=[];after(()=>{for(const d of temporary)rmSync(d,{recursive:true,force:true});});
const temp=t=>{const d=mkdtempSync(join(tmpdir(),'suite-network-'));temporary.push(d);return d;};
async function defaults(){return {barta:await free(),sales:await free(),workflow:await free()};}
async function runtime(t,opts={}){const d=temp(t),ports=await defaults(),n=await NetworkRuntime.open(d,'practice',ports,opts);t.after(()=>n.close());return n;}
async function fixture(t,{bad=false}={}) {
 const dir=temp(t),ports={barta:await free(),good:await free(),...(bad?{bad:await free()}: {})};
 const n=await NetworkRuntime.open(join(dir,'settings'),'practice',ports);
 const apps=Object.keys(ports).filter(x=>x!=='barta').map(id=>{
  mkdirSync(join(dir,id));
  writeFileSync(join(dir,id,'server.mjs'),id==='bad'?'process.exit(1)':`import {createServer} from 'node:http';
   createServer((q,r)=>{if(q.url==='/api/suite-identity'){r.setHeader('content-type','application/json');r.end(JSON.stringify({installation:process.env.BARTA_NETWORK_ID,app:'good'}));}else r.end('<title>Network test</title>');}).listen(Number(process.env.PORT),'127.0.0.1');`);
  return {id,name:id,folders:[id],entry:'server.mjs',title:/^Network test$/,live:{args:['server.mjs'],port:ports[id]},sample:{args:['server.mjs'],port:ports[id]},portSetting:'PORT'};
 });
 const s=new Supervisor({demo:true,network:n,apps,parents:[dir],startLimit:700,retry:30});t.after(()=>s.close());return {n,s,ports};
}

test('free choices are held by sockets, saved privately, and reused after a clean restart',async t=>{
 const n=await runtime(t);const saved=JSON.parse(readFileSync(n.file));
 assert.equal(saved.bind,'127.0.0.1');assert.equal(n.held.size,3);
 if(process.platform!=='win32')assert.equal(statSync(n.file).mode&0o077,0);
 const contender=tcp();await assert.rejects(listen(contender,saved.ports.sales),{code:'EADDRINUSE'});
 await n.close();const again=await NetworkRuntime.open(join(n.directory,'..'),'practice',n.defaults);t.after(()=>again.close());
 assert.deepEqual(again.config,saved);
});
test('an unrelated occupant survives automatic selection and suite shutdown',async t=>{
 const other=http((q,r)=>r.end('unrelated'));
 const port=await listen(other,process.env.BARTA_TEST_ISOLATED==='1'?4360:0);t.after(()=>close(other));
 const dir=temp(t),n=await NetworkRuntime.open(dir,'practice',{barta:await free(),sales:port});
 assert.notEqual(n.config.ports.sales,port);await n.close();assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(),'unrelated');
});
test('two installations starting concurrently do not share ports or identity',async t=>{
 const d=temp(t),p=await defaults();
 const [a,b]=await Promise.all([NetworkRuntime.open(join(d,'a'),'practice',p),NetworkRuntime.open(join(d,'b'),'practice',p)]);
 t.after(()=>a.close());t.after(()=>b.close());
 assert.notEqual(a.config.id,b.config.id);assert.equal(new Set([...Object.values(a.config.ports),...Object.values(b.config.ports)]).size,6);
 await assert.rejects(NetworkRuntime.open(join(d,'a'),'practice',p),NetworkError);
});
test('manual choices reject duplicates, bad numbers, unknown keys and occupied sockets',async t=>{
 const n=await runtime(t),before=readFileSync(n.file,'utf8');
 for(const patch of [{ports:{...n.config.ports,sales:1}},{ports:{...n.config.ports,sales:n.config.ports.workflow}},{ports:{...n.config.ports,sales:3.5}},{ports:{...n.config.ports,sales:'x'}},{password:'never-store-this'}])
  await assert.rejects(n.configure({allocation:'manual',...patch}),NetworkError);
 const other=tcp();const p=await listen(other);t.after(()=>close(other));
 await assert.rejects(n.configure({allocation:'manual',ports:{...n.config.ports,sales:p}}),/occupied/);
 assert.equal(readFileSync(n.file,'utf8'),before);
});
test('manual app changes update every URL together without touching the launcher port',async t=>{
 const n=await runtime(t),p=await free();await n.configure({allocation:'manual',ports:{...n.config.ports,sales:p}});
 assert.equal(n.urls().sales,`http://127.0.0.1:${p}`);assert.equal(JSON.parse(n.environment().BARTA_NETWORK_URLS).sales,n.urls().sales);
 await assert.rejects(n.configure({allocation:'manual',ports:{...n.config.ports,barta:await free()}}),/stopped/);
});
test('a port stolen during handoff fails readiness and leaves the unrelated owner alone',async t=>{
 const {n,s,ports}=await fixture(t);const original=n.release.bind(n);const other=http((q,r)=>r.end('<title>Network test</title>'));
 t.after(()=>close(other));n.release=async id=>{await original(id);if(id==='good')await listen(other,ports.good);};
 await assert.rejects(s.start('good'),Refused);assert.equal(await (await fetch(`http://127.0.0.1:${ports.good}`)).text(),'<title>Network test</title>');
 assert.equal(s.hasChildren(),false);
});
test('verified owned instances are reused and ports cannot change while apps run',async t=>{
 const {s,n}=await fixture(t);await s.start('good');await s.start('good');
 assert.equal((await s.status())[0].state,'running');assert.equal((await s.status())[0].ours,true);
 await assert.rejects(s.configureNetwork({allocation:'automatic',ports:n.config.ports}),/Stop/);
 await s.stop('good');assert.equal((await s.status())[0].state,'stopped');
 const savedPort=n.config.ports.good;await s.start('good');assert.equal((await s.status())[0].port,savedPort);await s.stop('good');
});
test('a partial startup rolls back only children started in that attempt',async t=>{
 const {s}=await fixture(t,{bad:true});await assert.rejects(s.startAll(),/could not all start/);
 assert.equal(s.hasChildren(),false);
});
test('practice and live settings are separate and a LAN selection is a plan only',async t=>{
 const d=temp(t),p=await defaults(),n=await NetworkRuntime.open(d,'practice',p);t.after(()=>n.close());
 const live=await NetworkRuntime.open(d,'live',p);t.after(()=>live.close());assert.notEqual(n.config.id,live.config.id);
 assert.throws(()=>validate({...n.config,mode:'live'},p,'practice'),NetworkError);
 assert.deepEqual(assignedAddresses({a:[{family:'IPv4',internal:false,address:'192.168.8.2'},{family:'IPv4',internal:false,address:'8.8.8.8'}]}),['192.168.8.2']);
 assert.throws(()=>validate({...n.config,lanAddress:'192.168.8.99'},p,'practice',[]),/already assigned/);
 assert.equal(n.config.bind,'127.0.0.1');for(const server of n.held.values())assert.equal(server.address().address,'127.0.0.1');
});
test('every shared app menu reads the same per-installation map in both modes',async t=>{
 const p={barta:19000,...Object.fromEntries(catalog.map((x,i)=>[x.id,19001+i]))};
 const env={BARTA_NETWORK_ID:'12345678-1234-1234-1234-123456789012',BARTA_NETWORK_URLS:JSON.stringify(Object.fromEntries(Object.entries(p).map(([id,port])=>[id,`http://127.0.0.1:${port}`])))};
 const require=createRequire(import.meta.url);
 for(const app of catalog.filter(x=>x.id!=='accounting')) {
  const menu=require('../../apps/'+app.folders.at(-1)+'/suite-menu.cjs');
  for(const demo of [false,true])for(const row of menu.addresses(app.id,{demo,env}))assert.ok(row.url.startsWith(`http://127.0.0.1:${p[row.id]}`),app.id+' -> '+row.id);
 }
});
test('setup APIs are same-origin only and invalid choices return a visible error',async t=>{
 const {s,n}=await fixture(t);await n.release('barta');const server=buildServer(s);const p=await listen(server);t.after(()=>close(server));
 const origin=`http://127.0.0.1:${p}`;
 assert.equal((await fetch(origin+'/network.html')).status,200);
 assert.equal((await fetch(origin+'/api/network',{method:'POST',headers:{origin:'http://other.invalid','content-type':'application/json'},body:'{}'})).status,403);
 const r=await fetch(origin+'/api/network',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({allocation:'manual',ports:{...n.config.ports,good:1}})});
 assert.equal(r.status,409);assert.match((await r.json()).error,/port/);
});

test('a failed start-all preserves children already running before that attempt',async t=>{
 const {s}=await fixture(t,{bad:true});await s.start('good');
 await assert.rejects(s.startAll(),Refused);
 assert.equal((await s.status()).find(x=>x.id==='good').state,'running');
 await s.stopAll();assert.equal(s.hasChildren(),false);
});
test('local setup refuses inherited team or external database settings',async t=>{
 const {n}=await fixture(t);
 for(const env of [{SALES_BIND:'0.0.0.0'},{DB_HOST:'server.example.test'},{PUBLIC_ORIGIN:'https://team.example.test'},{SALES_CERT:'not-opened'}]) {
  const s=new Supervisor({network:n,demo:false,env,apps:[catalog[0]],parents:[]});
  await assert.rejects(s.start('sales'),/approved setup/);assert.equal(s.hasChildren(),false);
 }
});
test('held sockets do not falsely identify another app as running in the shared menu',async t=>{
 const n=await runtime(t);const require=createRequire(import.meta.url),menu=require('../../apps/Sales/suite-menu.cjs');
 const server=http((req,res)=>{menu(req,res,'sales',{demo:true,env:n.environment()});});
 const p=await listen(server);t.after(()=>close(server));
 const value=await (await fetch(`http://127.0.0.1:${p}/api/suite-menu`)).json();
 assert.equal(value.apps.find(x=>x.id==='workflow').open,false);
});


test('CLI reopens the verified installation and starts an app through its saved map', {skip:process.platform==='win32'?'CLI child shutdown is exercised on Linux; native Windows GUI still needs qualification':false},async t=>{
 const dir=temp(t),apps=join(dir,'apps');mkdirSync(join(apps,'Sales'),{recursive:true});
 writeFileSync(join(apps,'Sales','server.mjs'),`import {createServer} from 'node:http';createServer((q,r)=>{r.setHeader('content-type','application/json');r.end(JSON.stringify({app:'sales',installation:process.env.BARTA_NETWORK_ID}));}).listen(Number(process.env.SALES_PORT),'127.0.0.1');`);
 const args=[new URL('../server.mjs',import.meta.url).pathname,'--demo','--installation',join(dir,'network')];
 const env={...process.env,HOME:dir,BARTA_APPS:apps};delete env.BARTA_INSTALLATION;
 const first=spawn(process.execPath,args,{env,stdio:['ignore','pipe','pipe']});let output='';first.stderr.on('data',x=>output+=x);
 t.after(async()=>{if(first.exitCode===null){const done=once(first,'close');first.kill('SIGTERM');await done;}});
 await once(first.stdout,'data');
 const saved=JSON.parse(readFileSync(join(dir,'network','practice','network.json')));
 const second=spawn(process.execPath,[...args,'--app','sales'],{env,stdio:['ignore','pipe','pipe']});second.stderr.on('data',x=>output+=x);
 assert.equal((await once(second,'close'))[0],0,output);
 const origin=`http://127.0.0.1:${saved.ports.barta}`;
 const status=await (await fetch(origin+'/api/status')).json();assert.equal(status.apps.find(x=>x.id==='sales').state,'running');
 const identity=await (await fetch(`http://127.0.0.1:${saved.ports.sales}/api/suite-identity`)).json();assert.equal(identity.installation,saved.id);
 // The listener does not answer even on a different local interface address.
 await new Promise((yes,no)=>{const socket=createConnection({host:'127.0.0.2',port:saved.ports.barta});socket.once('error',()=>yes());socket.once('connect',()=>{socket.destroy();no(Error('Listener escaped localhost binding'));});});
 const stopped=once(first,'close');first.kill('SIGTERM');await stopped;
 assert.equal(JSON.parse(readFileSync(join(dir,'network','practice','network.json'))).id,saved.id);
 const restart=spawn(process.execPath,args,{env,stdio:['ignore','pipe','pipe']});restart.stderr.on('data',x=>output+=x);
 t.after(async()=>{if(restart.exitCode===null){const done=once(restart,'close');restart.kill('SIGTERM');await done;}});
 await once(restart.stdout,'data');assert.deepEqual(JSON.parse(readFileSync(join(dir,'network','practice','network.json'))),saved);
});

test('native app links and connection settings prefer the same installation map',async t=>{
 const {configuration:sales}=await import('../../apps/Sales/lib/config.mjs');
 const {configuration:workflow}=await import('../../apps/Workflow/lib/config.mjs');
 const operations=await import('../../apps/Operations/src/apps.mjs');
 const {suiteLinks}=await import('../../apps/Continuing-Education-Training/suite.mjs');
 const require=createRequire(import.meta.url),desk=require('../../apps/production-demand-desk/apps.cjs');
 const n=await NetworkRuntime.open(temp(t),'practice',{barta:await free(),...Object.fromEntries(await Promise.all(catalog.map(async a=>[a.id,await free()])))});t.after(()=>n.close());
 const env={...n.environment(),SALES_HOME:temp(t),WORKFLOW_HOME:temp(t),OPERATIONS_SALES_URL:'http://127.0.0.1:4360',DESK_SALES_URL:'http://127.0.0.1:4360'};
 const lookup=id=>n.urls()[id.toLowerCase()==='ledger'?'accounting':id.toLowerCase()];
 for(const links of [sales(env).links,workflow(env).links,suiteLinks(env)])for(const [id,url] of Object.entries(links))assert.equal(url,lookup(id),id);
 for(const link of [...operations.addresses(env),...desk.addresses(env)])assert.equal(link.url,lookup(link.app),link.app);
});

test('unavailable adapter inventory permits loopback only',()=>{
 const config={version:1,id:'12345678-1234-1234-1234-123456789012',mode:'practice',bind:'127.0.0.1',allocation:'automatic',ports:{barta:4301},lanAddress:null};
 for(const details of [{syscall:'uv_interface_addresses',code:'ERR_SYSTEM_ERROR'},{code:'EACCES'},{code:'EPERM'}]){
  const addresses=assignedAddresses(undefined,()=>{throw Object.assign(new Error('denied'),details);});
  assert.deepEqual(addresses,[]);
  assert.equal(validate(config,config.ports,'practice',addresses),config);
  assert.throws(()=>validate({...config,lanAddress:'192.168.0.2'},config.ports,'practice',addresses),NetworkError);
 }
 assert.throws(()=>assignedAddresses(undefined,()=>{throw new TypeError('unexpected');}),TypeError);
});
