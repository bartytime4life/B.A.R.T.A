import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openStore} from '../store.mjs'

test('drafts stay scoped, catch up after an outage and respect deletions',async t=>{
  const root=mkdtempSync(join(tmpdir(),'suite-drafts-'))
  const previous=process.env.USERPROFILE
  process.env.USERPROFILE=root
  t.after(()=>{
    if(previous===undefined) delete process.env.USERPROFILE
    else process.env.USERPROFILE=previous
    rmSync(root,{recursive:true,force:true})
  })
  const {serve}=await import('../server.mjs')
  const store=openStore(':memory:')
  const server=serve(store,false)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    store.close()
  })
  const origin='http://127.0.0.1:'+server.address().port
  const headers={origin,'content-type':'application/json','x-suite-drafts':'1'}
  const joined=await fetch(origin+'/api',{method:'POST',headers,
    body:JSON.stringify({action:'setup',login:'pat',password:'correct horse battery'})})
  const owner=(await joined.json()).drafts
  // The first owner takes over the drafts from before sign-in existed.
  assert.deepEqual(owner,['Compliance & Safety','local',store.workspace])
  assert.equal((await fetch(origin+'/api/suite-drafts',{method:'POST',headers,body:JSON.stringify({owner})})).status,401)
  headers.cookie=joined.headers.get('set-cookie').split(';')[0]
  const call=(body,extra={})=>fetch(origin+'/api/suite-drafts',{
    method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)})
  const version=store.read().version
  assert.equal((await call({owner:[...owner,'wrong']})).status,403)
  assert.equal((await call({owner},{origin:'https://example.org'})).status,403)
  const home=join(root,'Central Storage Backups'),folder=join(root,'Drive'),space='a'.repeat(32)
  mkdirSync(home,{recursive:true})
  writeFileSync(join(home,'draft-sync.json'),JSON.stringify({folder,space}))
  const slot='1-2-3-4',entry={time:100,items:[{label:'name',value:'Draft'}]}
  assert.equal((await (await call({owner,slot,entry})).json()).status,'Google Drive unavailable')
  mkdirSync(folder)
  writeFileSync(join(folder,'workspace.json'),JSON.stringify({space}))
  const recovered=await (await call({owner})).json()
  assert.deepEqual(recovered.entries[slot],{...entry,app:owner[0]})
  const records=join(folder,'records')
  const file=join(records,readdirSync(records)[0])
  assert.deepEqual(JSON.parse(readFileSync(file)),recovered.entries[slot])
  await call({owner,slot,entry:{time:101,deleted:true}})
  await call({owner,slot,entry})
  assert.equal(JSON.parse(readFileSync(file)).deleted,true)
  assert.equal((await (await call({owner})).json()).entries[slot].deleted,true)
  assert.equal(store.read().version,version)
})

test('draft files are the edition this app and its server were written for',()=>{
  // Central has files with the same names for other apps. They load without an
  // error here, but their start() takes other arguments and recovers nothing.
  const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
  assert.match(file('disk-drafts.js'),/function start\(owner, ?rev, ?editor\)/)
  assert.match(file('suite-drafts.cjs'),/function drafts\(req, ?res, ?identity\)/)
})
