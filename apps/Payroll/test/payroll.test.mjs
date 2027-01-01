import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore} from '../lib/store.mjs'
import {exportRun,exportDeposit,exportYear,journal} from '../lib/exports.mjs'
import {seed} from '../lib/demo.mjs'
import {synced,dataHome} from '../lib/home.mjs'
import {snapshot} from '../backup.mjs'
import {parseCsv,csv} from '../public/domain.js'

const base={name:'Test Shop',frequency:'biweekly',weekStart:1,schedule:'monthly',futa:'0.6',suta:'2',sutaBase:'14000',provider:'adp',adpCode:'AB',paychexClient:'C1'}
function shop(settings={}) {
  const store=openStore(':memory:',{today:()=>'2027-03-31'})
  const act=(action,data={},actor='pat')=>{ store.write({action,version:store.read().version,...data},actor); return store.read() }
  act('settings',{...base,...settings},'owner')
  act('employee',{name:'Ann Hourly',number:'11'})
  act('employee',{name:'Sam Salary',number:'22'})
  act('pay',{employee:1,starts:'2027-01-04',kind:'hourly',rate:'20'})
  act('pay',{employee:2,starts:'2027-01-01',kind:'salary',rate:'52000'})
  for(const employee of [1,2]) act('tax',{employee,starts:'2027-01-01',status:'single',stateMethod:'percent',stateName:'KS',statePercent:'5'})
  const start=(x={})=>act('run',{kind:'regular',start:'2027-01-04',end:'2027-01-17',payday:'2027-01-22',...x}).runs[0].id
  const hours=(run,a=40,b=45)=>act('entry',{run,employee:1,weeks:[{start:'2027-01-04',hours:a},{start:'2027-01-11',hours:b}]})
  const finish=run=>{ act('submit',{run}); return act('approve',{run},'boss').runs.find(r=>r.id===run) }
  return {store,act,start,hours,finish}
}

