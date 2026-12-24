import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {suiteUpdate} from '../integration-monitor.mjs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {suiteLinks,backupStatus} from '../suite.mjs'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {configuration,workflow} from '../workflow.mjs'
import {localDay,shift} from '../public/domain.js'

async function listen(t,server){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  return 'http://127.0.0.1:'+server.address().port
}
function client(origin){
  let cookie=''
  return async function call(data,status=200,path=''){
    const res=await fetch(origin+'/api'+path,{method:data?'POST':'GET',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(data)})
    const json=await res.json()
    assert.equal(res.status,status,json.error)
    if(res.headers.has('set-cookie')){
      assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
      cookie=res.headers.get('set-cookie').split(';')[0]
    }
    return json
  }
}
test('manager setup, team permissions, activity, password change and revocation',async t=>{
  const store=openStore()
  const url=await listen(t,serve(store,false))
  const manager=client(url),viewer=client(url),member=client(url)
  const password=randomUUID()
  assert.deepEqual(await manager(),{user:null,setup:true})
  assert.deepEqual(await (await fetch(url+'/session')).json(),{user:null})
  const write={action:'person',name:'Example',role:'Buyer',goal:2,version:0}
  await member(write,401)
  await member({action:'integration-check'},401)
  const first={action:'setup',login:'Alex',password}
  const state=await manager(first)
  assert.equal(state.user.role,'manager')
  assert.deepEqual(Object.keys(state.team[0]),['login','role','active'])
  await viewer(first,409)
  for(const role of ['viewer','member']) await manager({action:'invite',login:role,password,role})
  await viewer({action:'login',login:'viewer',password})
  await viewer(write,403)
  await viewer({action:'integration-check'},403)
  await manager({action:'integration-check'},409)
  await member({action:'login',login:'member',password})
  await member({action:'invite',login:'new',password,role:'manager'},403)
  await member({action:'integration-check'},403)
  assert.equal((await member()).integration,undefined)
  assert.equal((await viewer()).integration,undefined)
  await member(write)
  assert.equal(store.db.prepare('SELECT actor FROM activity').get().actor,'member')
  assert.equal((await viewer()).people.length,1)
  await manager({action:'toggle',login:'viewer',active:false})
  assert.deepEqual(await viewer(),{user:null,setup:false})
  await manager({action:'toggle',login:'alex',active:false},400)
  const next=randomUUID()
  await member({action:'password',current:password,password:next})
  assert.equal((await member()).user,null)
  await member({action:'login',login:'member',password},401)
  await member({action:'login',login:'member',password:next})
  await member({action:'logout'})
  assert.equal((await member()).user,null)
})
test('reject incomplete or insecure Workflow settings and pin destination',()=>{
  assert.equal(configuration({}),null)
  assert.throws(()=>configuration({WF_SITE:'test'}))
  assert.throws(()=>configuration({WF_SITE:'test',WF_LOGIN:'aa',WF_PASSWORD:'test',WF_URL:'http://example.org'}))
  const store=openStore()
  const config={url:'http://127.0.0.1:4370',site:'test',login:'training'}
  workflow(store.db,config)
  assert.throws(()=>workflow(store.db,{...config,site:'other'}))
  store.close()
})

