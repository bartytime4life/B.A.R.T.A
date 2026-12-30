import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer,request} from 'node:http'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {openStore} from '../lib/store.mjs'
import {serve} from '../server.mjs'
import {seed} from '../lib/demo.mjs'
import {inSuite} from '../lib/home.mjs'
import {configuration,send} from '../lib/workflow.mjs'

async function listen(t,server) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>{ server.close(resolve); server.closeAllConnections() }))
  return 'http://127.0.0.1:'+server.address().port
}
function client(origin) {
  let cookie='', version=0
  return async(body,status=200)=>{
    const res=await fetch(origin+'/api',{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie},body:body && JSON.stringify({version,...body})})
    const json=await res.json()
    assert.equal(res.status,status,json.error)
    if(res.headers.has('set-cookie')) {
      assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
      cookie=res.headers.get('set-cookie').split(';')[0]
    }
    version=json.version??version
    return json
  }
}
const password='correct horse battery'

test('nobody reads payroll without signing in, and each role keeps to its job',async t=>{
  const store=openStore()
  const url=await listen(t,serve(store,false))
  const owner=client(url), preparer=client(url), approver=client(url), viewer=client(url), stranger=client(url)
  assert.deepEqual(await stranger(),{user:null,setup:true})
  await stranger({action:'employee',name:'X'},401)
  await owner({action:'setup',login:'Olive',password})
  await stranger({action:'setup',login:'eve',password},409)
  for(const role of ['preparer','approver','viewer']) await owner({action:'invite',login:role,password,role})
  assert.deepEqual(await stranger(),{user:null,setup:false})
  for(const [who,login] of [[preparer,'preparer'],[approver,'approver'],[viewer,'viewer']]) assert.deepEqual((await who({action:'login',login,password})).team,[])
  await preparer({action:'employee',name:'Ann'})
  await preparer({action:'settings',name:'X'},403)
  await preparer({action:'approve',run:1},403)
  await approver({action:'pay',employee:1},403)
  for(const who of [viewer,preparer,approver]) for(const action of ['saveCosts','costReview']) await who({action,run:1},403)
  await viewer({action:'employee',name:'Bob'},403)
  await viewer({action:'invite',login:'more',password,role:'owner'},403)
  assert.equal((await viewer()).employees.length,1)
  await owner({action:'toggle',login:'viewer',active:false})
  assert.equal((await viewer()).user,null)
  await owner({action:'toggle',login:'olive',active:false},400)
  assert.ok((await owner()).activity.every(a=>!JSON.stringify(a).includes(password)))
})
test('other websites and addresses are refused',async t=>{
  const url=await listen(t,serve(openStore(),false))
  const post=headers=>fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json',...headers},body:'{"action":"setup"}'}).then(r=>r.status)
  assert.equal(await post({origin:'https://evil.example'}),403)
  assert.equal(await post({}),403)
  assert.equal(await post({origin:url,'content-type':'text/plain'}),403)
  assert.equal(await post({origin:url}),400)
  const status=await new Promise(resolve=>request(url+'/api',{headers:{host:'evil.example'}},r=>{ r.resume(); resolve(r.statusCode) }).end())
  assert.equal(status,403)
  assert.equal((await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:'null'})).status,400)
  const page=await fetch(url)
  assert.match(page.headers.get('content-security-policy'),/default-src 'self'/)
  assert.throws(()=>serve(openStore(),false,{origin:'https://pay.example'}),/first owner/)
})
test('exports are returned once and recorded',async t=>{
  const store=openStore()
  seed(store)
  const call=client(await listen(t,serve(store,true)))
  await call()
  const {file,activity}=await call({action:'export',run:1,type:'payments'})
  assert.equal(file.text.trim().split('\r\n').length,7)
  assert.match(activity[0].detail,/payments-.*payroll #1/)
  await call({action:'export',run:1,type:'constructor'},400)
})
test('a reminder sends no names or amounts and never makes two tasks',async t=>{
  const store=openStore()
  seed(store)
  const seen=[], byRequest=new Map()
  let fail=true
  const url=await listen(t,createServer(async(req,res)=>{
    let raw=''
    for await(const c of req) raw+=c
    const body=raw && JSON.parse(raw)
    const path=req.url.slice(5)
    if(path==='login') res.setHeader('set-cookie','s=1; HttpOnly')
    if(path==='tasks') {
      seen.push(raw)
      if(!byRequest.has(body.request)) byRequest.set(body.request,byRequest.size+1)
      if(fail) { fail=false; res.writeHead(500); return res.end('{}') }
    }
    res.end(JSON.stringify(path==='state'?{site:{site:'shop'}}:path==='tasks'?{id:byRequest.get(body.request)}:{}))
  }))
  const config=configuration({WF_URL:url,WF_LOGIN:'payroll',WF_PASSWORD:'x',WF_SITE:'shop'})
  await assert.rejects(send(config,store,'run 4'),/returned 500/)
  assert.equal(await send(config,store,'run 4'),1)
  assert.equal(byRequest.size,1)
  for(const e of store.read().employees) assert.ok(!seen.join().includes(e.name.split(' ')[0]))
  assert.doesNotMatch(seen.join(),/\$|\d\.\d\d/)
  await assert.rejects(send({...config,site:'other'},store,'run 4'),/different site/)
  await assert.rejects(send(config,store,'run 1'),/waiting/)
})
// Set WORKFLOW_SOURCE to a checkout of the suite's Workflow app to test against the real one.
test('the real Workflow app accepts a reminder',{skip:!existsSync(join(process.env.WORKFLOW_SOURCE??'/none','server.mjs')) && 'WORKFLOW_SOURCE is not set'},async t=>{
  const root=mkdtempSync(join(tmpdir(),'payroll-workflow-'))
  const {mkdirSync,writeFileSync}=await import('node:fs')
  mkdirSync(join(root,'site'))
  writeFileSync(join(root,'site','site.json'),JSON.stringify({spec:'0.2.3',site:'shop',name:'Shop',currency:'USD',time_zone:'America/Chicago',level:1,suite:null,dropbox:{intake:false,exports:false,backup:false,bridge:false}}))
  const url='http://127.0.0.1:4479'
  const child=spawn(process.execPath,['server.mjs'],{cwd:process.env.WORKFLOW_SOURCE,stdio:'pipe',env:{...process.env,CENTRAL_BACKUP_ON_START:'0',WORKFLOW_PORT:'4479',WORKFLOW_HOME:join(root,'home'),WORKFLOW_DATA_ROOT:join(root,'site')}})
  let output=''
  child.stderr.on('data',c=>output+=c)
  child.stdout.on('data',c=>output+=c)
  // Windows keeps the folder locked until Workflow has really stopped.
  const stopped=new Promise(done=>child.once('exit',done))
  t.after(async()=>{ child.kill(); await stopped; rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:100}) })
  const headers={origin:url,'content-type':'application/json'}
  let made
  for(let i=0;i<60 && !made?.ok;i++) {
    await new Promise(resolve=>setTimeout(resolve,250))
    made=await fetch(url+'/api/setup',{method:'POST',headers,body:JSON.stringify({login:'payroll',password})}).catch(()=>null)
  }
  assert.ok(made?.ok,'Workflow did not start: '+output+(made?await made.text():''))
  const store=openStore()
  seed(store)
  const config=configuration({WF_URL:url,WF_LOGIN:'payroll',WF_PASSWORD:password,WF_SITE:'shop'})
  const id=await send(config,store,'run 4')
  assert.ok(id>0)
  assert.equal(await send(config,store,'run 4'),id)
  const due=store.owed().find(d=>d.due && d.left>0)
  assert.ok(await send(config,store,'deposit '+due.key)>id)
})
test('after a suite update Payroll waits for open pages, then restarts with its records',{timeout:60000},async t=>{
  const home=mkdtempSync(join(tmpdir(),'payroll-restart-')), root=join(import.meta.dirname,'..')
  const updates=join(home,'Programs','Business Suite','Updates'), started=join(home,'started')
  mkdirSync(updates,{recursive:true})
  const release=letter=>writeFileSync(join(updates,'installed.json'),JSON.stringify({apps:{Payroll:{root,version:letter.repeat(40)}}}))
  release('a')
  assert.equal(inSuite(root,{LOCALAPPDATA:home}),true)
  assert.equal(inSuite(home,{LOCALAPPDATA:home}),false)
  assert.equal(inSuite(root,{}),false)
  // Each start writes down its process, so that the test can stop the one the restart leaves behind.
  const preload=join(home,'started.mjs')
  writeFileSync(preload,`import {appendFileSync} from 'node:fs'\nappendFileSync(${JSON.stringify(started)},process.pid+' ')`)
  const pids=()=>existsSync(started)?readFileSync(started,'utf8').trim().split(' ').map(Number):[]
  const free=createServer()
  await new Promise(resolve=>free.listen(0,'127.0.0.1',resolve))
  const {port}=free.address(), url='http://127.0.0.1:'+port
  await new Promise(resolve=>free.close(resolve))
  spawn(process.execPath,['--import',pathToFileURL(preload).href,'server.mjs'],{cwd:root,stdio:'ignore',
    env:{...process.env,LOCALAPPDATA:home,PAYROLL_HOME:join(home,'records'),PAYROLL_PORT:port,PAYROLL_ORIGIN:'',CENTRAL_BACKUP_ON_START:'0'}})
  t.after(async()=>{
    for(const pid of pids()) try { process.kill(pid) } catch { /* Already stopped. */ }
    await delay(500)
    rmSync(home,{recursive:true,force:true,maxRetries:20,retryDelay:200})
  })
  const until=async(check,what)=>{
    for(let i=0;i<100;i++) { if(await check().catch(()=>false)) return; await delay(200) }
    assert.fail('Timed out: '+what)
  }
  await until(async()=>(await fetch(url)).ok,'first start')
  const owner=client(url)
  await owner({action:'setup',login:'olive',password})
  await owner({action:'employee',name:'Ann'})
  const page=await (await fetch(url,{headers:{accept:'text/html'}})).text()
  const base=url+/\/_suite\/[a-f0-9-]+\//.exec(page)[0]
  const script=await (await fetch(base+'client.js')).text()
  assert.match(script,/suiteEditor/)
  assert.doesNotMatch(script,/localStorage|indexedDB|suite-drafts/,'unsaved wages are never stored')
  const say=async word=>(await fetch(base+word,{method:'POST',headers:{origin:url}})).text()
  assert.equal(await say('editing'),'running')
  release('b')
  await delay(5000)
  assert.equal(await say('editing'),'waiting')
  assert.equal(pids().length,1,'an open form holds up the restart')
  assert.equal(await say('idle'),'prepare')
  await say('locked')
  await until(async()=>pids().length===2 && (await fetch(url)).ok,'restart')
  assert.equal(await say('locked'),'restarted')
  assert.deepEqual(await owner(),{user:null,setup:false})
  assert.equal((await owner({action:'login',login:'olive',password})).employees[0].name,'Ann')
})

