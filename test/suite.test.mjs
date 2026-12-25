import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {openStore} from '../lib/store.mjs'
import {seed} from '../lib/demo.mjs'
import {suiteReader,behind} from '../lib/feeds.mjs'
import {configuration,send} from '../lib/workflow.mjs'
import {addresses,listApps} from '../lib/apps.mjs'
import {inSuite} from '../lib/home.mjs'
import {allowed} from '../public/domain.js'

const site={spec:'0.2.3',site:'shop',name:'Test Shop',currency:'USD',time_zone:'America/Chicago',level:1,suite:null,dropbox:{intake:false,exports:false,backup:false,bridge:false}}
// Stops what uses the folder before removing it, because Windows keeps a folder that a program has open.
const temp=(t,name,stop=async()=>{})=>{
  const dir=mkdtempSync(join(tmpdir(),name))
  t.after(async()=>{ await stop(); rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100}) })
  return dir
}
// Writes files the way the suite's contract describes them.
function folder(t) {
  const root=temp(t,'support-site-'), files={}, revs={}
  writeFileSync(join(root,'site.json'),JSON.stringify(site))
  return {root,share(module,type,records,at='2026-06-01T12:00:00Z') {
    const dir=join(root,'outbox',module), list=files[module] ??= []
    mkdirSync(dir,{recursive:true})
    const body=records.map(r=>JSON.stringify({spec:'0.2.3',site:'shop',module,type,id:r.id,rev:revs[r.id]=(revs[r.id] ?? 0)+1,at,by:'u-1',record:{...r,updated_at:at,updated_by:'u-1'}})+'\n').join('')
    const name=module+'.'+type+'.'+String(list.filter(f=>f.name.includes('.'+type+'.')).length+1).padStart(6,'0')+'.jsonl'
    writeFileSync(join(dir,name),body)
    list.push({name,bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex'),records:records.length})
    writeFileSync(join(dir,'manifest.json'),JSON.stringify({spec:'0.2.3',site:'shop',module,files:list}))
    return join(dir,name)
  }}
}
const sale=(id,more={})=>({id,status:'confirmed',kind:'sale',item:'L-1',description:'Desk lamp',qty:2,due_date:'2026-06-10',customer:'CUS-0001',order_reference:'SO-1002-5e1f0a02',price:9900,...more})
const shipment=(id,more={})=>({id,status:'shipped',kind:'sale',customer:'CUS-0001',vendor:null,ship_to:'1 Secret Street',shipped_date:'2026-06-02',carrier:'UPS',tracking:'1Z9',lines:[{line:1,demand_signal:'DS-2001',item:'L-1',description:'Desk lamp',qty:2}],...more})
function filled(t) {
  const f=folder(t)
  f.share('ledger','customer',[{id:'CUS-0001',status:'active',name:'Kim Doe',address:'1 Secret Street',terms_days:30},{id:'CUS-0002',status:'active',name:'Lee Park'},{id:'CUS-0003',status:'inactive',name:'Old Friend'},{id:'CUS-0004',status:'active',name:'lee park'}])
  f.share('purchasing','item',[{id:'L-1',status:'active',name:'Desk lamp, oak'},{id:'SCREW',status:'active',name:'Screw'}])
  f.share('desk','demand_signal',[sale('DS-2001'),sale('DS-2002',{item:'L-2',description:'Floor lamp',order_reference:'PO 77'}),sale('DS-2003',{kind:'forecast',item:'L-9'}),sale('DS-2004',{item:'L-8',status:'cancelled',order_reference:'PO 78'})])
  f.share('shipping','shipment',[shipment('SH-0001')])
  const store=openStore()
  let now=new Date('2026-06-01T15:00:00Z')
  store.clock=()=>now
  store.suite=suiteReader(f.root)
  const act=(action,data={})=>store.write({action,...data},'ann',['ann'])
  return {...f,store,act,at:s=>{ now=new Date(s) },case:(more={})=>act('case',{customer:'Kim Doe',subject:'Flickers',body:'It flickers',kind:'problem',channel:'email',priority:'normal',...more}).id}
}

test('a case finds its order, shipment and return, by the number people use',t=>{
  const s=filled(t), look=id=>behind(s.store.suite(),s.store.oneCase(id))
  const id=s.case({reference:'so-1002'}), found=look(id)
  assert.deepEqual(found.orders.map(o=>[o.number,o.name,o.customer]),[['SO-1002-5e1f0a02','Desk lamp, oak','Kim Doe']])
  assert.deepEqual(found.shipments.map(x=>[x.id,x.tracking]),[['SH-0001','1Z9']])
  assert.ok(!JSON.stringify(found).includes('Secret') && !JSON.stringify(found).includes('9900'),'addresses and prices stay out')
  for(const reference of ['SH-0001','1z9','Order SO-1002, thanks']) assert.equal(look(s.case({reference})).shipments.length,1,reference)
  assert.equal(look(s.case({reference:'PO 77'})).orders[0].name,'Floor lamp')
  assert.deepEqual(look(s.case({reference:'PO 78'})).orders.map(o=>[o.status,o.name]),[['cancelled','Desk lamp']])
  assert.equal(look(s.case({reference:'SO-100'})).orders.length,0)
  // Without a number, the customer's own orders are offered.
  assert.deepEqual(look(s.case()).recent.map(o=>o.number),['SO-1002-5e1f0a02','PO 77'])
  assert.deepEqual(look(s.case({customer:'Nobody Known'})).recent,[])
  // The number a serial number was registered with works too.
  s.act('bring',{type:'products',newline:'Lamps',warranty:'12','pick L-1':'on'})
  s.act('unit',{product:1,serial:'A1',sold:'2026-06-02',reference:'SH-0001'})
  assert.equal(look(s.case({serial:'a1'})).shipments.length,1)

  assert.deepEqual(s.store.arrived(s.store.read().cases),{})
  s.share('shipping','arrival',[{id:'AV-0001',status:'recorded',kind:'customer_return',shipment:'SH-0001',arrived_date:'2026-06-03',lines:[{line:1,po_line:1,demand_signal:'DS-2001',item:'L-1',qty:1,damaged_qty:1}]}],'2026-06-03T12:00:00Z')
  s.at('2026-06-03T15:00:00Z')
  assert.deepEqual(s.store.arrived(s.store.read().cases)[id],{id:'AV-0001',arrived:'2026-06-03'})
  assert.equal(look(id).returns[0].lines[0].damaged,1)
  s.act('entry',{id,kind:'note',body:'Checked it.'})
  assert.equal(s.store.arrived(s.store.read().cases)[id],undefined,'writing something down clears it')
  s.share('shipping','arrival',[{id:'AV-0001',status:'cancelled',kind:'customer_return',shipment:'SH-0001',arrived_date:'2026-06-03',lines:[{line:1,item:'L-1',qty:1,damaged_qty:1}]}])
  assert.equal(look(id).returns.length,0)
})
test('products and customers are added once, only when chosen, and an erased customer stays away',t=>{
  const s=filled(t), names=k=>s.store.offer()[k].list.map(r=>r.name)
  assert.deepEqual(names('products'),['Desk lamp, oak','Floor lamp'],'only what is sold')
  assert.deepEqual(names('customers'),['Kim Doe','Lee Park'])
  assert.throws(()=>s.act('bring',{type:'products',newline:'Lamps'}),/at least one/)
  assert.throws(()=>s.act('bring',{type:'constructor','pick L-1':'on'}),/Choose/)
  assert.equal(s.act('bring',{type:'products',newline:'Lamps',warranty:'24','pick L-1':'on','pick SCREW':'on'}).count,1)
  assert.deepEqual(s.store.read().products.map(p=>[p.sku,p.warranty]),[['L-1',24]])
  assert.equal(s.act('bring',{type:'customers','pick CUS-0002':'on'}).count,1)
  assert.deepEqual(names('customers'),['Kim Doe'])
  s.act('customer',{name:'Kim Doe',email:'kim@example.com'})
  for(const c of s.store.read().customers) s.act('erase',{id:c.id,confirm:c.name})
  assert.deepEqual(names('customers').filter(n=>n==='Kim Doe'),[],'one typed in by hand isn’t offered again either')
  assert.ok(!s.store.activity().some(a=>/Kim|Lee/.test(a.detail)))
  assert.ok(allowed('manager','bring') && !allowed('agent','bring') && allowed('agent','remind') && !allowed('viewer','remind'))
})
test('a damaged file turns off that app only, until it is right again',t=>{
  const s=filled(t), file=join(s.root,'outbox/shipping/shipping.shipment.000001.jsonl'), good=readFileSync(file)
  const state=()=>Object.fromEntries(Object.entries(suiteReader(s.root)().feeds).map(([k,v])=>[k,v.state]))
  assert.deepEqual(state(),{desk:'connected',shipping:'connected',ledger:'connected',purchasing:'connected'})
  const read=suiteReader(s.root)
  assert.equal(read(),read(),'nothing is read twice while nothing changes')
  writeFileSync(file,good.toString().replace('UPS','DHL'))
  assert.equal(state().shipping,'invalid')
  assert.equal(suiteReader(s.root)().shipments.length,0)
  rmSync(file)
  const reader=suiteReader(s.root)
  assert.match(reader().feeds.shipping.issue,/match the folder/)
  writeFileSync(file,good)
  assert.equal(reader().feeds.shipping.state,'connected')
  s.share('desk','demand_signal',[sale('DS-2009',{qty:'2'})])
  assert.deepEqual([reader().feeds.desk.state,reader().orders.length],['invalid',0])
  rmSync(join(s.root,'outbox/ledger'),{recursive:true})
  assert.equal(state().ledger,'missing')
  // One missing or strange folder setting stops the start with a reason.
  assert.throws(()=>suiteReader('shared'),/full path/)
  assert.throws(()=>suiteReader(join(s.root,'outbox')),/site\.json/)
  mkdirSync(join(s.root,'OneDrive'))
  assert.throws(()=>suiteReader(join(s.root,'OneDrive')),/synced/)
  writeFileSync(join(s.root,'site.json'),JSON.stringify({...site,site:'other'}))
  assert.equal(state().desk,'invalid')
})
test('the other apps are linked at their own addresses',async t=>{
  assert.equal(addresses({}).find(a=>a.app==='sales').url,'http://127.0.0.1:4360')
  assert.deepEqual(addresses({SUPPORT_ORIGIN:'https://help.example',SUPPORT_SALES_URL:'https://sales.example'}).map(a=>a.url),['https://sales.example'])
  for(const url of ['http://sales.example','https://sales.example/','javascript:alert(1)']) assert.throws(()=>addresses({SUPPORT_SALES_URL:url}),/SUPPORT_SALES_URL/)
  const server=createServer().listen(0,'127.0.0.1')
  await new Promise(r=>server.once('listening',r))
  const url='http://127.0.0.1:'+server.address().port
  assert.equal((await listApps([{url}]))[0].running,true)
  await new Promise(r=>server.close(r))
  assert.equal((await listApps([{url}]))[0].running,false)
  assert.equal((await listApps([{url:'https://sales.example'}]))[0].running,null)
})
test('a reminder makes one task and tells Workflow nothing about the customer',async t=>{
  const store=openStore()
  seed(store)
  const seen=[], byRequest=new Map()
  let fail=true
  const server=createServer(async(req,res)=>{
    let raw=''
    for await(const c of req) raw+=c
    const path=req.url.slice(5), body=raw && JSON.parse(raw)
    if(path==='login') res.setHeader('set-cookie','s=1; HttpOnly')
    if(path==='tasks') {
      seen.push(body)
      if(!byRequest.has(body.request)) byRequest.set(body.request,byRequest.size+1)
      if(fail) { fail=false; res.writeHead(500); return res.end('{}') }
    }
    res.end(JSON.stringify(path==='state'?{site:{site:'shop'}}:path==='tasks'?{id:byRequest.get(body.request)}:{}))
  }).listen(0,'127.0.0.1')
  await new Promise(r=>server.once('listening',r))
  t.after(()=>server.close())
  const config=configuration({WF_URL:'http://127.0.0.1:'+server.address().port,WF_LOGIN:'support',WF_PASSWORD:'x',WF_SITE:'shop'})
  await assert.rejects(send(config,store,1008,'maria'),/returned 500/)
  assert.equal(await send(config,store,1008,'maria'),1)
  await assert.rejects(send(config,store,1008,'maria'),/already in Workflow as task #1/)
  assert.equal(byRequest.size,1)
  assert.equal(await send(config,store,1010,'maria'),2)
  assert.deepEqual([seen.at(-1).urgent,seen.at(-1).ref,seen.at(-1).duty],[true,'CS-1010','requester'])
  for(const c of store.read().customers) assert.ok(!JSON.stringify(seen).includes(c.name.split(' ')[0]))
  assert.match(store.oneCase(1008).entries.at(-1).body,/task #1/)
  await assert.rejects(send(config,store,1001,'maria'),/open case/)
  await assert.rejects(send({...config,site:'other'},store,1009,'maria'),/different site/)
  await assert.rejects(send(null,store,1009,'maria'),/not connected/)
  assert.throws(()=>configuration({WF_URL:'http://127.0.0.1:4370'}),/together/)
  assert.throws(()=>configuration({WF_URL:'http://evil.example',WF_LOGIN:'a',WF_PASSWORD:'b',WF_SITE:'c'}),/HTTPS/)
})

const password='correct horse battery'
async function freePort() {
  const server=createServer()
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const {port}=server.address()
  await new Promise(r=>server.close(r))
  return port
}
async function until(check,what) {
  for(let i=0;i<100;i++) { if(await check().catch(()=>false)) return; await delay(200) }
  assert.fail('Timed out: '+what)
}
// Set WORKFLOW_SOURCE and SHIPPING_SOURCE to checkouts of those apps to test against the real ones.
const missing=(name,file)=>!existsSync(join(process.env[name] || '/none',file)) && name+' is not set'
test('the real Workflow app accepts a reminder',{skip:missing('WORKFLOW_SOURCE','server.mjs'),timeout:60000},async t=>{
  let child, stopped
  const root=temp(t,'support-workflow-',async()=>{ child?.kill(); await stopped }), port=await freePort(), url='http://127.0.0.1:'+port
  mkdirSync(join(root,'site'))
  writeFileSync(join(root,'site','site.json'),JSON.stringify(site))
  child=spawn(process.execPath,['server.mjs'],{cwd:process.env.WORKFLOW_SOURCE,stdio:'ignore',env:{...process.env,CENTRAL_BACKUP_ON_START:'0',WORKFLOW_PORT:port,WORKFLOW_HOME:join(root,'home'),WORKFLOW_DATA_ROOT:join(root,'site')}})
  stopped=new Promise(r=>child.once('exit',r))
  await until(async()=>(await fetch(url+'/api/setup',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify({login:'support',password})})).ok,'Workflow start')
  const store=openStore()
  seed(store)
  assert.ok(await send(configuration({WF_URL:url,WF_LOGIN:'support',WF_PASSWORD:password,WF_SITE:'shop'}),store,1010,'maria')>0)
})
test('files from the real Shipping app are read',{skip:missing('SHIPPING_SOURCE','demo.mjs')},async t=>{
  const {createDemo}=await import(pathToFileURL(join(process.env.SHIPPING_SOURCE,'demo.mjs')))
  const made=createDemo(), root=made.root ?? made.folder
  t.after(()=>{ (made.close ?? made.store?.close)?.call(made); if(root) rmSync(root,{recursive:true,force:true,maxRetries:20,retryDelay:200}) })
  const suite=suiteReader(root)()
  assert.deepEqual(Object.values(suite.feeds).map(f=>f.state),Array(4).fill('connected'))
  const found=behind(suite,{customerName:'Cedar Creek Cycles',reference:'PO 7781'})
  assert.equal(found.returns[0].lines[0].damaged,1)
  assert.equal(found.shipments[0].customer,'Cedar Creek Cycles')
  assert.ok(suite.products.some(p=>p.sku==='TRAIL-29') && !suite.products.some(p=>p.sku==='BRAKE-H'))
})
test('after a suite update the app waits for open pages, then restarts with its records',{timeout:60000},async t=>{
  const home=temp(t,'support-restart-',async()=>{ for(const pid of pids()) try { process.kill(pid) } catch { /* Already stopped. */ } await delay(500) }), root=join(import.meta.dirname,'..'), updates=join(home,'Programs','Business Suite','Updates'), started=join(home,'started')
  mkdirSync(updates,{recursive:true})
  const release=letter=>writeFileSync(join(updates,'installed.json'),JSON.stringify({apps:{'Product Support':{root,version:letter.repeat(40)}}}))
  release('a')
  assert.equal(inSuite(root,{LOCALAPPDATA:home}),true)
  assert.equal(inSuite(home,{LOCALAPPDATA:home}),false)
  assert.equal(inSuite(root,{}),false)
  // Each start writes down its process, so that the test can stop the one the restart leaves behind.
  const preload=join(home,'started.mjs')
  writeFileSync(preload,`import {appendFileSync} from 'node:fs'\nappendFileSync(${JSON.stringify(started)},process.pid+' ')`)
  const pids=()=>existsSync(started)?readFileSync(started,'utf8').trim().split(' ').map(Number):[]
  const port=await freePort(), url='http://127.0.0.1:'+port
  spawn(process.execPath,['--import',pathToFileURL(preload).href,'server.mjs'],{cwd:root,stdio:'ignore',
    env:{...process.env,LOCALAPPDATA:home,SUPPORT_HOME:join(home,'records'),SUPPORT_PORT:port,SUPPORT_ORIGIN:'',SUPPORT_DATA_ROOT:'',WF_URL:'',WF_LOGIN:'',WF_PASSWORD:'',WF_SITE:'',CENTRAL_BACKUP_ON_START:'0'}})
  await until(async()=>(await fetch(url)).ok,'first start')
  const post=body=>fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json())
  await post({action:'setup',login:'olive',password})
  const page=await (await fetch(url,{headers:{accept:'text/html'}})).text()
  const base=url+/\/_suite\/[a-f0-9-]+\//.exec(page)[0]
  assert.doesNotMatch(await (await fetch(base+'client.js')).text(),/localStorage|indexedDB/,'unsaved text is never stored')
  const say=async word=>(await fetch(base+word,{method:'POST',headers:{origin:url}})).text()
  assert.equal(await say('editing'),'running')
  release('b')
  await delay(5000)
  assert.equal(await say('editing'),'waiting')
  assert.equal(pids().length,1,'an open form holds up the restart')
  assert.equal(await say('idle'),'prepare')
  await say('locked')
  await until(async()=>pids().length===2 && (await fetch(url)).ok,'restart')
  assert.equal((await post({action:'login',login:'olive',password})).state.user.login,'olive')
})
