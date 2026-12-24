import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore,Invalid} from '../store.mjs'
import {localDay,shift} from '../public/domain.js'
import {addMonths,localTime,logFor,notices,recordable,severeStatus,summaryFor,trainingStatus,unchecked} from '../public/rules.js'
import {injuries,training} from '../public/pages.js'

const today=localDay()
const ago=n=>shift(today,-n)
const injury={action:'case',id:'CS-0001',hurt:'yes',type:'injury',person:'EMP-0001',date:ago(3),time:'10:00',
  work_related:'yes',new_case:'yes',outcome:'medical',log_text:'Cut palm'}
async function open(t) {
  const s=openStore(':memory:')
  t.after(()=>s.close())
  const run=p=>s.write({...p,version:s.read().version})
  return {s,run,row:id=>s.read().rows.find(r=>r.id===id)}
}
const record=(kind,more={})=>({action:'create',kind,priority:'High',area:'Dock',owner:'Pat',title:kind,description:'Notes',
  repeat:0,occurred:ago(3),due:today,...more})
async function withInjury(t) {
  const all=await open(t)
  await all.run(record('Incident'))
  await all.run({action:'person',name:'Dana <b>',job:'Welder',department:'Paint'})
  await all.run(injury)
  return all
}

test('an existing register gains the new parts and an older version cannot drop them',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cs-upgrade-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
  const file=join(dir,'safety.sqlite')
  // What version 0.1 left on disk.
  const old=new DatabaseSync(file)
  const row={kind:'Incident',title:'Spill',area:'Dock',description:'Old',ref:'',owner:'Pat',due:today,occurred:ago(9),priority:'Low',
    repeat:0,previous:null,id:'CS-0001',request:'r',status:'Closed',closed:ago(8)}
  const events=[{id:'CS-0001',label:'Closed',note:'Done',at:new Date().toISOString()}]
  old.exec('CREATE TABLE register (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL)')
  old.prepare('INSERT INTO register VALUES(1,4,?)').run(JSON.stringify({rows:[row],events}))
  old.close()
  const first=openStore(file)
  const state=first.read()
  assert.deepEqual([state.version,state.rows,state.events],[4,[row],events])
  assert.equal(unchecked(state.rows).length,1)
  await first.write({action:'person',version:4,name:'Dana',job:'Welder',department:'Paint'})
  // Injury details can still be added to an incident that was closed before the upgrade.
  await first.write({...injury,version:5})
  first.close()
  const back=new DatabaseSync(file)
  const {rows,events:log}=JSON.parse(back.prepare('SELECT data FROM register').get().data)
  back.prepare('UPDATE register SET version=version+1,data=?').run(JSON.stringify({rows,events:log}))
  back.close()
  const again=openStore(file)
  const last=again.read()
  again.close()
  assert.equal(last.library.people[0].name,'Dana')
  assert.equal(recordable(last.rows[0]),true)
})
test('injury answers must agree with each other and leave nothing half saved',async t=>{
  const {s,run,row}=await withInjury(t)
  const before=s.read()
  for(const bad of [{hurt:''},{person:''},{person:'EMP-0009'},{outcome:'away'},{days_away:'2'},{days_restricted:'1'},{type:'illness'},
    {log_text:' '},{date:shift(today,1)},{time:'25:00'},{days_away:'-1'},{work_related:undefined},{outcome:'toString'}])
    await assert.rejects(run({...injury,...bad}),Invalid,JSON.stringify(bad))
  assert.deepEqual(s.read(),before)
  await assert.rejects(run({action:'case',id:'CS-0001',hurt:'no'}),Invalid)
  await run({action:'case',id:'CS-0001',hurt:'no',reason:'Wrong record'})
  assert.deepEqual(row('CS-0001').case,{hurt:false})
  await run(record('Hazard'))
  await assert.rejects(run({...injury,id:'CS-0002'}),Invalid)
})
test('the activity log leaves injury details out',async t=>{
  const {s,run}=await withInjury(t)
  await run({...injury,private:'yes',cause:'Secret cause'})
  const text=JSON.stringify(s.read().events.filter(e=>e.id==='CS-0001'))
  assert.doesNotMatch(text,/Cut palm|Dana|Secret cause/)
  const [line]=logFor(ago(3).slice(0,4),s.read().rows,s.read().library.people)
  assert.equal(line.name,'Privacy case')
})
test('log columns, the 180-day cap and rates follow the rule',()=>{
  const make=(id,more)=>({id,area:'Dock',case:{hurt:true,date:'2026-03-0'+id,person:'P',work_related:true,new_case:true,outcome:'medical',
    category:'injury',days_away:0,days_restricted:0,private:false,log_text:'x',severe:[],...more}})
  const rows=[make(1,{outcome:'away',days_away:170,days_restricted:40}),make(2,{outcome:'restricted',days_restricted:5}),make(3),
    make(4,{outcome:'death',days_away:3}),make(5,{outcome:'first_aid'}),make(6,{work_related:false}),make(7,{new_case:false}),{id:'8',case:{hurt:false}},{id:'9'}]
  const log=logFor('2026',rows,[{id:'P',name:'Dana',job:'Welder'}])
  assert.deepEqual(log.map(r=>r.column),['H','I','J','G'])
  const sum=summaryFor(log,{hours:40000})
  assert.deepEqual([sum.K,sum.L,sum.rate,sum.dart,sum.M[0]],[173,15,20,10,4])
  assert.equal(summaryFor(log).rate,null)
})
test('OSHA report times run from learning of the event',()=>{
  const entry={date:'2026-06-01',time:'08:00'}
  const status=(kind,happened,learned,now,e=entry)=>severeStatus(e,{kind,happened,learned},new Date(now))
  assert.deepEqual(status('death','2026-06-20T08:00','2026-06-20T09:00','2026-06-20T16:59'),{state:'open',due:'2026-06-20T17:00'})
  assert.equal(status('death','2026-06-20T08:00','2026-06-20T09:00','2026-06-20T17:01').state,'late')
  assert.equal(status('death','2026-07-01T08:01','2026-07-01T09:00','2026-07-01T09:00').state,'outside')
  assert.equal(status('hospital','2026-06-02T08:00','2026-06-03T09:00','2026-06-04T08:59').state,'open')
  assert.equal(status('hospital','2026-06-02T08:01','2026-06-03T09:00','2026-06-03T09:00').state,'outside')
  assert.equal(status('hospital','2026-06-02T20:00','2026-06-02T21:00','2026-06-02T22:00',{date:'2026-06-01',time:''}).state,'open')
})
test('an open OSHA report or action keeps the incident open',async t=>{
  const {s,run,row}=await withInjury(t)
  const close={action:'close',id:'CS-0001',note:'Filed'}
  const learned=localTime(new Date(Date.now()-60000))
  await run({...injury,date:learned.slice(0,10),time:''})
  await run({action:'severe',id:'CS-0001',severe:'hospital',happened:learned,learned})
  assert.match(notices(s.read())[0].text,/Report to OSHA: in-patient hospitalization on CS-0001/)
  await assert.rejects(run(close),/OSHA report/)
  await assert.rejects(run({action:'case',id:'CS-0001',hurt:'no',reason:'x'}),Invalid)
  await run({action:'told',id:'CS-0001',severe:'hospital',answer:'yes',reported:localTime(),reference:'Area office'})
  await assert.rejects(run(record('Action',{source:'CS-0099'})),Invalid)
  await run(record('Action',{source:'CS-0001'}))
  await assert.rejects(run(close),/CS-0002/)
  await run({...close,id:'CS-0002'})
  await run(close)
  assert.equal(row('CS-0001').status,'Closed')
  await run({action:'severe',id:'CS-0001',severe:'death',happened:localTime(),learned:localTime()})
  assert.equal(row('CS-0001').case.outcome,'death')
  await assert.rejects(run({...injury,date:learned.slice(0,10),time:''}),/death/)
})
test('training expires, follows departments and forgets removed records',async t=>{
  assert.equal(addMonths('2024-02-29',12),'2025-02-28')
  assert.equal(addMonths('2026-01-31',1),'2026-02-28')
  const {s,run}=await open(t)
  await run({action:'person',name:'Dana',job:'Welder',department:'paint'})
  await run({action:'course',name:'Masks',months:'12',departments:'Paint, Office, Paint'})
  await run({action:'course',name:'Forklift',months:'36',departments:'Warehouse'})
  const {people:[person],courses:[masks,lift]}=s.read().library
  assert.deepEqual(masks.departments,['Paint','Office'])
  const at=day=>trainingStatus(person,masks,s.read().library.certificates,day).state
  assert.equal(at(today),'missing')
  assert.equal(trainingStatus(person,lift,[],today).state,'none')
  await assert.rejects(run({action:'certificate',course:masks.id,date:today,trainer:'Lee',people:[]}),Invalid)
  await run({action:'certificate',course:masks.id,date:today,trainer:'Lee',people:[person.id,person.id]})
  assert.equal(s.read().library.certificates.length,1)
  const end=addMonths(today,12)
  assert.deepEqual([at(today),at(shift(end,-30)),at(end),at(shift(end,1))],['current','expiring','expiring','expired'])
  await run({action:'void',id:'CERT-0001',note:'Wrong person'})
  assert.equal(at(today),'missing')
  await run({action:'archive',id:person.id})
  assert.deepEqual(notices(s.read()),[])
})
test('chemicals need a data sheet and pages escape what people type',async t=>{
  const {s,run}=await withInjury(t)
  const chemical={action:'chemical',name:'Thinner',maker:'Blue',place:'Cabinet',signal:'danger'}
  await assert.rejects(run({...chemical,signal:'loud'}),Invalid)
  await run(chemical)
  assert.ok(notices(s.read()).some(n=>/1 chemical has no safety data sheet/.test(n.text)))
  await run({...chemical,id:'CHEM-0001',sheet:'Binder 1'})
  assert.ok(!notices(s.read()).some(n=>n.page==='chemicals'))
  await run({action:'course',name:'<img src=x>',months:0,departments:''})
  await run({action:'year',year:ago(3).slice(0,4),employees:'20',hours:'40000'})
  for(const html of [training(s.read()),injuries(s.read(),ago(3).slice(0,4))]) assert.doesNotMatch(html,/<img|Dana <b>/)
})
