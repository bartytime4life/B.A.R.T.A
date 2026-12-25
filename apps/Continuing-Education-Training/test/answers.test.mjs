import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {localDay,shift} from '../public/domain.js'
import {programs} from '../public/programs.js'

const password=randomUUID(),own=randomUUID(),today=localDay()
const [lesson]=programs,answers=['By phone','Stop and ask','At the gate']
const result={day:today,hours:2,instructor:'Jo',evidence:'Answers #1'}
function setup(t){
  const store=openStore()
  const add=(action,data)=>store.write({action,version:store.read().version,...data},'boss')
  for(const name of ['Dana','Sam']) add('person',{name,role:'Tech',goal:0})
  add('course',{name:lesson.name.toUpperCase(),days:365,hours:2})
  add('course',{name:'Our own course',days:0,hours:1})
  for(const [person,course] of [[1,1],[1,2],[2,1]]) add('assign',{person,course,due:shift(today,5)})
  return {store,add}
}

test('answers wait for a person, and only a recorded pass gives credit',t=>{
  const {store,add}=setup(t)
  t.after(()=>store.close())
  const {version}=store.read()
  for(const [who,x] of [[2,{assignment:1,answers}],[1,{assignment:2,answers}],[1,{assignment:1,answers:answers.slice(1)}],
    [1,{assignment:1,answers:['a',' ','c']}],[1,{assignment:1,answers:['a','b','c'.repeat(1001)]}],[1,{assignment:1}],[1,{assignment:9,answers}]])
    assert.throws(()=>store.answer(who,x),/Choose|no lesson|every question|Check answer|valid number/)
  store.answer(1,{assignment:1,answers})
  assert.throws(()=>store.answer(1,{assignment:1,answers}),/already waiting/)
  let state=store.read()
  assert.equal(state.version,version,'someone who is saving a record is not interrupted')
  assert.deepEqual([state.records.length,state.assignments.find(a=>a.id===1).passed],[0,null])
  assert.deepEqual(state.answers[0].work[0],[lesson.quiz[0][0],'By phone',lesson.quiz[0][1]])
  assert.equal(store.readPerson(2).answers.length,0)
  assert.equal(store.readPerson(1).answers[0].work[0].length,2,'no model answer before a pass')

  add('review',{id:1,outcome:'Needs retry',note:'Read part 2 again.',...result})
  assert.throws(()=>add('review',{id:1,outcome:'Passed',...result}),/already reviewed/)
  const mine=store.readPerson(1).answers[0]
  assert.deepEqual([mine.outcome,mine.note,mine.reviewer,mine.work[0].length],['Needs retry','Read part 2 again.',undefined,2])

  store.answer(1,{assignment:1,answers})
  assert.throws(()=>add('review',{id:2,outcome:'Passed',...result,instructor:''}),/instructor/)
  assert.equal(store.read().answers[0].outcome,null,'a refused save leaves the answers waiting')
  add('review',{id:2,outcome:'Passed',...result})
  state=store.read()
  assert.equal(state.assignments.find(a=>a.id===1).passed,today)
  assert.deepEqual([state.answers[0].outcome,state.answers[0].reviewer],['Passed','boss'])
  assert.equal(store.readPerson(1).answers[0].work[0].length,3)
  assert.throws(()=>store.answer(1,{assignment:1,answers}),/not due yet/)
})

test('a pass recorded another way clears the waiting answers, and ended courses take none',t=>{
  const {store,add}=setup(t)
  t.after(()=>store.close())
  store.answer(1,{assignment:1,answers})
  store.answer(2,{assignment:3,answers})
  add('record',{assignment:1,outcome:'Needs retry',...result})
  assert.equal(store.read().answers.find(a=>a.id===1).outcome,null,'nobody has read them')
  add('record',{assignment:1,outcome:'Passed',...result})
  add('class',{course:1,people:[2],...result})
  assert.deepEqual(store.read().answers.map(a=>a.outcome),['Passed','Passed'])
  add('end',{assignment:2,reason:'Moved'})
  assert.throws(()=>store.answer(1,{assignment:2,answers}),/open courses/)
})

test('only the learner can answer, and learners cannot review',async t=>{
  const {store}=setup(t),server=serve(store,false)
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  t.after(async()=>{await new Promise(done=>server.close(done));store.close()})
  const url='http://127.0.0.1:'+server.address().port
  const client=()=>{
    let cookie=''
    return async(data,status=200)=>{
      const res=await fetch(url+'/api',{method:'POST',headers:{origin:url,'content-type':'application/json',cookie},body:JSON.stringify(data)})
      cookie=res.headers.get('set-cookie')?.split(';')[0]??cookie
      const json=await res.json()
      assert.equal(res.status,status,json.error)
      return json
    }
  }
  const boss=client(),dana=client(),reader=client()
  await boss({action:'setup',login:'boss',password})
  await boss({action:'invite',login:'dana',password,role:'learner',person:1})
  await boss({action:'invite',login:'reader',password,role:'viewer'})
  await dana({action:'answer',assignment:1,answers},401)
  await dana({action:'login',login:'dana',password})
  await dana({action:'answer',assignment:1,answers},403)
  await dana({action:'password',current:password,password:own})
  await dana({action:'login',login:'dana',password:own})
  await dana({action:'answer',assignment:3,answers},400)
  const state=await dana({action:'answer',assignment:1,answers})
  assert.equal(state.answers.length,1)
  assert.equal(state.people.length,1)
  const {version}=store.read(),review={action:'review',id:1,outcome:'Passed',...result,version}
  await dana(review,403)
  await reader({action:'login',login:'reader',password})
  await reader(review,403)
  await boss({action:'answer',assignment:1,answers},403)
  assert.equal((await boss(review)).answers[0].outcome,'Passed')
})
