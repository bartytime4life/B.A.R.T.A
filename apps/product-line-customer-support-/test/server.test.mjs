import test from 'node:test'
import assert from 'node:assert/strict'
import {request} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {existsSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore} from '../lib/store.mjs'
import {dataHome} from '../lib/home.mjs'
import {seed} from '../lib/demo.mjs'
import {serve} from '../server.mjs'
import {daily,snapshot} from '../backup.mjs'

async function listen(t,store,options) {
  const server=serve(store,options)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>{ server.close(resolve); server.closeAllConnections() }))
  return 'http://127.0.0.1:'+server.address().port
}
function client(origin) {
  let cookie=''
  return async(body,status=200,path='/api')=>{
    const res=await fetch(origin+path,{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie},body:body && JSON.stringify(body)}), json=await res.json()
    assert.equal(res.status,status,json.error)
    if(res.headers.has('set-cookie')) {
      assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
      cookie=res.headers.get('set-cookie').split(';')[0]
    }
    return json
  }
}
const password='correct horse battery'
const opened={action:'case',customer:'Kim',subject:'Help',body:'Hi',kind:'question',channel:'email',priority:'normal'}

test('nobody reads records without signing in, and each role keeps to its job',async t=>{
  const url=await listen(t,openStore()), [owner,manager,agent,viewer,stranger]=Array.from({length:5},()=>client(url))
  assert.deepEqual(await stranger(),{user:null,setup:true})
  await stranger(opened,401)
  await owner({action:'setup',login:'Olive',password})
  await stranger({action:'setup',login:'eve',password},409)
  for(const path of ['/api/case?id=1001','/api/cases','/api/units','/api/report','/api/activity']) await stranger(null,401,path)
  for(const [who,role] of [[manager,'manager'],[agent,'agent'],[viewer,'viewer']]) {
    await owner({action:'invite',login:role,password,role})
    const {state}=await who({action:'login',login:role,password})
    assert.equal(state.accounts,undefined)
    assert.equal(state.backup,undefined)
    await who(null,403,'/api/activity')
    await who({action:'settings'},403)
    await who({action:'invite',login:'more',password,role:'owner'},403)
    await who({action:'erase',id:1},403)
  }
  await viewer(opened,403)
  await viewer({action:'export',type:'customers'},403)
  await agent({action:'line',name:'X'},403)
  await agent({action:'export',type:'customers'},403)
  const {reply}=await agent({...opened,safety:'on'})
  await agent({action:'safety',id:reply.id,rev:1,decision:'Fine'},403)
  await manager({action:'safety',id:reply.id,rev:1,decision:'Fine'})
  assert.equal((await viewer(null,200,'/api/case?id='+reply.id)).decision,'Fine')
  await owner({action:'toggle',login:'viewer',active:false})
  assert.equal((await viewer()).user,null)
  await agent({...opened,owner:'viewer'},400)
  await owner({action:'toggle',login:'olive',active:false},400)
  assert.ok(!JSON.stringify(await owner(null,200,'/api/activity')).includes(password))
})
test('other websites and addresses are refused',async t=>{
  const url=await listen(t,openStore())
  const post=(headers,body='{"action":"setup"}')=>fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json',...headers},body}).then(r=>r.status)
  assert.equal(await post({origin:'https://evil.example'}),403)
  assert.equal(await post({}),403)
  assert.equal(await post({origin:url,'content-type':'text/plain'}),403)
  assert.equal(await post({origin:url}),400)
  assert.equal(await post({origin:url},'null'),400)
  assert.equal(await post({origin:url},'{'),400)
  assert.equal(await post({origin:url},'"'+'x'.repeat(2.1*1024**2)+'"').catch(()=>413),413)
  assert.equal(await new Promise(resolve=>request(url+'/api',{headers:{host:'evil.example'}},r=>{ r.resume(); resolve(r.statusCode) }).end()),403)
  assert.match((await fetch(url)).headers.get('content-security-policy'),/default-src 'self'/)
  for(const path of ['/server.mjs','/api/constructor','/../package.json']) assert.equal((await fetch(url+path)).status,404)
  assert.throws(()=>serve(openStore(),{origin:'https://help.example'}),/first owner/)
})
test('downloads are recorded and hold every owner of a product',async t=>{
  const store=openStore()
  seed(store)
  const call=client(await listen(t,store,{demo:true}))
  const {reply}=await call({action:'export',type:'owners',product:'1'})
  assert.equal(reply.file.text.trim().split('\r\n').length,5)
  assert.match(store.activity()[0].detail,/Downloaded owners/)
  await call({action:'export',type:'constructor'},400)
  await call({action:'invite'},400)
})
test('daily copies are checked, kept for 14 days and open on their own',async t=>{
  const home=mkdtempSync(join(tmpdir(),'support-'))
  const store=openStore(join(home,'support.sqlite'))
  t.after(()=>{ store.close(); rmSync(home,{recursive:true,force:true}) })
  seed(store)
  let day='2026-06-01'
  const copies=daily(store.db,home,{today:()=>day})
  await copies.first
  writeFileSync(join(home,'backups','mine.txt'),'keep me')
  for(let n=2;n<=16;n++) { day='2026-06-'+String(n).padStart(2,'0'); await copies.check() }
  const files=readdirSync(join(home,'backups')).sort()
  assert.equal(files.length,15)
  assert.deepEqual([files[0],files[1]],['mine.txt','support-2026-06-03.sqlite'])
  assert.deepEqual([copies.status().latest,copies.status().error],['2026-06-16',''])
  const copy=openStore(join(home,'backups','support-2026-06-16.sqlite'))
  assert.equal(copy.read().products.length,store.read().products.length)
  copy.close()
  const extra=join(home,'extra.sqlite')
  await snapshot(store.db,extra)
  assert.ok(existsSync(extra) && !existsSync(extra+'.part'))
  const check=new DatabaseSync(extra,{readOnly:true})
  assert.equal(check.prepare('SELECT count(*) n FROM cases').get().n,13)
  check.close()
})
test('records stay out of synced folders',()=>{
  for(const path of ['OneDrive - Shop','Dropbox','My Drive']) assert.throws(()=>dataHome({SUPPORT_HOME:join(tmpdir(),path,'x')},false),/synced/)
  assert.throws(()=>dataHome({SUPPORT_HOME:'here'},false),/full path/)
})
test('a recovery code lets the only owner back in, once, and nobody without it',async t=>{
  const store=openStore(), url=await listen(t,store)
  const [owner,desk,helper,stranger]=Array.from({length:4},()=>client(url)), next='a new battery staple'
  await owner({action:'setup',login:'Olive',password})
  await owner({action:'invite',login:'helper',password,role:'agent'})
  await helper({action:'login',login:'helper',password})
  await helper({action:'recovery',current:password},403)
  await stranger({action:'recovery',current:password},401)
  // A screen left open is not enough to make a code.
  await owner({action:'recovery'},400)
  await owner({action:'recovery',current:'a wrong password'},401)
  assert.equal((await owner()).recovery,null)
  const first=(await owner({action:'recovery',current:password})).reply.code
  const code=(await owner({action:'recovery',current:password})).reply.code
  assert.match(code,/^([0-9a-f]{4}-){4}[0-9a-f]{4}$/)
  assert.ok(Date.parse((await owner()).recovery))
  assert.equal((await helper()).recovery??null,null)
  assert.ok(!JSON.stringify([await owner(),await owner(null,200,'/api/activity'),store.db.prepare('SELECT * FROM recovery').all()]).includes(code))
  for(const x of [{code:first},{code:''},{},{code,login:'helper'},{code,login:'nobody'}]) await stranger({action:'recover',login:'olive',password:next,...x},401)
  await stranger({action:'recover',login:'olive',code,password:'short'},400)
  assert.equal((await stranger()).user,null)
  await desk({action:'recover',login:'OLIVE',code:' '+code.toUpperCase().replaceAll('-',' '),password:next})
  assert.equal((await desk()).user.role,'owner')
  assert.equal((await desk()).recovery,null)
  assert.equal((await owner()).user,null,'the old sign-in has ended')
  await stranger({action:'login',login:'olive',password},401)
  await stranger({action:'recover',login:'olive',code,password:'yet another password'},401)
  assert.equal((await stranger({action:'login',login:'olive',password:next})).state.user.login,'olive')
})
test('turning an owner off cancels their recovery code',async t=>{
  const url=await listen(t,openStore()), [owner,second,stranger]=Array.from({length:3},()=>client(url))
  await owner({action:'setup',login:'olive',password})
  await owner({action:'invite',login:'second',password,role:'owner'})
  await second({action:'login',login:'second',password})
  const code=(await second({action:'recovery',current:password})).reply.code
  await owner({action:'toggle',login:'second',active:false})
  await stranger({action:'recover',login:'second',code,password},401)
  await owner({action:'toggle',login:'second',active:true})
  await stranger({action:'recover',login:'second',code,password},401)
})
