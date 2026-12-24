import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {workflow} from '../workflow.mjs'
import {earned,localDay,peopleFrom,qualified,shift,status,csv} from '../public/domain.js'

const today=localDay()
function open(t) {
  const store=openStore()
  t.after(()=>store.close())
  const write=(action,data)=>store.write({action,version:store.read().version,...data},'boss')
  const assignment=id=>store.read().assignments.find(a=>a.id===id)
  write('person',{name:'Jess',role:'Technician',goal:10})
  write('course',{name:'Isolation',hours:2,days:365})
  return {store,write,assignment}
}
const passed={outcome:'Passed',hours:2,instructor:'Ali',evidence:'ABC'}

test('voiding a pass removes its hours and brings back the earlier deadline',t=>{
  const {store,write,assignment}=open(t)
  const first=shift(today,-400),second=shift(today,-30)
  write('assign',{person:1,course:1,due:shift(today,-390)})
  write('record',{assignment:1,day:first,...passed})
  write('record',{assignment:1,day:second,...passed})
  assert.equal(qualified(assignment(1),today),true)
  assert.throws(()=>write('void',{id:2}),/reason/)
  write('void',{id:2,reason:'Wrong learner'})
  assert.equal(assignment(1).passed,first)
  assert.equal(assignment(1).due,shift(first,365))
  assert.equal(qualified(assignment(1),today),false)
  assert.throws(()=>write('void',{id:2,reason:'Again'}),/not been voided/)
  // A corrected entry can use the same day or an earlier one.
  write('record',{assignment:1,day:shift(second,-1),...passed})
  write('void',{id:3,reason:'Typo'})
  write('void',{id:1,reason:'Not theirs'})
  assert.equal(assignment(1).passed,null)
  assert.equal(assignment(1).due,shift(today,-390))
  const {records,changes}=store.read()
  assert.equal(records.length,3,'voided entries stay in history')
  for(const y of [first,second].map(d=>d.slice(0,4))) assert.equal(earned(records,1,y),0)
  assert.equal(changes.length,3)
  assert.equal(changes[0].actor,'boss')
  assert.match(changes[0].detail,/Not theirs/)
})
test('voiding a retry or an older pass keeps the current deadline',t=>{
  const {write,assignment}=open(t)
  write('assign',{person:1,course:1,due:today})
  write('record',{assignment:1,day:shift(today,-9),...passed})
  write('record',{assignment:1,day:shift(today,-5),...passed})
  write('record',{assignment:1,day:today,...passed,outcome:'Needs retry'})
  const before=assignment(1)
  write('void',{id:3,reason:'Mistake'})
  write('void',{id:1,reason:'Duplicate'})
  assert.deepEqual(assignment(1),before)
})
test('records from an earlier release can be voided without a stored first deadline',t=>{
  const {store,write,assignment}=open(t)
  write('assign',{person:1,course:1,due:shift(today,5)})
  write('record',{assignment:1,day:shift(today,-1),...passed})
  store.db.exec('DELETE FROM plan')
  write('void',{id:1,reason:'Mistake'})
  assert.equal(assignment(1).due,shift(today,-1))
})
test('deadlines move and assignments end and reopen with a reason',t=>{
  const {store,write,assignment}=open(t)
  write('assign',{person:1,course:1,due:today})
  assert.throws(()=>write('change',{assignment:1,due:today,reason:'Same'}),/different/)
  write('change',{assignment:1,due:shift(today,60),reason:'On leave'})
  assert.equal(status(assignment(1),today),'Assigned')
  write('end',{assignment:1,reason:'Moved to the office'})
  assert.equal(status(assignment(1),today),'Ended')
  assert.throws(()=>write('record',{assignment:1,day:today,...passed}),/ended/)
  assert.throws(()=>write('end',{assignment:1,reason:'Twice'}),/already/)
  write('assign',{person:1,course:1,due:shift(today,3)})
  assert.equal(status(assignment(1),today),'Due soon')
  assert.equal(store.read().assignments.length,1)
  assert.throws(()=>write('assign',{person:1,course:1,due:today}),/already exists/)
})
test('edits keep past results and archiving pauses deadlines',t=>{
  const {store,write,assignment}=open(t)
  write('assign',{person:1,course:1,due:today})
  write('record',{assignment:1,day:today,...passed})
  write('person',{id:'1',name:'Jess Lee',role:'Lead',goal:4})
  write('course',{id:'1',name:'Lockout',hours:3,days:30})
  assert.equal(store.read().people[0].name,'Jess Lee')
  assert.equal(assignment(1).due,shift(today,365))
  assert.equal(earned(store.read().records,1,today.slice(0,4)),2)
  assert.throws(()=>write('person',{id:9,name:'No',role:'No',goal:0}),/existing/)
  write('archive',{kind:'person',id:1})
  assert.equal(status(assignment(1),today),'Ended')
  assert.equal(store.read().people[0].archived,1)
  assert.throws(()=>write('assign',{person:1,course:1,due:today}),/Restore/)
  assert.throws(()=>write('archive',{kind:'people; DROP',id:1}),/Choose/)
  write('restore',{kind:'person',id:1})
  assert.equal(status(assignment(1),today),'Current')
})
test('role requirements cover current staff, new hires and role changes once',t=>{
  const {store,write}=open(t)
  const courses=id=>store.read().assignments.filter(a=>a.person===id && !a.ended).map(a=>[a.course,a.due])
  write('course',{name:'Orientation',hours:1,days:0})
  write('require',{role:'TECHNICIAN',course:1,days:14})
  write('require',{role:'Everyone',course:2,days:7})
  assert.deepEqual(courses(1),[[2,shift(today,7)],[1,shift(today,14)]])
  write('person',{name:'New',role:'Buyer',goal:0})
  assert.deepEqual(courses(2),[[2,shift(today,7)]])
  write('person',{id:2,name:'New',role:'technician',goal:0})
  assert.equal(courses(2).length,2)
  // The shortest time applies when two rules name the same course.
  write('require',{role:'Everyone',course:1,days:3})
  write('person',{name:'Third',role:'Technician',goal:0})
  assert.deepEqual(courses(3),[[1,shift(today,3)],[2,shift(today,7)]])
  // An exemption is not undone by the next save.
  const exempt=store.read().assignments.find(a=>a.person===3 && a.course===1)
  write('end',{assignment:exempt.id,reason:'Holds an outside licence'})
  write('person',{name:'Fourth',role:'Driver',goal:0})
  assert.equal(courses(3).length,1)
  write('require',{role:'everyone',course:1,days:9})
  assert.equal(store.read().requirements.length,3,'the same rule is updated')
  write('unrequire',{id:store.read().requirements.find(r=>r.course===2).id})
  write('person',{name:'Fifth',role:'Driver',goal:0})
  assert.deepEqual(courses(5),[[1,shift(today,9)]])
})
test('a class records everyone or no one',t=>{
  const {store,write}=open(t)
  write('person',{name:'Kim',role:'Buyer',goal:0})
  write('assign',{person:1,course:1,due:today})
  const session={course:1,day:today,hours:2,instructor:'Ali',evidence:'Sheet 4'}
  assert.throws(()=>write('class',{...session,people:['1','99']}))
  assert.equal(store.read().records.length,0)
  write('class',{...session,people:['1','2','2']})
  assert.deepEqual(store.read().assignments.map(a=>a.passed),[today,today])
  assert.equal(store.read().records.length,2)
  assert.throws(()=>write('class',{...session,people:['2']}),/already exists.*Kim/)
})
test('people import from a spreadsheet and from the app export',t=>{
  const {store,write}=open(t)
  assert.deepEqual(peopleFrom('\uFEFFName,Role,Company,Goal\r\n"Lee, Ann","The ""A"" team",,8\r\n\r\nBo,Buyer,Flint'),
    [{name:'Lee, Ann',role:'The "A" team',company:'',goal:'8'},{name:'Bo',role:'Buyer',company:'Flint',goal:0}])
  const text=csv([['ID','Name','Role','Contractor','Annual goal'],[1,'Jess','Technician','',10],[2,'=Odd','Buyer','',0]])
  write('import',{text})
  assert.deepEqual(store.read().people.map(p=>p.name),['=Odd','Jess'])
  assert.throws(()=>write('import',{text:'Person,Job\nA,B'}),/heading row/)
  assert.throws(()=>write('import',{text:'Name,Role\n"A,B'}),/quotation/)
  assert.throws(()=>write('import',{text:'Name,Role\nGood,Buyer\nBad,'}),/Person 2/)
  assert.equal(store.read().people.length,2)
})
test('only managers correct records',async t=>{
  const {store}=open(t)
  const server=serve(store,false)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port,password=randomUUID()
  const call=async(body,cookie='')=>{
    const res=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(body)})
    return {status:res.status,cookie:res.headers.get('set-cookie')?.split(';')[0]}
  }
  const boss=(await call({action:'setup',login:'boss',password})).cookie
  await call({action:'invite',login:'member',password,role:'member'},boss)
  const member=(await call({action:'login',login:'member',password})).cookie
  const save=(action,data,cookie)=>call({action,version:store.read().version,...data},cookie)
  const archive={kind:'person',id:1}
  assert.equal((await save('archive',archive,member)).status,403)
  assert.equal((await save('person',{id:1,name:'Jess',role:'Lead',goal:0},member)).status,200)
  assert.equal((await save('archive',archive,boss)).status,200)
})

