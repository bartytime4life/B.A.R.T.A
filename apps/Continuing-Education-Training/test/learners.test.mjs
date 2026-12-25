import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore} from '../store.mjs'
import {openApps,suiteLinks} from '../suite.mjs'
import {serve} from '../server.mjs'
import {localDay,shift} from '../public/domain.js'

const password=randomUUID(),own=randomUUID()
function client(origin){
  let cookie=''
  return async function call(data,status=200,path='/api'){
    const res=await fetch(origin+path,{method:data?'POST':'GET',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(data)})
    const json=await res.json()
    assert.equal(res.status,status,json.error)
    if(res.headers.has('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0]
    return json
  }
}
async function start(t){
  const store=openStore()
  const add=(action,data)=>store.write({action,version:store.read().version,...data},'setup')
  for(const name of ['Dana','Private Person']) add('person',{name,role:'Tech',goal:4})
  for(const name of ['Orientation','Secret course']) add('course',{name,days:365,hours:2})
  const due=shift(localDay(),10)
  for(const [person,course] of [[1,1],[2,1],[2,2]]) add('assign',{person,course,due})
  for(const assignment of [1,2]) add('record',{assignment,day:localDay(),outcome:'Passed',hours:2,instructor:'Jo',evidence:'E'+assignment})
  for(const assignment of [1,3]) add('change',{assignment,due:shift(due,5),reason:'Reason '+assignment})
  const server=serve(store,false,{links:suiteLinks({})})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>server.close(()=>{store.close();resolve()})))
  const url='http://127.0.0.1:'+server.address().port
  const manager=client(url)
  await manager({action:'setup',login:'boss',password})
  return {store,url,manager,add}
}
const dana={action:'invite',login:'dana',password,role:'learner'}

test('a learner sees only their own record and changes nothing',async t=>{
  const {store,url,manager,add}=await start(t),learner=client(url)
  await manager(dana,400)
  await manager({...dana,person:99},400)
  const {team}=await manager({...dana,person:'1'})
  assert.deepEqual(team.find(u=>u.login==='dana'),{login:'dana',role:'learner',active:1,person:1})
  await manager({...dana,login:'again',person:1},409)
  await manager({...dana,person:2},409)
  await manager({action:'invite',login:'dana',password,role:'manager'},409)

  // The first password came from a manager, so nothing opens until it is replaced.
  const first=await learner({action:'login',login:'dana',password})
  assert.deepEqual(first,{user:{login:'dana',role:'learner',person:1,temporary:true},workflow:{enabled:false}})
  assert.deepEqual(await learner(),first)
  assert.deepEqual(await learner(undefined,200,'/session'),first)
  await learner({action:'person',name:'X',role:'Y',goal:0,version:store.read().version},403)
  await learner({action:'password',current:password,password:own})
  await learner({action:'login',login:'dana',password},401)

  const state=await learner({action:'login',login:'dana',password:own})
  assert.deepEqual(state.user,{login:'dana',role:'learner',person:1})
  assert.deepEqual(state.people.map(p=>p.name),['Dana'])
  assert.deepEqual(state.courses.map(c=>c.name),['Orientation'])
  assert.deepEqual([state.assignments.length,state.records.length,state.changes.length],[1,1,1])
  assert.deepEqual([state.team,state.requirements,state.links,state.backup],[[],[],{},null])
  assert.doesNotMatch(JSON.stringify(state),/Private|Secret|E2|Reason 3|boss|setup/)
  assert.doesNotMatch(JSON.stringify(await learner(undefined,200,'/session')),/tasks|integration/)

  const {version}=store.read()
  for(const x of [{action:'person',name:'X',role:'Y',goal:0},{action:'record',assignment:1,day:localDay(),outcome:'Passed',hours:9,instructor:'x',evidence:'x'},
    {action:'void',id:1,reason:'x'},{action:'invite',login:'pal',password,role:'manager'},{action:'reset',login:'boss',password},
    {action:'toggle',login:'boss',active:false},{action:'sync'},{action:'integration-check'}]) await learner({...x,version},403)
  await learner(undefined,403,'/suite')
  await learner({},403,'/api/suite-drafts')
  assert.equal(store.read().version,version)

  // Archiving the person closes the account. Restoring opens it again.
  add('archive',{kind:'person',id:1})
  assert.equal((await learner()).user,null)
  await learner({action:'login',login:'dana',password:own},401)
  add('restore',{kind:'person',id:1})
  await learner({action:'login',login:'dana',password:own})
  await manager({action:'toggle',login:'dana',active:false})
  assert.equal((await learner()).user,null)
})

