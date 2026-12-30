import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {sample,tick,forecast,apply,cost} from './model.mjs';
import {prepare,assist} from './bridge.mjs';
import {build} from './server.mjs';
import {snapshot} from './backup.mjs';
import {ordersCSV} from './report.mjs';

const day='2026-12-23';
test('urgent orders retain priority and export quoted spreadsheet-safe cells',()=>{
  const s=sample(day);
  const p={action:'job',asset:'HP-01',title:'=A1,"test"',tech:'Lee',due:day,priority:'Urgent'};
  assert.throws(()=>apply(s,{...p,priority:'unknown'},'Pat',day));
  apply(s,p,'Pat',day);
  const job=s.jobs.at(-1).id;
  apply(s,{action:'issue',job,part:'BR-6205',qty:2},'Pat',day);
  apply(s,{action:'update',job,tech:'Lee',ref:'',status:'Waiting',note:'Awaiting part',minutes:15,labor:2500},'Pat',day);
  const csv=ordersCSV(s);
  assert.ok(csv.includes('Awaiting part'));
  assert.ok(csv.includes(`"'=A1,""test""","Repair","Urgent","Waiting"`));
  assert.ok(csv.includes('"15","25.00","37.00","62.00"'));
});
test('a limit reading advances an open review without duplicating it',()=>{
  const s=sample(day);
  apply(s,{action:'reading',asset:'CV-02',day:'2026-12-24',value:10},'Pat','2026-12-24');
  assert.deepEqual(s.jobs.filter(j=>j.kind==='Trend').map(j=>j.due),['2026-12-24']);
});
test('rising observations create one review and flat observations have no projection',()=>{
  const s=sample(day),a=s.assets[1];
  assert.equal(forecast(a),'2026-12-25');
  tick(s,day);tick(s,day);
  assert.equal(s.jobs.filter(j=>j.kind==='Trend').length,1);
  a.readings[2].value=5;
  assert.equal(forecast(a),null);
  a.readings[2].value=10;
  assert.equal(forecast(a),day);
});
test('a machine needs no vibration limit, and can get one later',()=>{
  const s=sample(day),change=p=>apply(s,{asset:'VAN-1',...p},'Pat',day);
  change({action:'asset',id:'VAN-1',name:'Delivery van',zone:'Yard',x:10,y:10,plan:'Oil change',interval:90,next:'2027-03-01',limit:null});
  const van=s.assets.at(-1);
  assert.equal(van.limit,null);
  for(const [d,value] of [['2026-12-21',3],['2026-12-22',5],['2026-12-23',7]]) change({action:'reading',day:d,value});
  assert.equal(forecast(van),null);
  assert.equal(s.jobs.some(j=>j.asset==='VAN-1'),false);
  change({action:'limit',limit:10});
  assert.equal(forecast(van),'2026-12-25');
  assert.equal(s.jobs.some(j=>j.asset==='VAN-1' && j.kind==='Trend'),true);
  for(const limit of [0,1.5,'10']) assert.throws(()=>change({action:'limit',limit}));
  change({action:'limit',limit:null});
  assert.equal(van.limit,null);
});
test('issuing, closing and repeating PM',()=>{
  const s=sample(day),j=s.jobs[0];
  const change=p=>apply(s,{job:j.id,...p},'tech',day);
  const issue={action:'issue',part:'BR-6205',qty:2};
  change(issue);assert.throws(()=>change(issue));assert.equal(s.parts[0].qty,1);
  change({action:'update',status:'Complete',note:'Recorded inspection',minutes:35,labor:3000,tech:'Pat',ref:''});
  assert.equal(cost(j),6700);
  assert.equal(s.assets[0].next,'2027-01-22');
  assert.throws(()=>change({...issue,qty:1}));
  tick(s,'2027-01-16');
  assert.equal(s.jobs.filter(x=>x.asset===j.asset && !x.done).length,1);
});
test('inventory limits and low stock draft',()=>{
  const s=sample(day),p={part:'BR-6205',app:'purchasing'};
  prepare(s,p,'Pat');
  assert.throws(()=>prepare(s,p,'Pat'));
  apply(s,{...p,action:'receive',ref:'RC-1040',qty:5},'Pat',day);
  assert.throws(()=>apply(s,{...p,action:'receive',ref:'rc-1040',qty:5},'Pat',day));
  assert.equal(s.parts[0].qty,8);
  assert.throws(()=>prepare(s,p,'Pat'));
  assert.throws(()=>apply(s,{action:'receive',part:p.part,qty:-1,ref:'x'},'Pat',day));
});
test('local model request stays on loopback and uses only selected asset',async t=>{
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/generate');
    assert.equal(opts.redirect,'error');
    assert.ok(!opts.body.includes('Air compressor'));
    return Response.json({response:'Review history'});
  });
  assert.equal(await assist('qwen3:8b',sample(day),{asset:'HP-01',symptoms:'Noise'}),'Review history');
});
async function start(server) {
  server.listen(0,'127.0.0.1');await once(server,'listening');
  return 'http://127.0.0.1:'+server.address().port;
}
const close=server=>new Promise(resolve=>server.close(resolve));
test('login, origin, stale changes, persistence, QR, site binding',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'maint-db-'));
  const password=randomUUID(),env={CMMS_HOME:dir,CMMS_USERS:JSON.stringify({pat:password}),WF_SITE:'one',WF_LOGIN:'desk'};
  let server=build(env),base=await start(server),cookie='';
  t.after(async()=>{await close(server);rmSync(dir,{recursive:true,force:true});});
  const api=(path,p,origin=base)=>fetch(base+'/'+path,{method:p?'POST':'GET',
    headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(p)});
  const login=async()=>{
    const r=await api('login',{user:'pat',password});
    assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];
  };
  assert.equal((await api('state')).status,401);
  assert.equal((await api('orders.csv')).status,401);
  await login();
  const {rev}=await (await api('state')).json();
  const p={action:'asset',rev,id:'AX1',name:'Pump',zone:'West',x:10,y:15,limit:5,interval:20,next:day,plan:'Inspect'};
  assert.equal((await api('change',p,'https://other.invalid')).status,403);
  assert.equal((await api('change',p)).status,200);
  assert.equal((await api('change',p)).status,400);
  const outage={action:'availability',rev:rev+1,asset:'AX1',down:true};
  assert.equal((await api('change',outage)).status,400);
  assert.match(await (await api('qr/AX1')).text(),/<svg.*<path/);
  assert.match(await (await api('orders.csv')).text(),/Downtime minutes/);
  const file=await snapshot(dir,join(dir,'copies'));
  const restored=build({...env,CMMS_HOME:join(file,'..')});
  const url=await start(restored);
  try {
    const login=await fetch(url+'/login',{method:'POST',headers:{origin:url,'content-type':'application/json'},
      body:JSON.stringify({user:'pat',password})});
    const copy=await fetch(url+'/state',{headers:{cookie:login.headers.get('set-cookie').split(';')[0]}});
    assert.deepEqual(await copy.json(),await (await api('state')).json());
  } finally {await close(restored);}
  await close(server);
  server=build({...env,CMMS_PULSE_USERS:'pat'});base=await start(server);
  await login();
  assert.equal((await (await api('state')).json()).assets[0].name,'Pump');
  outage.rev=(await (await api('state')).json()).rev;
  assert.equal((await api('change',outage)).status,200);
  assert.equal((await (await api('state')).json()).availability[0].down,true);
  await api('logout',{});
  assert.equal((await api('state')).status,401);
  assert.throws(()=>build({...env,WF_SITE:'two'}),/Restore/);
});
test('demo routes render with escaped work titles and no outbound task sending',async t=>{
  const server=build({},true),base=await start(server);
  t.after(()=>close(server));
  const state=await (await fetch(base+'/state')).json();
  state.jobs[0].title='<input>';
  const js=await (await fetch(base+'/app.js')).text();
  const nodes={};
  const context={window:{scrollTo(){}},document:{querySelector:k=>nodes[k]??={}},location:{hash:''},
    fetch:async()=>Response.json(state)};
  runInNewContext(js,context);await new Promise(resolve=>setImmediate(resolve));
  assert.match(nodes.main.innerHTML,/&lt;input&gt;/);
  for(const hash of ['#orders','#asset/HP-01','#assets','#job/WO-0001','#parts','#history','#suite']) {
    context.location.hash=hash;context.window.onhashchange();
    assert.match(nodes.main.innerHTML,/<h1>/);
  }
  assert.doesNotMatch(nodes.main.innerHTML,/Send to Workflow/);
});
test('every file the page asks for is served',async t=>{
  const server=build({},true);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const page=await (await fetch(base+'/')).text();
  const files=[...page.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m=>m[1]);
  assert.ok(files.includes('/qwen.js'));
  for(const file of [...files,'/qwen.css']) assert.equal((await fetch(base+file)).status,200,file);
});