const sibling=new URL('../../Workflow/server.mjs',import.meta.url)
test('Workflow tasks follow corrections',{skip:!existsSync(sibling)},async t=>{
  const {buildServer}=await import(sibling)
  const root=mkdtempSync(join(tmpdir(),'training-changes-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  writeFileSync(join(root,'site.json'),JSON.stringify({spec:'0.2.0',site:'test',name:'Test',currency:'USD',time_zone:'UTC',level:1,suite:null,
    dropbox:{intake:false,exports:false,backup:false,bridge:false}}))
  const wf=buildServer({root,links:{}})
  await new Promise(resolve=>wf.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>wf.close(resolve)))
  const url='http://127.0.0.1:'+wf.address().port,password=randomUUID()
  let cookie=''
  const api=async(path,body)=>{
    const res=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{origin:url,'content-type':'application/json',cookie},body:JSON.stringify(body)})
    assert.equal(res.status,200)
    cookie=res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return res.json()
  }
  await api('setup',{login:'admin',password})
  await api('team',{login:'training',role:'member',password})
  const {store,write}=open(t)
  const bridge=workflow(store.db,{url,site:'test',login:'training',password,duty:'site_admin'})
  // Returns the due dates of open tasks after delivery.
  const board=async()=>{
    await bridge.sync()
    assert.deepEqual([bridge.summary().issue,bridge.summary().pending],['',0])
    return (await api('state')).tasks.filter(t=>t.source==='manual' && t.state==='open').map(t=>t.due)
  }
  write('assign',{person:1,course:1,due:today})
  assert.deepEqual(await board(),[today])
  write('change',{assignment:1,due:shift(today,4),reason:'Leave'})
  assert.deepEqual(await board(),[shift(today,4)])
  write('record',{assignment:1,day:today,...passed})
  assert.deepEqual(await board(),[])
  write('void',{id:1,reason:'Wrong person'})
  assert.deepEqual(await board(),[shift(today,4)])
  write('end',{assignment:1,reason:'Exempt'})
  assert.deepEqual(await board(),[])
  assert.deepEqual(bridge.summary().tasks,[])
  write('change',{assignment:1,due:shift(today,8),reason:'Needed again'})
  assert.deepEqual(await board(),[shift(today,8)])
  write('archive',{kind:'person',id:1})
  assert.deepEqual(await board(),[])
  write('restore',{kind:'person',id:1})
  assert.deepEqual(await board(),[shift(today,8)])
})
