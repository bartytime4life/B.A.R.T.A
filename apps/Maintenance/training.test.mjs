import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {build} from './server.mjs';
import {checks,training} from './training.mjs';
import {plus} from './model.mjs';

const day='2026-12-23';
async function start(server,t) {
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  return 'http://127.0.0.1:'+server.address().port;
}
test('a pass counts through its renewal date and must last until the job is due',()=>{
  const person=(name,course,archived=false)=>({name,archived,courses:course?[{id:1,ended:false,...course}]:[]});
  const data={source:'a',courses:[{id:1,name:'Isolation'}],people:[
    person('Current',{passed:day,until:null}),person('Last day',{passed:'2025-12-23',until:day}),
    person('Lapsed',{passed:'2025-12-22',until:'2026-12-22'}),person('Assigned',{passed:null,until:day}),
    person('Ended',{passed:day,until:null,ended:true}),person('None'),person('Gone',{passed:day,until:null},true),
    person('Twin',{passed:day,until:null}),person('Twin'),
    person('Moved',{passed:day,until:null}),person('Moved',null,true)]};
  const check=(tech,due=day,need={})=>checks({tech,due},[{id:1,name:'Old title',source:'a',...need}],data,day)[0];
  assert.deepEqual(check('  current '),{name:'Isolation',ok:true,text:'Qualified'});
  assert.equal(check('Last  day').ok,true);
  assert.match(check('Last day','2026-12-24').text,/before this job is due/);
  // An overdue job is still judged by today, not by the date it was due.
  assert.equal(check('Lapsed','2026-12-01').ok,false);
  for(const [tech,text] of [['Lapsed',/Expired/],['Assigned',/Not passed/],['Ended',/ended/],['None',/No training/],
    ['Gone',/Archived/],['Twin',/2 learners/],['Nobody',/No learner/]]) {
    assert.equal(check(tech).ok,false);assert.match(check(tech).text,text);
  }
  assert.equal(check('Moved').ok,true);
  assert.equal(check('Unassigned').ok,null);
  assert.equal(check('Current',day,{source:'b'}).ok,null);
  assert.equal(check('Current',day,{id:9}).ok,null);
  for(const missing of [null,{issue:'Offline'}])
    assert.equal(checks({tech:'Current',due:day},[{id:1,name:'Isolation'}],missing,day)[0].ok,null);
});
test('Training settings are optional, and mistakes never stop Maintenance',async t=>{
  assert.equal(training({}),null);
  t.mock.method(globalThis,'fetch',()=>assert.fail('No request expected.'));
  for(const url of ['http://example.com','https://training.example/','nonsense',undefined])
    assert.ok((await training({CMMS_TRAINING_URL:url,CMMS_TRAINING_LOGIN:'desk',CMMS_TRAINING_PASSWORD:'x'}).read()).issue);
  assert.ok((await training({CMMS_TRAINING_URL:'http://127.0.0.1:4400'}).read()).issue);
});
test('the sample warns on the order, in the list and after saving',async t=>{
  const base=await start(build({},true),t);
  const change=async p=>{
    const {rev}=await (await fetch(base+'/state')).json();
    return fetch(base+'/change',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({rev,...p})});
  };
  const state=async()=>(await fetch(base+'/state')).json();
  const job=async id=>(await state()).jobs.find(j=>j.id===id);
  assert.equal((await job('WO-0001')).checks[0].ok,true);
  assert.equal((await job('WO-0004')).checks[0].ok,false);
  assert.equal((await change({action:'needs',asset:'HP-01',courses:[99]})).status,400);
  assert.equal((await change({action:'needs',asset:'HP-01',needs:[{id:1,name:'Forged'}]})).status,400);
  assert.equal((await change({action:'needs',asset:'HP-01',courses:[2,1,2]})).status,200);
  assert.deepEqual((await state()).assets[0].needs.map(n=>n.name),['Machine guarding','Equipment isolation']);

  const nodes={},location={hash:''},window={scrollTo(){}};
  const document={querySelector:k=>nodes[k]??={}};
  const context={window,document,location,FormData:class{constructor(f){return Object.entries(f.values);}},
    fetch:(path,o={})=>fetch(base+path,{...o,headers:{...o.headers,origin:base}})};
  runInNewContext(await (await fetch(base+'/app.js')).text(),context);
  const until=async fn=>{for(let i=0;i<100&&!fn();i++) await new Promise(r=>setTimeout(r,10));assert.ok(fn());};
  await until(()=>nodes.main.innerHTML);
  assert.equal(nodes.main.innerHTML.match(/Check training/g).length,1);
  location.hash='#job/WO-0004';window.onhashchange();
  assert.match(nodes.main.innerHTML,/Equipment isolation<small>Expired after/);
  location.hash='#asset/HP-01';window.onhashchange();
  assert.match(nodes.main.innerHTML,/value="2" checked/);
  const submit=async tech=>{
    await document.onsubmit({preventDefault(){},submitter:{},target:{dataset:{action:'update'},querySelectorAll:()=>[],
      values:{job:'WO-0001',tech,status:'Open',ref:'',note:'',priority:'High'}}});
    return nodes['[role=alert]'].textContent;
  };
  assert.match(await submit('Jordan'),/^Saved\. Check training for Jordan: Equipment isolation \(Expired/);
  assert.equal(await submit('Morgan'),'Saved.');
  assert.equal((await change({action:'needs',asset:'HP-01',courses:[]})).status,200);
  assert.equal((await job('WO-0001')).checks,undefined);
  await change({action:'update',job:'WO-0004',tech:'Jordan',status:'Complete',ref:'',note:'Done'});
  assert.equal((await job('WO-0004')).checks,undefined);
});

