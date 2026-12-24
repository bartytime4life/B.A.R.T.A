import test from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {types,programs} from '../public/programs.js'

test('every program is complete and belongs to a known business type',()=>{
  assert.equal(new Set(programs.map(p=>p.name.toLowerCase())).size,programs.length)
  for(const p of programs) {
    assert.ok(!p.types || p.types.length && p.types.every(t=>types.includes(t)),p.name)
    assert.ok(['Federal rule','State or local rule','Good practice'].includes(p.basis),p.name)
    assert.ok(p.who && p.rule && p.check,p.name)
    assert.equal(p.lessons.length,3,p.name)
    assert.equal(p.quiz.length,3,p.name)
    assert.ok([...p.lessons,...p.quiz].every(pair=>pair.length===2 && pair.every(Boolean)),p.name)
    if(p.url) assert.equal(new URL(p.url).protocol,'https:',p.name)
  }
  for(const type of types) assert.ok(programs.filter(p=>p.types?.includes(type)).length>=5,type)
})
test('every program can be added as a course',t=>{
  const db=openStore()
  t.after(()=>db.close())
  programs.forEach(({name,hours,days},version)=>db.write({action:'course',version,name,hours,days}))
  assert.equal(db.read().courses.length,programs.length)
})
test('the server delivers the library to the page',async t=>{
  const db=openStore(),server=serve(db,true)
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  t.after(()=>{server.close();db.close()})
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/programs.js')
  assert.equal(response.status,200)
  assert.match(response.headers.get('content-type'),/javascript/)
})