test('a payroll goes from draft to paid, and two people are needed',()=>{
  const {store,act,start,hours,finish}=shop()
  const run=start()
  hours(run)
  assert.throws(()=>act('approve',{run},'boss'),/not waiting/)
  act('submit',{run})
  assert.throws(()=>act('approve',{run},'pat'),/someone else/)
  assert.throws(()=>act('entry',{run,employee:1,weeks:[]}),/Return the payroll/)
  assert.throws(()=>act('paid',{run,day:'2027-01-22',reference:'x'}),/Approve/)
  const done=act('approve',{run},'boss').runs[0]
  assert.equal(done.totals.gross,80*2000+5*3000+200000)
  assert.equal(done.approved,'boss')
  act('paid',{run,day:'2027-01-22',reference:'Checks 1 and 2'})
  // Even a direct write to the file is refused.
  assert.throws(()=>store.db.exec("UPDATE runs SET result='[]'"),/cannot change/)
  assert.throws(()=>store.db.exec("UPDATE runs SET status='draft'"),/cannot reopen/)
  assert.throws(()=>store.db.exec('DELETE FROM runs'),/cannot be deleted/)
  assert.throws(()=>store.db.exec('DELETE FROM activity'),/cannot be deleted/)
  assert.throws(()=>finish(run))
})
test('sole-operator mode is recorded on the payroll',()=>{
  const {act,start,hours}=shop({sole:true})
  const run=start()
  hours(run)
  act('submit',{run})
  const done=act('approve',{run},'pat').runs[0]
  assert.equal(done.sole,1)
  assert.match(exportRun(done,'register',act('settings',{...base,sole:true}).settings).text,/sole-operator mode/)
})
for(const tied of [false,true]) test('whoever changed pay, taxes or deductions can’t approve the first payroll that uses them'+(tied?' (same millisecond)':''),t=>{
  // A fast host can record approval and a deduction change in the same millisecond.
  if(tied) t.mock.timers.enable({apis:['Date'],now:Date.UTC(2027,2,31)})
  const {store,act,start,hours,finish}=shop()
  const period=(n,x={})=>({start:['2027-01-04','2027-01-18','2027-02-01','2027-02-15'][n],end:['2027-01-17','2027-01-31','2027-02-14','2027-02-28'][n],payday:['2027-01-22','2027-02-05','2027-02-19','2027-03-05'][n],...x})
  const approve=(run,actor)=>act('approve',{run},actor).runs.find(r=>r.id===run)
  const submitted=n=>{ const run=start(period(n)); return {run,setters:act('submit',{run}).runs.find(r=>r.id===run).setters} }
  // A raise entered early still counts when it is first used, and only then.
  act('pay',{employee:2,starts:'2027-01-18',kind:'salary',rate:'520000'},'boss')
  const first=start(period(0))
  hours(first)
  finish(first)
  const second=submitted(1)
  assert.deepEqual(second.setters,['boss'])
  assert.throws(()=>approve(second.run,'boss'),e=>e.status===403 && /first time/.test(e.message))
  assert.equal(approve(second.run,'owner').sole,0)
  act('deduction',{employee:2,name:'Dental',kind:'cafeteria',basis:'amount',amount:'10'},'boss')
  const third=submitted(2)
  assert.throws(()=>approve(third.run,'boss'),/first time/)
  approve(third.run,'owner')
  act('endDeduction',{id:1},'boss')
  const fourth=submitted(3)
  assert.deepEqual(fourth.setters,['boss'])
  assert.throws(()=>approve(fourth.run,'boss'),/first time/)
  act('settings',{...base,sole:true},'owner')
  assert.equal(approve(fourth.run,'boss').sole,1)
  assert.equal(store.read().runs.length,4)
})
test('the first payroll needs someone who did not enter the pay',()=>{
  const {act,start}=shop()
  act('pay',{employee:2,starts:'2027-01-01',kind:'salary',rate:'60000'},'boss')
  const run=start()
  act('submit',{run})
  assert.throws(()=>act('approve',{run},'boss'),/first time/)
  assert.equal(act('approve',{run},'owner').runs[0].approved,'owner')
})
test('a change after submitting stops the approval',()=>{
  const {act,start,hours}=shop()
  const run=start()
  hours(run)
  act('submit',{run})
  act('pay',{employee:1,starts:'2027-01-04',kind:'hourly',rate:'25'})
  assert.throws(()=>act('approve',{run},'boss'),/changed after/)
  act('return',{run,note:'New rate'},'boss')
  act('submit',{run})
  assert.equal(act('approve',{run},'boss').runs[0].totals.gross,80*2500+5*3750+200000)
})
test('stale pages, repeated periods and out-of-order paydays are refused',()=>{
  const {store,act,start,hours,finish}=shop()
  assert.throws(()=>store.write({action:'employee',name:'X',version:0}),e=>e.status===409)
  assert.throws(()=>start({start:'2027-01-05',end:'2027-01-18'}),/workweek/)
  assert.throws(()=>start({payday:'2028-01-05'}),/tax tables/)
  const run=start()
  hours(run)
  finish(run)
  assert.throws(()=>start(),/already covers/)
  assert.throws(()=>start({kind:'extra',payday:'2027-01-20'}),/go in order/)
  assert.throws(()=>act('opening',{employee:1,year:'2027',gross:'1'}),/ahead of the first/)
})
test('missing details name the person',()=>{
  const {act,start,hours}=shop()
  act('employee',{name:'New Person'})
  const run=start()
  hours(run)
  assert.throws(()=>act('submit',{run}),/New Person: add pay details/)
  act('pay',{employee:3,starts:'2027-01-04',kind:'salary',rate:'40000'})
  assert.throws(()=>act('submit',{run}),/New Person: Add Form W-4/)
  assert.throws(()=>act('employee',{name:'Copy',number:'11'}),/already used/)
})
test('late hours in an extra payroll earn the overtime they missed',()=>{
  const {act,start,hours,finish}=shop()
  const run=start()
  hours(run,40,38)
  finish(run)
  const extra=start({kind:'extra',payday:'2027-01-25'})
  act('entry',{run:extra,employee:1,weeks:[{start:'2027-01-11',hours:'5'}]})
  assert.equal(finish(extra).totals.gross,2*2000+3*3000)
})
test('a reversal cancels everything and frees the period',()=>{
  const {store,act,start,hours,finish}=shop()
  const run=start()
  hours(run)
  finish(run)
  const id=act('reverse',{run,payday:'2027-01-25',note:'Wrong hours'}).runs[0].id
  assert.throws(()=>act('reverse',{run,payday:'2027-01-25',note:'Again'}),/already has/)
  assert.throws(()=>act('approve',{run:id},'pat'),/someone else/)
  act('approve',{run:id},'boss')
  const total=store.yearToDate(1,'2027').total
  assert.ok(Object.values(total).every(n=>n===0))
  assert.deepEqual(store.owed().filter(d=>d.left),[])
  const back=store.findRun(id)
  assert.equal(journal(back,store.settings().accounts).reduce((n,l)=>n+l.amount,0),0)
  start({payday:'2027-01-25'})
})
test('amounts from before come in from one file for everyone',()=>{
  const {act,store,start,hours,finish}=shop()
  const names=store.read().employees.filter(e=>!e.archived).map(e=>e.name)
  const second=store.read().employees.find(e=>e.id===2).name
  const file=who=>'Employee name,Gross pay,Social Security wages,Medicare wages,FUTA wages,SUTA wages,Federal income tax\n'+
    who.map(n=>'"'+n+'","$191,300.00",191300,199500,7000,14000,'+(n===second?'30000':'')).join('\n')
  // One wrong row stops the whole file.
  assert.throws(()=>act('openings',{year:'2027',text:file([...names,'Nobody Here'])}),/Line \d+: nobody is Nobody Here/)
  assert.deepEqual(store.read().employees.flatMap(e=>Object.keys(e.openings)),[])
  assert.throws(()=>act('openings',{year:'2027',text:file([second,second])}),/listed twice/)
  assert.throws(()=>act('openings',{year:'2027',text:'Employee name\n'+second}),/Add a column named gross pay/)
  // A decimal comma or odd grouping is refused, never read as a bigger number.
  for(const bad of ['"1234,56"','"1,2,3"'])
    assert.throws(()=>act('openings',{year:'2027',text:'Employee name,Gross pay\n"'+second+'",'+bad}),/Check gross pay on line 2/)
  act('openings',{year:'2027',text:file(names)})
  const saved=store.read().employees.find(e=>e.id===2).openings['2027']
  // Dollar signs and commas are read, and a column or cell left out counts as zero.
  assert.deepEqual([saved.gross,saved.fit,saved.state,saved.ss],[19130000,3000000,0,0])
  assert.equal(store.read().employees.find(e=>e.id===1).openings['2027'].fit,0)
  const run=start()
  hours(run)
  const row=finish(run).result.find(r=>r.employee===2)
  assert.deepEqual([row.ssWages,row.additionalWages,row.futaWages,row.sutaWages],[100000,150000,0,0])
  // After a payroll, the file is refused like the form is.
  assert.throws(()=>act('openings',{year:'2027',text:file([second])}),/already has a payroll in 2027/)
})
test('year-to-date amounts from before count toward the limits',()=>{
  const {act,start,hours,finish}=shop()
  act('opening',{employee:2,year:'2027',gross:'191300',ssWages:'191300',medicareWages:'199500',futaWages:'7000',sutaWages:'14000',fit:'30000'})
  const run=start()
  hours(run)
  const row=finish(run).result.find(r=>r.employee===2)
  assert.deepEqual([row.ssWages,row.additionalWages,row.futaWages,row.sutaWages],[100000,150000,0,0])
})
test('hours import adds days into weeks and refuses what it can’t place',()=>{
  const {act,start}=shop()
  const run=start()
  const rows=['Employee Number,Date,Hours,Type',...['04','05','06','07','08'].map(d=>'11,2027-01-'+d+',9,'),'11,1/11/2027,8,PTO','11,2027-01-12,8.25,Regular'].join('\r\n')
  const entry=act('hours',{run,text:rows}).runs[0].entries[1]
  assert.deepEqual(entry,{weeks:[{start:'2027-01-04',hours:4500},{start:'2027-01-11',hours:825}],pto:800})
  // "Regular hours" beside "Overtime hours" leaves the overtime out.
  const split=act('hours',{run,text:'Employee name,Week start,Regular hours,Overtime hours\nann hourly,2027-01-04,40,5'}).runs[0].entries[1]
  assert.deepEqual(split.weeks,[{start:'2027-01-04',hours:4500,overtime:500}])
  for(const [text,why] of [['Employee number,Date,Hours\n99,2027-01-04,8',/nobody is 99/],['Employee number,Date,Hours\n11,2027-01-18,8',/doesn’t end in this period/],
    ['Employee number,Hours\n11,8',/date/],['Employee number,Date,Hours\n11,2027-02-30,8',/check the date/],['Employee number,Date,Hours\n11,2027-01-04,eight',/line 2/]])
    assert.throws(()=>act('hours',{run,text}),why)
})
test('time off balances follow the plan and the approved payrolls',()=>{
  const {store,act,start,finish}=shop()
  const plan=(employee,x,starts='2027-01-04')=>act('leave',{employee,starts,...x})
  plan(1,{pto:'on',pto_balance:'10',pto_every:'payroll',pto_earn:'3.5',pto_limit:'12',sick:'on',sick_every:'worked',sick_earn:'1',sick_worked:'30'})
  plan(2,{pto:'on',pto_balance:'40',pto_every:'payroll',pto_earn:'4'})
  const left=id=>store.read().employees.find(e=>e.id===id).leave
  const run=start()
  act('entry',{run,employee:1,weeks:[{start:'2027-01-04',hours:'40'},{start:'2027-01-11',hours:'35'}],pto:'8'})
  // Time off on a salary lowers the balance and changes no amount.
  act('entry',{run,employee:2,pto:'16'})
  const draft=store.read().runs[0]
  assert.deepEqual(draft.leave[1],{pto:{before:1000,used:800,earned:350,left:550},sick:{before:0,used:0,earned:250,left:250}})
  assert.deepEqual(left(1),{pto:1000,sick:0},'a draft changes nothing yet')
  const paid=finish(run)
  assert.equal(paid.result.find(r=>r.employee===2).gross,200000)
  assert.deepEqual([left(1),left(2)],[{pto:550,sick:250},{pto:2800}])
  assert.deepEqual(parseCsv(exportRun(paid,'hours',store.settings()).text).slice(1).map(r=>[r[0],r[6]]),[['11','8.00']],'a service never pays a salary’s time off twice')
  assert.throws(()=>plan(1,{pto:'on',pto_every:'payroll'},'2027-01-17'),/through 2027-01-17 is approved/)
  // A new plan without a balance carries on. The limit stops earning.
  plan(1,{pto:'on',pto_every:'payroll',pto_earn:'9',pto_limit:'12'},'2027-01-18')
  const second=start({start:'2027-01-18',end:'2027-01-31',payday:'2027-02-05'})
  act('entry',{run:second,employee:1,weeks:[{start:'2027-01-18',hours:'40'}]})
  act('entry',{run:second,employee:2,pto:'60'})
  assert.match(store.read().runs[0].preview.warnings.join(),/Sam Salary: this uses 28.00 more hours of paid time off/)
  finish(second)
  assert.deepEqual([left(1),left(2)],[{pto:1200},{pto:-2800}])
  assert.deepEqual(store.read().runs.find(r=>r.id===run).leave[1].pto.left,550,'an old stub keeps its balance')
  const back=act('reverse',{run:second,payday:'2027-02-08',note:'Wrong days'}).runs[0].id
  act('approve',{run:back},'boss')
  assert.deepEqual([left(1),left(2)],[{pto:550},{pto:2800}])
})
test('a time sheet from somebody on a salary counts for the days off only',()=>{
  const {act,start}=shop()
  const run=start(), send=text=>act('hours',{run,text:'Employee number,Date,Hours,Type\n'+text}).runs[0].entries
  assert.deepEqual(send('22,2027-01-04,8,Regular\n22,2027-01-05,8,PTO')[2],{pto:800})
  assert.deepEqual(send('22,2027-01-04,8,Regular')[2],{},'a corrected file clears the time off')
  act('employee',{name:'New Person',number:'33'})
  assert.throws(()=>send('33,2027-01-04,8,'),/no hourly rate/)
})
test('files for ADP, Paychex, Gusto and the accounting programs',()=>{
  const {store,act,start,finish}=shop()
  const run=start()
  act('entry',{run,employee:1,weeks:[{start:'2027-01-04',hours:'42.5'}],pto:'8',sick:'4',bonus:'100',reimbursement:'12.34'})
  assert.throws(()=>exportRun(store.findRun(run),'adp',store.settings()),/Submit/)
  act('submit',{run})
  assert.throws(()=>exportRun(store.findRun(run),'payments',store.settings()),/Approve/)
  const file=type=>{ const f=exportRun(store.findRun(run),type,store.settings()); return {...f,rows:parseCsv(f.text)} }
  const adp=file('adp')
  assert.equal(adp.name,'PRAB_EPI.csv')
  assert.deepEqual(adp.rows.slice(1),[['AB','270122','11','','','40.00','2.50','VAC','8.00','BONUS','100.00'],['AB','270122','11','','','','','SICK','4.00','REIMB','12.34']])
  const paychex=file('paychex').rows
  assert.equal(paychex[0].length,12)
  assert.deepEqual(paychex.slice(1).map(r=>[r[0],r[1],r[4],r[7],r[10]]),[['C1','11','Hourly','40.00',''],['C1','11','Overtime','2.50',''],['C1','11','VAC','8.00',''],['C1','11','SICK','4.00',''],['C1','11','BONUS','','100.00'],['C1','11','REIMB','','12.34']])
  assert.deepEqual(file('hours').rows[1],['11','Ann Hourly','2027-01-04','2027-01-17','40.00','2.50','8.00','4.00','','100.00','12.34'])
  act('approve',{run},'boss')
  const cents=s=>Math.round(Number(s||0)*100)
  const qb=file('quickbooks').rows
  assert.deepEqual(qb[0],['Journal No.','Journal Date','Account Name','Journal/Description','Debits','Credits'])
  assert.equal(qb.slice(1).reduce((n,r)=>n+cents(r[4])-cents(r[5]),0),0)
  assert.equal(file('xero').rows.slice(1).reduce((n,r)=>n+cents(r[5]),0),0)
  // Ledger reads exactly these columns.
  assert.deepEqual(file('ledger').rows[0],['Date','Description','Account code','Account','Line','Debit','Credit'])
  assert.equal(file('ledger').rows.slice(1).reduce((n,r)=>n+cents(r[5])-cents(r[6]),0),0)
  assert.equal(file('payments').rows.length,3)
  assert.match(exportYear(store.read().reports.people['2027'],'2027').text,/Box 12 TT/)
})
test('a payroll service’s amounts are compared, then used',()=>{
  const {store,act,start,hours}=shop()
  const run=start()
  hours(run)
  act('submit',{run})
  const rows=store.findRun(run).result
  const theirs=(change={})=>csv([['Employee ID','Gross Pay','Federal Income Tax','Social Security','Medicare','State Tax','Employer Taxes','Net Pay'],...rows.map(r=>{
    const t={...r,...(r.employee===1?change:{})}
    return [r.number,...[t.gross,t.fit,t.ss,t.medicare,t.state,t.ss+t.medicare+500,t.gross-t.fit-t.ss-t.medicare-t.state].map(n=>(n/100).toFixed(2))]
  })])
  act('register',{run,text:theirs({gross:1})})
  assert.throws(()=>act('adopt',{run}),/different gross/)
  act('register',{run,text:theirs({fit:rows[0].fit+300})})
  const used=act('adopt',{run}).runs[0]
  assert.equal(used.source,'service')
  assert.equal(used.result[0].fit,rows[0].fit+300)
  assert.equal(used.result[0].net,rows[0].net-300)
  assert.equal(used.result[0].futa+used.result[0].suta,500)
  act('approve',{run},'boss')
  assert.deepEqual(store.owed(),[])
})
test('tax payments are recorded against what is owed',()=>{
  const {store,act,start,hours,finish}=shop()
  const run=start()
  hours(run)
  finish(run)
  const due=store.owed().find(d=>d.kind==='federal')
  assert.equal(due.due,'2027-02-16') // The 15th is Washington's Birthday.
  assert.throws(()=>act('deposit',{key:due.key,amount:due.left/100+1,day:'2027-02-10',reference:'E1'}),/up to/)
  act('deposit',{key:due.key,amount:(due.left/100).toFixed(2),day:'2027-02-10',reference:'E1'})
  const settled=store.owed().find(d=>d.key===due.key)
  assert.equal(settled.left,0)
  // The file has the columns Ledger reads, and lowers what the paydays added to taxes owed.
  const id=settled.payments[0].id, file=exportDeposit(store.owed(),id,store.settings()), amount=(due.left/100).toFixed(2)
  assert.deepEqual(parseCsv(file.text),[['Date','Description','Account code','Account','Line','Debit','Credit'],
    ...[['2300','Payroll liabilities','Payroll tax paid',amount,''],['1000','Checking','Payment to the agency','',amount]].map(l=>['2027-02-10','Payroll tax payment: Federal income tax, Social Security and Medicare (#T'+id+')',...l])])
  assert.throws(()=>exportDeposit(store.owed(),id+1,store.settings()),/recorded tax payment/)
})
test('text that looks like a formula stays text in a spreadsheet',()=>{
  assert.equal(csv([['=1+1','-5.00',-5]]),"'=1+1,-5.00,-5\r\n")
})
test('synced folders are refused, and backups open',async()=>{
  for(const path of ['C:\\Users\\a\\OneDrive - Shop\\Payroll','/home/a/Dropbox/x','/Users/a/Library/CloudStorage/GoogleDrive-a/My Drive']) {
    assert.ok(synced(path),path)
    assert.throws(()=>dataHome({PAYROLL_HOME:path},false))
  }
  const home=mkdtempSync(join(tmpdir(),'payroll-'))
  const store=openStore(join(home,'payroll.sqlite'),{today:()=>'2027-03-31'})
  seed(store)
  const file=await snapshot(home,join(home,'copies'))
  const copy=openStore(file)
  assert.equal(copy.read().runs.length,4)
  copy.close()
  store.close()
  assert.equal(readdirSync(join(home,'copies')).length,1)
  rmSync(home,{recursive:true})
})
test('the sample works on any day',()=>{
  for(const day of ['2026-01-01','2026-03-02','2026-12-24','2027-06-15','2027-12-31','2029-05-05']) {
    const store=openStore(':memory:',{today:()=>day})
    seed(store)
    assert.equal(store.read().runs[0].status,'review',day)
  }
})

