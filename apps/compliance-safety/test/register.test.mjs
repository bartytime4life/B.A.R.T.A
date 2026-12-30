import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore,Invalid} from '../store.mjs'
import {serve} from '../server.mjs'
import {seed} from '../demo.mjs'
import {localDay,shift} from '../public/domain.js'

const entry={action:'create',version:0,kind:'Inspection',priority:'High',area:'Dock',
  owner:'Pat',title:'Private inspection',description:'Internal notes',repeat:7,
  occurred:'2024-02-29',due:'2024-03-05'}
const id='CS-0001'
function memory(t,env) {
  const s=openStore(':memory:',env)
  t.after(s.close)
  return s
}
async function listen(t,server){
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(()=>server.close())
  return 'http://127.0.0.1:'+server.address().port
}
test('invalid fields and dates leave no partial data',async t=>{
  const s=memory(t)
  for(const bad of [{due:'2025-02-29'},{title:' '},{owner:null},{kind:'Incident'},
    {occurred:shift(localDay(),1)},{priority:'Unknown'},{repeat:-1}])
    await assert.rejects(s.write({...entry,...bad}),Invalid)
  assert.equal(s.read().version,0)
})
test('closure needs evidence, locks history and creates one linked review',async t=>{
  const s=memory(t)
  await s.write(entry)
  await assert.rejects(s.write(entry),{status:409})
  await s.write({version:1,id,action:'start',note:'Assigned'})
  await s.write({version:2,id,action:'revise',owner:'Jo',due:'2025-01-01',note:'Shift change'})
  await assert.rejects(s.write({version:3,id,action:'close',note:' '}),Invalid)
  await s.write({version:3,id,action:'close',note:'Filed'})
  await assert.rejects(s.write({version:4,id,action:'close',note:'Again'}),Invalid)
  const {rows,events}=s.read()
  assert.equal(rows.length,2)
  assert.equal(rows[0].next,rows[1].id)
  assert.equal(rows[1].owner,'Jo')
  assert.equal(rows[1].previous,id)
  assert.equal(rows[1].due,shift(rows[0].closed,7))
  assert.equal(events[0].note,'Filed')
})
test('file data survives restart and demo stays isolated',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cs-test-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const file=join(dir,'test.sqlite')
  const first=openStore(file)
  await first.write(entry)
  first.close()
  await seed(memory(t))
  const second=openStore(file)
  try {assert.equal(second.read().rows.length,1);assert.equal(second.read().rows[0].title,entry.title)}
  finally {second.close()}
})
test('local API checks origin, rejects stale updates and serves demo',async t=>{
  const url=await listen(t,serve(memory(t),true))
  const post=origin=>fetch(url+'/api',{method:'POST',body:JSON.stringify(entry),
    headers:{origin,'content-type':'application/json'}})
  assert.equal((await post('https://example.org')).status,403)
  assert.equal((await post(url)).status,200)
  assert.equal((await post(url)).status,409)
  assert.equal((await (await fetch(url+'/api')).json()).demo,true)
})
test('Workflow checks site, sends minimal record once and logs out',async t=>{
  let site='other',logouts=0
  const tasks=[]
  const url=await listen(t,createServer(async(req,res)=>{
    let body=''
    for await(const chunk of req) body+=chunk
    if(req.url==='/api/login') res.setHeader('set-cookie','session=demo; HttpOnly')
    if(req.url==='/api/logout') logouts++
    if(req.url==='/api/tasks') tasks.push(JSON.parse(body))
    res.end(JSON.stringify({site:{site},demo:false,id:123}))
  }))
  const s=memory(t,{WF_URL:url,WF_LOGIN:'tester',WF_PASSWORD:'fixture',WF_SITE:'plant'})
  await s.write(entry)
  const send={version:1,id,action:'handoff'}
  await assert.rejects(s.write(send),{status:502})
  assert.equal(tasks.length,0)
  site='plant'
  await s.write(send)
  await assert.rejects(s.write({...send,version:2}),Invalid)
  assert.equal(tasks.length,1)
  assert.equal(tasks[0].ref,id)
  assert.equal(tasks[0].urgent,true)
  assert.doesNotMatch(JSON.stringify(tasks),/Private inspection|Internal notes|Pat|Dock/)
  assert.equal(logouts,2)
  assert.equal(s.read().rows[0].task,123)
})

// Browsers request an icon automatically; absence must not create a console error.
test('browser icon request has no error or response body',async t=>{
  const store=memory(t)
  const url=await listen(t,serve(store,true))
  const response=await fetch(url+'/favicon.ico')
  assert.equal(response.status,204)
  assert.equal(await response.text(),'')
})

test('the practice copy starts empty, takes a long list and gives it back',async t=>{
  const s=memory(t), url=await listen(t,serve(s,true,null,true))
  const state=async()=>(await fetch(url+'/api')).json()
  const post=async p=>fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify({...p,version:(await state()).version})})
  assert.deepEqual([(await state()).practice,(await state()).rows.length],[true,0])
  assert.equal((await fetch(url+'/switching.js')).status,200)
  const records=Array.from({length:300},(_,i)=>({kind:'Obligation',title:'Made-up duty '+i,area:'Dock',owner:'Pat',priority:'Low',due:'2027-01-31',ref:'',description:'x'.repeat(100),months:1,repeat:0}))
  assert.equal((await post({action:'switchImport',source:'Spreadsheets',records})).status,200)
  assert.equal((await state()).rows.length,300)
  assert.equal((await post({action:'switchUndo',number:2})).status,400)
  assert.equal((await post({action:'switchUndo',number:1})).status,200)
  const after=await state()
  assert.deepEqual([after.rows.length,after.events.length,after.events[0].label],[0,1,'Import undone'])
})
test('a long list from someone who is not signed in is refused',async t=>{
  const s=memory(t), url=await listen(t,serve(s,false))
  const reply=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify({x:'y'.repeat(20000)})})
  assert.equal(reply.status,413)
})