test('an earlier release does not know learner accounts, so it refuses them',async t=>{
  const {store,manager}=await start(t)
  await manager({...dana,person:1})
  assert.equal(store.db.prepare("SELECT count(*) AS n FROM users WHERE login='dana'").get().n,0)
})

test('a manager resets a password, which works once',async t=>{
  const {url,manager}=await start(t),member=client(url)
  await manager({action:'invite',login:'pat',password,role:'member'})
  assert.equal((await member({action:'login',login:'pat',password})).people.length,2)
  await member({action:'reset',login:'boss',password:own},403)
  await manager({action:'reset',login:'boss',password:own},400)
  await manager({action:'reset',login:'nobody',password:own},400)
  await manager({action:'reset',login:'pat',password:'short'},400)
  await manager({action:'reset',login:'pat',password:own})
  assert.equal((await member()).user,null,'signed out everywhere')
  await member({action:'login',login:'pat',password},401)
  assert.equal((await member({action:'login',login:'pat',password:own})).people,undefined)
  await member(undefined,403,'/suite')
  await member({action:'password',current:own,password})
  assert.equal((await member({action:'login',login:'pat',password})).people.length,2)
})

test('the last manager gets back in from the command line',async t=>{
  const home=mkdtempSync(join(tmpdir(),'training-reset-'))
  const server=fileURLToPath(new URL('../server.mjs',import.meta.url))
  const env={...process.env,TRAINING_HOME:home,CENTRAL_BACKUP_ON_START:'0'}
  const run=(...args)=>spawnSync(process.execPath,[server,...args],{env,encoding:'utf8'})
  assert.equal(run('--reset-password','boss').status,1,'no records there')
  const store=openStore(join(home,'training.sqlite')),site=serve(store,false)
  await new Promise(resolve=>site.listen(0,'127.0.0.1',resolve))
  // Windows can't delete a database that is still open, so close it first.
  t.after(async()=>{
    await new Promise(resolve=>site.close(resolve))
    store.close()
    rmSync(home,{recursive:true,force:true,maxRetries:3})
  })
  const manager=client('http://127.0.0.1:'+site.address().port)
  await manager({action:'setup',login:'boss',password})
  assert.match(run('--reset-password','nobody').stderr,/Unknown user/)
  // It works while Training is open.
  const out=execFileSync(process.execPath,[server,'--reset-password','Boss'],{env,encoding:'utf8'})
  const temporary=out.match(/password: (\S+)/)[1]
  assert.equal((await manager()).people,undefined)
  await manager({action:'login',login:'boss',password},401)
  await manager({action:'login',login:'boss',password:temporary})
  await manager({action:'password',current:temporary,password:own})
  assert.equal((await manager({action:'login',login:'boss',password:own})).user.role,'manager')
})

test('the account page knows every suite app and which are open here',async t=>{
  const links=suiteLinks({})
  assert.deepEqual([links.BARTA,links.Payroll,links.Portal],[4300,4420,4430].map(p=>'http://127.0.0.1:'+p))
  const app=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>app.once('listening',resolve))
  const {port}=app.address()
  const at={Here:'http://127.0.0.1:'+port,Away:'https://sales.example'}
  assert.deepEqual(await openApps(at),{Here:true})
  await new Promise(resolve=>app.close(resolve))
  assert.deepEqual(await openApps(at),{Here:false})
})