const sibling=new URL('../../Workflow/server.mjs',import.meta.url)
test('real Workflow contract: disposition, retry, renewal and replay after restart',{skip:!existsSync(sibling)},async t=>{
  const {buildServer}=await import(sibling)
  const root=mkdtempSync(join(tmpdir(),'training-workflow-'))
  writeFileSync(join(root,'site.json'),JSON.stringify({spec:'0.2.0',site:'test',name:'Test',currency:'USD',time_zone:'UTC',level:1,suite:null,
    dropbox:{intake:false,exports:false,backup:false,bridge:false}}))
  const url=await listen(t,buildServer({root,links:{}}))
  const api=client(url),password=randomUUID()
  await api({login:'admin',password},200,'/setup')
  await api({login:'training',role:'member',password},200,'/team')
  const tasks=async()=> (await api(undefined,200,'/state')).tasks.filter(t=>t.source==='manual')
  const store=openStore()
  const config={url,site:'test',login:'training',password,duty:'site_admin'}
  const today=localDay()
  store.write({action:'person',name:'Confidential',role:'Tech',goal:10,version:0})
  store.write({action:'course',name:'Orientation',days:30,hours:2,version:1})
  const bridge=workflow(store.db,config)
  // An assignment queued during an active delivery must not wait a minute.
  const firstDelivery=bridge.sync()
  store.write({action:'assign',course:1,person:1,due:shift(today,-1),version:2})
  assert.equal(bridge.summary().syncing,true)
  assert.equal(bridge.sync(),firstDelivery)
  await firstDelivery
  assert.equal(bridge.summary().syncing,false)
  assert.equal(bridge.summary().issue,'')
  const [task]=await tasks()
  assert.equal(task.severity,'high')
  assert.ok(!JSON.stringify(task).includes('Confidential'))
  store.db.exec('UPDATE handoffs SET task=NULL')
  const retry=workflow(store.db,config)
  await retry.sync()
  assert.equal((await tasks()).length,1)
  const assessment={action:'record',day:today,assignment:1,hours:2,instructor:'Jo',evidence:'private'}
  store.write({...assessment,version:3,outcome:'Needs retry'})
  await retry.sync()
  assert.equal((await tasks())[0].state,'open')
  const visibleTasks=()=>retry.summary().tasks.map(row=>({...row}))
  assert.deepEqual(visibleTasks(),[{assignment:1,task:task.id}])
  store.write({...assessment,version:4,outcome:'Passed'})
  const delivery=retry.sync()
  assert.deepEqual(visibleTasks(),[], 'Do not show the previous cycle while closing it')
  await delivery
  assert.equal(retry.summary().issue,'')
  const result=await tasks()
  assert.equal(result.length,2)
  assert.equal(result.find(t=>t.id===task.id).state,'closed')
  const renewal=result.find(t=>t.state==='open')
  assert.equal(renewal.due,shift(today,30))
  assert.deepEqual(visibleTasks(),[{assignment:1,task:renewal.id}])
  // A delayed or blocked closure must not mask the new number.
  store.db.prepare('UPDATE handoffs SET finished=0 WHERE task=?').run(task.id)
  assert.deepEqual(visibleTasks(),[{assignment:1,task:renewal.id}])
  store.close()
  rmSync(join(root,'site.json'))
  rmSync(root,{recursive:true})
})

test('suite links use the local defaults only on the host',()=>{
  assert.equal(suiteLinks({}).Sales,'http://127.0.0.1:4360')
  assert.deepEqual(suiteLinks({TRAINING_SALES_URL:'https://sales.example'},'https://training.example'),{Sales:'https://sales.example'})
  assert.throws(()=>suiteLinks({TRAINING_DESK_URL:'http://example.org'}))
  assert.match(backupStatus(undefined),/No backup/)
})

test('manager test runs twice and cleans up after a failed delivery on the same servers',{skip:!existsSync(sibling)},async t=>{
  const {buildServer}=await import(sibling)
  const root=mkdtempSync(join(tmpdir(),'training-check-'))
  writeFileSync(join(root,'site.json'),JSON.stringify({spec:'0.2.0',site:'check',name:'Check',currency:'USD',time_zone:'UTC',level:1,suite:null,
    dropbox:{intake:false,exports:false,backup:false,bridge:false}}))
  const wf=buildServer({root,links:{}})
  const url=await listen(t,wf)
  const api=client(url),password=randomUUID()
  await api({login:'admin',password},200,'/setup')
  await api({login:'training',role:'member',password},200,'/team')
  const ordinary={action:'create',title:'Training #1 · [TEST] Dock orientation',request:randomUUID(),duty:'site_admin'}
  await api(ordinary,200,'/tasks')
  const tasks=async()=> (await api(undefined,200,'/state')).tasks.filter(t=>t.source==='manual')
  const original=await tasks()
  const store=openStore()
  const config={url,site:'check',login:'training',password,duty:'site_admin'}
  const server=serve(store,false,{config})
  const manager=client(await listen(t,server))
  await manager({action:'setup',login:'manager',password})
  const before=store.read()
  const check={action:'integration-check'}
  let closes=0, fail=false
  wf.prependListener('request',req=>{
    if(req.url==='/api/training-test/close') closes++
    if(fail && req.url==='/api/training-test/tasks') req.url='/api/training-test/unavailable'
  })
  // Startup sync also logs in to Workflow. Only the isolated board proves
  // the first manager request owns the test before we submit the second.
  const started=new Promise(resolve=>{
    wf.on('request',function opened(req){
      if(req.url!=='/api/training-test/open') return
      wf.off('request',opened)
      resolve()
    })
  })
  const run=manager(check)
  await Promise.race([started,run])
  assert.equal(server.suiteBusy(),true)
  await manager(check,409)
  const first=await run
  assert.equal((await manager()).integration.last.cleaned,true)
  assert.deepEqual(first,{initial:1,next:2,renewal:shift(before.today,30),hours:2,cleaned:true})
  assert.equal(closes,1)
  fail=true
  await manager(check,502)
  assert.match((await manager()).integration.last.error,/delivery failed/)
  assert.equal((await manager()).integrationWarning,false,'a manual failure alone does not warn')
  assert.equal(closes,2)
  fail=false
  assert.deepEqual(await manager(check),first)
  assert.equal(closes,3)
  assert.equal(server.suiteBusy(),false)
  assert.deepEqual(store.read(),before)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM activity').get().n,0)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM handoffs').get().n,0)
  assert.deepEqual(await tasks(),original)
  assert.ok(server.listening && wf.listening)
  store.close()
  rmSync(join(root,'site.json'))
  rmSync(root,{recursive:true})
})