test('a clock set back keeps the order and never locks Payroll',t=>{
  const now=Date.UTC(2027,2,31)
  t.mock.timers.enable({apis:['Date'],now})
  const {store,act,start,hours}=shop()
  t.after(()=>store.close())
  t.mock.timers.setTime(now-6*3600_000)
  const run=start()
  hours(run)
  act('submit',{run})
  // Pay entered while the clock was fast still counts as a change to check.
  assert.throws(()=>act('approve',{run},'pat'),/someone else/)
  assert.equal(act('approve',{run},'boss').runs[0].status,'approved')
  const times=store.read().activity.map(a=>a.at)
  assert.deepEqual(times,times.toSorted().toReversed())
  assert.equal(new Set(times).size,times.length)
})

test('private job reviews tie hours and component cents to one approved run and mirror a final reversal',()=>{
  const {store,act,start,finish}=shop()
  const run=start()
  assert.throws(()=>store.costs(run),/approved/)
  act('entry',{run,employee:1,weeks:[{start:'2027-01-04',hours:'42.5'}],reimbursement:'12.34'})
  const done=finish(run), b=store.costs(run)
  const [head,...rows]=parseCsv(b.template)
  const split=rows.flatMap(([key,,,,,n])=>[
    [key,'A','shop','C1','direct',1,'T1'],[key,'B','admin','C2','indirect',Number(n)-1,'T2']])
  const sheet=csv([head,...split])
  const request={run,sheet,source:b.source,previous:0,reason:'Reviewed times'}
  const preview=store.costs(run,sheet)
  assert.equal(preview.total,journal(done,store.settings().accounts).filter(l=>l.amount>0).reduce((s,l)=>s+l.amount,0))
  assert.equal(b.components.find(c=>c.label==='Regular').units,4000)
  assert.equal(b.components.find(c=>c.label==='Overtime at 1.5').units,250)
  assert.equal(b.components.find(c=>c.label==='Reimbursement').cents,1234)
  for(const c of b.components) {
    const parts=preview.lines.filter(p=>p.key===c.key)
    assert.equal(parts.reduce((n,p)=>n+p.cents,0),c.cents)
    assert.equal(parts[0].cents,Math.round(c.cents/c.units))
  }
  assert.throws(()=>act('saveCosts',{...request,source:'different'}),/original/)
  assert.throws(()=>act('saveCosts',{...request,sheet:csv([head,...split.slice(1)])}),/Units/)
  assert.throws(()=>act('saveCosts',{...request,sheet:csv([head,...split,split[0]])}),/duplicate/)
  assert.throws(()=>act('saveCosts',{...request,sheet:sheet.replace(',A,',',=X,')}),/reference/)
  assert.equal(store.costs(run).previous,0)
  act('saveCosts',request)
  assert.throws(()=>act('saveCosts',request),/Refresh/)
  assert.throws(()=>act('saveCosts',{...request,previous:1}),/Already/)
  act('saveCosts',{...request,previous:1,sheet:sheet.replace(',A,',',C,'),reason:'Correct job'})
  assert.equal(store.costs(run).history.length,2)
  assert.throws(()=>store.db.exec('DELETE FROM job_costs'),/immutable/)
  assert.equal(JSON.stringify(store.read()).includes('Correct job'),false)
  const id=act('reverse',{run,payday:'2027-01-25',note:'Wrong hours'}).runs[0].id
  assert.equal(store.costs(run).offset.length,0)
  assert.throws(()=>act('saveCosts',request),/reversal/)
  act('approve',{run:id},'boss')
  const view=store.costs(run)
  assert.equal(view.offset.reduce((s,p)=>s+p.cents,view.total),0)
  assert.deepEqual(store.findRun(run).result,done.result)
  store.close()
})