test('the offline demo carries the current calculation code',async()=>{
  const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/demo.mjs',import.meta.url)),'--check'],{stdio:'inherit'})
  assert.equal(await new Promise(resolve=>child.once('exit',resolve)),0)
})
test('a recovery code lets the only owner back in, once, and nobody without it',async t=>{
  const store=openStore(), url=await listen(t,serve(store,false))
  const [owner,desk,helper,stranger]=Array.from({length:4},()=>client(url)), next='a new battery staple'
  await owner({action:'setup',login:'Olive',password})
  await owner({action:'invite',login:'helper',password,role:'preparer'})
  await helper({action:'login',login:'helper',password})
  await helper({action:'recovery',current:password},403)
  await stranger({action:'recovery',current:password},401)
  // A screen left open is not enough to make a code.
  await owner({action:'recovery'},400)
  await owner({action:'recovery',current:'a wrong password'},401)
  assert.equal((await owner()).recovery,null)
  const first=(await owner({action:'recovery',current:password})).code
  const code=(await owner({action:'recovery',current:password})).code
  assert.match(code,/^([0-9a-f]{4}-){4}[0-9a-f]{4}$/)
  assert.ok(Date.parse((await owner()).recovery))
  assert.equal((await helper()).recovery??null,null)
  assert.ok(!JSON.stringify([await owner(),(await owner()).activity,store.db.prepare('SELECT * FROM recovery').all()]).includes(code))
  for(const x of [{code:first},{code:''},{},{code,login:'helper'},{code,login:'nobody'}]) await stranger({action:'recover',login:'olive',password:next,...x},401)
  await stranger({action:'recover',login:'olive',code,password:'short'},400)
  assert.equal((await stranger()).user,null)
  await desk({action:'recover',login:'OLIVE',code:' '+code.toUpperCase().replaceAll('-',' '),password:next})
  assert.equal((await desk()).user.role,'owner')
  assert.equal((await desk()).recovery,null)
  assert.equal((await owner()).user,null,'the old sign-in has ended')
  await stranger({action:'login',login:'olive',password},401)
  await stranger({action:'recover',login:'olive',code,password:'yet another password'},401)
  assert.equal((await stranger({action:'login',login:'olive',password:next})).user.login,'olive')
})
test('account changes are kept in the history after the clock is set back',async t=>{
  const store=openStore(), owner=client(await listen(t,serve(store,false)))
  await owner({action:'setup',login:'olive',password})
  // The last entry was made while this computer's clock was six hours fast.
  store.db.prepare('INSERT INTO activity VALUES(1,?,?,?,?)').run(new Date(Date.now()+6*3600_000).toISOString(),'olive','settings','')
  store.db.exec('UPDATE revision SET value=1')
  assert.ok((await owner({action:'recovery',current:password})).code)
  const {activity,team}=await owner({action:'invite',login:'helper',password,role:'preparer'})
  assert.equal(team.length,2)
  assert.deepEqual(activity.map(a=>a.action),['invite','recovery','settings'])
})
test('turning an owner off cancels their recovery code',async t=>{
  const url=await listen(t,serve(openStore(),false)), [owner,second,stranger]=Array.from({length:3},()=>client(url))
  await owner({action:'setup',login:'olive',password})
  await owner({action:'invite',login:'second',password,role:'owner'})
  await second({action:'login',login:'second',password})
  const code=(await second({action:'recovery',current:password})).code
  await owner({action:'toggle',login:'second',active:false})
  await stranger({action:'recover',login:'second',code,password},401)
  await owner({action:'toggle',login:'second',active:true})
  await stranger({action:'recover',login:'second',code,password},401)
})