test('suite updates run once, persist across launches, and leave both registers untouched',{skip:!existsSync(sibling)},async t=>{
  const {buildServer}=await import(sibling)
  const root=mkdtempSync(join(tmpdir(),'training-update-'))
  const dir=join(root,'Programs','Business Suite','Updates')
  mkdirSync(dir,{recursive:true})
  const name='Continuing Education & Training'
  const apps={[name]:{root,version:'a'.repeat(40)},Workflow:{version:'b'.repeat(40)}}
  const publish=(release,complete)=>writeFileSync(join(dir,'installed.json'),JSON.stringify({
    apps,release,complete,checked:{[name]:apps[name].version,Workflow:apps.Workflow.version}
  }))
  const readUpdate=()=>suiteUpdate(root,root)
  publish(10,10)
  assert.equal(suiteUpdate(root,dir),undefined)
  writeFileSync(join(dir,'pending.json'),'{}')
  assert.equal(readUpdate(),undefined)
  rmSync(join(dir,'pending.json'))
  assert.equal(readUpdate().release,10)
  writeFileSync(join(root,'site.json'),JSON.stringify({spec:'0.2.0',site:'check',name:'Check',currency:'USD',time_zone:'UTC',level:1,suite:null,
    dropbox:{intake:false,exports:false,backup:false,bridge:false}}))
  const wf=buildServer({root,links:{}})
  const url=await listen(t,wf)
  const api=client(url),password=randomUUID()
  await api({login:'admin',password},200,'/setup')
  await api({login:'training',role:'member',password},200,'/team')
  const tasks=async()=> (await api(undefined,200,'/state')).tasks
  const original=await tasks()
  let closes=0,fail=false
  wf.prependListener('request',req=>{
    if(req.url==='/api/training-test/close') closes++
    if(fail && req.url==='/api/training-test/tasks') req.url='/api/training-test/unavailable'
  })
  const config={url,site:'check',login:'training',password,duty:'site_admin'}
  const file=join(root,'training.sqlite')
  async function start(action){
    const store=openStore(file)
    const server=serve(store,false,{config,readUpdate,updateInterval:20})
    server.once('close',()=>store.close())
    const manager=client(await listen(t,server))
    await manager({action,login:'manager',password})
    return {server,manager,store}
  }
  async function result(manager,release){
    for(let i=0;i<200;i++){
      const {last,running}=(await manager()).integration
      if(!running && last?.release===release) return last
      await wait(25)
    }
    assert.fail('Missing update result '+release)
  }
  const first=await start('setup')
  const saved=await result(first.manager,10)
  assert.equal(saved.cleaned,true)
  assert.ok(Date.parse(saved.at))
  assert.equal(closes,1)
  await new Promise(resolve=>first.server.close(resolve))
  const {server,manager,store}=await start('login')
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  await manager({action:'invite',login:'reader',password,role:'viewer'})
  const reader=client('http://127.0.0.1:'+server.address().port)
  await reader({action:'login',login:'reader',password})
  assert.equal((await reader()).integrationWarning,false)
  const before=store.read()
  publish(11,10)
  await wait(120)
  assert.deepEqual((await manager()).integration.last,saved)
  assert.equal(closes,1)
  fail=true
  publish(11,11)
  assert.match((await result(manager,11)).error,/delivery failed/)
  assert.equal(closes,2)
  assert.equal((await manager()).integrationWarning,true)
  const alert=await reader()
  assert.equal(alert.integrationWarning,true)
  assert.equal(alert.integration,undefined)
  await manager({action:'integration-check'},502)
  assert.equal((await reader()).integrationWarning,true)
  fail=false
  await manager({action:'integration-check'})
  await wait(120)
  assert.equal((await manager()).integration.last.release,undefined)
  assert.equal((await reader()).integrationWarning,false)
  assert.equal(closes,4)
  fail=true
  apps.Workflow.version='c'.repeat(40)
  publish(12,11)
  assert.match((await result(manager,12)).error,/delivery failed/)
  assert.equal((await reader()).integrationWarning,true)
  publish(12,12)
  await wait(120)
  assert.equal(closes,5)
  fail=false
  publish(13,13)
  assert.equal((await result(manager,13)).cleaned,true)
  assert.equal((await reader()).integrationWarning,false)
  apps[name].version='d'.repeat(40)
  publish(14,14)
  await wait(120)
  assert.equal(closes,6,'old Training process must defer to new code')
  assert.deepEqual(store.read(),before)
  assert.deepEqual(await tasks(),original)
  assert.ok(server.listening && wf.listening)
})
