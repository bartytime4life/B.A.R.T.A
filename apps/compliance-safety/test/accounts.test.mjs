import test from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {seed} from '../demo.mjs'
import {notices} from '../public/rules.js'

const password='correct horse battery'
async function start(t,prepare=()=>{}) {
  const store=openStore(':memory:')
  await prepare(store)
  const server=serve(store,false)
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(async()=>{
    server.closeAllConnections()
    await new Promise(ok=>server.close(ok))
    store.close()
  })
  const origin='http://127.0.0.1:'+server.address().port
  // One browser. It keeps its cookie the way a real one does.
  const browser=()=>{
    let cookie=''
    return async(body,headers={})=>{
      const res=await fetch(origin+'/api',{method:body?'POST':'GET',body:body&&JSON.stringify(body),
        headers:{cookie,origin,'content-type':'application/json',...headers}})
      const set=res.headers.get('set-cookie')
      if(set) cookie=set.split(';')[0]
      return {status:res.status,set,...await res.json()}
    }
  }
  return {store,browser}
}
const owner=async browser=>{
  const call=browser()
  await call({action:'setup',login:'Pat',password})
  return call
}
const member=async(browser,boss,role,login='sam')=>{
  await boss({action:'invite',login,password,role})
  const call=browser()
  await call({action:'login',login,password})
  return call
}

test('nothing is readable or writable before sign-in',async t=>{
  const {store,browser}=await start(t,seed)
  const call=browser(), before=store.read()
  assert.deepEqual(await call(),{status:200,set:null,user:null,setup:true})
  for(const action of ['note','case','invite','password','unknown'])
    assert.equal((await call({action,version:before.version,id:'CS-0001',note:'x'})).status,401)
  assert.equal((await call({action:'setup',login:'pat',password:'short'})).status,400)
  assert.equal((await call({action:'setup',login:'pat',password},{origin:'https://example.org'})).status,403)
  const made=await call({action:'setup',login:'pat',password})
  assert.match(made.set,/HttpOnly; SameSite=Strict/)
  assert.equal(made.rows.length,before.rows.length)
  assert.equal((await browser()({action:'setup',login:'eve',password})).status,400)
  assert.equal((await browser()()).setup,false)
  assert.doesNotMatch(JSON.stringify(await call()),/salt|"password"/)
  // The day may change while this runs.
  assert.deepEqual({...store.read(),today:before.today},before)
})
test('only people the owner chose see or change injuries',async t=>{
  const {browser}=await start(t,seed)
  const boss=await owner(browser), full=await boss()
  assert.ok(full.rows.some(r=>r.case?.hurt))
  const sam=await member(browser,boss,'member'), seen=await sam()
  assert.equal(seen.rows.length,full.rows.length)
  assert.ok(seen.rows.every(r=>!('case' in r)))
  assert.deepEqual(seen.library.years,[])
  assert.doesNotMatch(JSON.stringify(seen.events),/injury|OSHA|Hours worked|severe/i)
  assert.doesNotMatch(JSON.stringify(seen),/Crushed fingers|left palm|amputation|hospital/i)
  assert.ok(notices(seen).every(n=>n.page!=='injuries'))
  assert.deepEqual(seen.team,[])
  const {version}=full
  for(const p of [{action:'case',id:'CS-0004',hurt:'no'},{action:'severe',id:'CS-0011'},{action:'told',id:'CS-0011'},{action:'year',year:2024}])
    assert.equal((await sam({...p,version})).status,403)
  // Closing is refused without saying what is still open on the injury side.
  await sam({action:'close',id:'CS-0012',note:'Guard fitted',version})
  const refused=await sam({action:'close',id:'CS-0011',note:'Done',version:version+1})
  assert.equal(refused.status,400)
  assert.doesNotMatch(refused.error,/OSHA/)
  assert.match((await boss({action:'close',id:'CS-0011',note:'Done',version:version+1})).error,/OSHA/)
  const lee=await member(browser,boss,'injuries','lee')
  assert.ok((await lee()).rows.some(r=>r.case?.hurt))
  assert.equal((await lee({action:'case',id:'CS-0004',hurt:'no',version:version+1})).status,200)
  assert.equal((await lee({action:'invite',login:'eve',password,role:'owner'})).status,403)
})
test('the activity log names who made each change',async t=>{
  const {browser}=await start(t,seed)
  const boss=await owner(browser), sam=await member(browser,boss,'member')
  const {version}=await sam()
  const after=await sam({action:'note',id:'CS-0001',note:'Checked',version,by:'pat'})
  assert.equal(after.events[0].by,'sam')
  assert.equal(after.events.at(-1).by,undefined)
})
test('access changes, resets and switching off take effect at once',async t=>{
  const {browser}=await start(t)
  const boss=await owner(browser), sam=await member(browser,boss,'injuries')
  assert.equal((await boss({action:'access',login:'sam',role:'member'})).team.find(p=>p.login==='sam').role,'member')
  assert.equal((await sam()).user,null)
  await sam({action:'login',login:'sam',password})
  assert.equal((await sam()).user.injuries,false)
  await boss({action:'reset',login:'sam',password:'another long password'})
  assert.equal((await sam()).user,null)
  assert.equal((await sam({action:'login',login:'sam',password})).status,400)
  await sam({action:'login',login:'sam',password:'another long password'})
  await boss({action:'toggle',login:'sam',active:false})
  assert.equal((await sam()).user,null)
  assert.equal((await sam({action:'login',login:'sam',password:'another long password'})).status,400)
  for(const p of [{action:'toggle',active:false},{action:'access',role:'member'}])
    assert.equal((await boss({...p,login:'PAT'})).status,400)
  for(const role of ['admin','constructor',undefined])
    assert.equal((await boss({action:'invite',login:'eve',password,role})).status,400)
})
test('a changed password signs other browsers out, and guessing is slowed',async t=>{
  const {store,browser}=await start(t)
  const boss=await owner(browser), other=browser()
  await other({action:'login',login:'pat',password})
  assert.equal((await boss({action:'password',current:'wrong password 1',password:'another long password'})).status,400)
  assert.equal((await boss({action:'password',current:password,password:'another long password'})).user.login,'pat')
  assert.equal((await other()).user,null)
  const statuses=[]
  for(let i=0;i<9;i++) statuses.push((await other({action:'login',login:'pat',password})).status)
  assert.deepEqual(statuses,[...Array(8).fill(400),429])
  await boss({action:'logout'})
  assert.equal((await boss()).user,null)
  store.accounts.clear()
  assert.equal((await boss()).setup,true)
})