test('availability transitions use server time, ignore supplied sequence and preserve separate repair history',()=>{
  const s=sample('2026-12-22'), jobs=JSON.stringify(s.jobs);
  const report=(down,asset='HP-01')=>apply(s,{action:'availability',asset,down,seq:900,at:1},'alex','2026-12-22');
  assert.throws(()=>report(false));
  assert.throws(()=>report(true,'missing'));
  assert.throws(()=>report('yes'));
  report(true);
  assert.throws(()=>report(true));
  report(false);
  assert.deepEqual(s.availability.map(x=>[x.seq,x.down]),[[1,true],[2,false]]);
  assert.ok(s.availability[0].at>1);
  assert.equal(s.events.at(-1).actor,'alex');
  assert.equal(JSON.stringify(s.jobs),jobs);
});
test('the practice copy starts empty, takes a long list, and only then',async t=>{
  const server=build({},true,null,true).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const state=async()=>(await fetch(base+'/state')).json();
  const post=(path,p)=>fetch(base+path,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(p)});
  assert.deepEqual([(await state()).practice,(await state()).assets.length],[true,0]);
  const parts=Array.from({length:500},(_,i)=>({id:'P-'+i,name:'Part '+i,qty:i,min:0,price:100}));
  assert.equal((await post('/change',{action:'switchImport',rev:(await state()).rev,source:'Spreadsheets',parts})).status,200);
  const {rev,parts:held,switches,events}=await state();
  assert.deepEqual([held.length,switches[0].added.length,events.at(-1).change.action],[500,500,'import']);
  assert.equal((await post('/change',{action:'switchUndo',rev:rev-1,id:1})).status,400);
  assert.equal((await post('/change',{action:'switchUndo',rev,id:1})).status,200);
  assert.equal((await state()).parts.length,0);
});
test('a long list from someone who is not signed in is refused',async t=>{
  const home=mkdtempSync(join(tmpdir(),'cmms-list-')),server=build({CMMS_HOME:home,CMMS_USERS:'{"pat":"made-up password 1"}'}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{await close(server);rmSync(home,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+server.address().port;
  const reply=await fetch(base+'/change',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({x:'y'.repeat(20000)})});
  assert.deepEqual([reply.status,(await reply.json()).error],[400,'Request too large.']);
});