const source=process.env.TRAINING_SOURCE;
test('a real Training server, read with a viewer account',{skip:!source},async t=>{
  const load=file=>import(pathToFileURL(join(source,file)));
  const {serve}=await load('server.mjs'),{openStore}=await load('store.mjs');
  const store=openStore();
  const server=serve(store,false),url=await start(server,t);
  let cookie='';
  const call=async body=>{
    const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(res.status,200,await res.clone().text());
    if(['setup','login'].includes(body.action)) cookie=res.headers.get('set-cookie').split(';')[0];
    return res.json();
  };
  const password=randomUUID(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date());
  let {version}=await call({action:'setup',login:'boss',password});
  const write=async p=>{({version}=await call({version,...p}));};
  await call({action:'invite',login:'maintenance',password,role:'viewer'});
  await write({action:'person',name:'Lee Park',role:'Mechanic',company:'',goal:0});
  await write({action:'course',name:'Isolation',days:365,hours:2});
  await write({action:'assign',person:1,course:1,due:today});

  const dir=mkdtempSync(join(tmpdir(),'maint-train-'));
  const env={CMMS_HOME:dir,CMMS_USERS:JSON.stringify({pat:password}),CMMS_TRAINING_URL:url,
    CMMS_TRAINING_LOGIN:'maintenance',CMMS_TRAINING_PASSWORD:password};
  const reader=training(env,0);
  const need={id:1,name:'Isolation',source:store.workspace};
  const check=async()=>checks({tech:'lee park',due:today},[need],await reader.read(),today)[0];
  assert.equal((await check()).text,'Not passed yet');
  await write({action:'record',assignment:1,day:plus(today,-1),outcome:'Passed',hours:2,instructor:'Secret Trainer',evidence:'Secret reference'});
  assert.equal((await check()).ok,true);
  assert.doesNotMatch(JSON.stringify(await reader.read()),/Secret/);
  await write({action:'end',assignment:1,reason:'Secret reason'});
  assert.match((await check()).text,/ended/);
  assert.doesNotMatch(JSON.stringify(await reader.read()),/Secret/);

  // The whole path through Maintenance, including a lost Training session.
  const plant=build(env),base=await start(plant,t);
  // Hooks run in order. Windows can't remove the folder until the server has closed its database.
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const signIn=await fetch(base+'/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({user:'pat',password})});
  const headers={origin:base,cookie:signIn.headers.get('set-cookie').split(';')[0],'content-type':'application/json'};
  const state=async()=>(await fetch(base+'/state',{headers})).json();
  const change=async p=>{
    const res=await fetch(base+'/change',{method:'POST',headers,body:JSON.stringify({rev:(await state()).rev,...p})});
    assert.equal(res.status,200,await res.text());
  };
  await change({action:'asset',id:'P1',name:'Press',zone:'A',x:5,y:5,plan:'Inspect',interval:30,next:plus(today,90),limit:9});
  await change({action:'needs',asset:'P1',courses:[1]});
  await change({action:'job',asset:'P1',title:'Repair',tech:'Lee Park',due:today,priority:'Normal'});
  assert.match((await state()).jobs[0].checks[0].text,/ended/);
  await call({action:'toggle',login:'maintenance',active:false});
  assert.match((await reader.read()).issue,/refused/);
  await call({action:'toggle',login:'maintenance',active:true});
  assert.equal((await check()).ok,false);
  assert.match((await training({...env,CMMS_TRAINING_PASSWORD:'wrong password'}).read()).issue,/refused/);
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  assert.match((await reader.read()).issue,/answer/);
  assert.equal((await fetch(base+'/state',{headers})).status,200);
});