test('job cost reviews survive restart, reject foreign sheets and roll back incomplete writes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'job-review-'))
  const path=join(dir,'payroll.sqlite')
  let store=openStore(path)
  const other=openStore()
  // Windows holds the database file until both handles are closed.
  t.after(()=>{
    store.close()
    other.close()
    rmSync(dir,{recursive:true,force:true,maxRetries:3})
  })
  seed(store)
  seed(other)
  const b=store.costs(1), sheet=b.template.replaceAll(',,,,,',',JOB1,D1,C1,direct,').replace(/,(\d+),\r\n/g,',$1,TIME1\r\n')
  assert.throws(()=>other.costs(1,sheet),/Unknown/)
  const req={action:'saveCosts',version:b.version,previous:0,source:b.source,run:1,sheet,reason:'Reviewed'}
  store.db.exec("CREATE TEMP TRIGGER interrupted BEFORE INSERT ON activity BEGIN SELECT RAISE(ABORT,'interrupted'); END")
  assert.throws(()=>store.write(req),/interrupted/)
  assert.equal(store.costs(1).previous,0)
  store.db.exec('DROP TRIGGER interrupted')
  store.write(req,'owner')
  assert.throws(()=>store.write(req,'owner'),/Someone else/)
  const saved=store.costs(1)
  store.close()
  store=openStore(path)
  assert.deepEqual(store.costs(1),saved)
})
