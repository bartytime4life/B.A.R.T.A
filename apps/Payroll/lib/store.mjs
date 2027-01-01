import {basis as costBasis,distribute} from './job-costs.mjs'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {Problem,need} from './problem.mjs'
import {text,date,choice,whole,decimal} from './fields.mjs'
import {calculate,zeros,add,amounts,withheld,employerTax} from './calculate.mjs'
import {liabilities} from './deposits.mjs'
import {balances,leaveKinds} from './leave.mjs'
import {readHours,readRegister,registerFields,readOpenings} from './imports.mjs'
import {csv,localDay,shift,weekday,monthEnd,weeksIn,periods,frequencies,filingStatuses,deductionKinds,timeOff} from '../public/domain.js'
import {supported} from './tax.mjs'

const defaults={
  name:'',frequency:'biweekly',weekStart:1,schedule:'monthly',sole:false,
  futa:600,suta:0,sutaBase:700000,
  provider:'none',adpCode:'',paychexClient:'',
  codes:{regular:'Hourly',overtime:'Overtime',pto:'VAC',sick:'SICK',holiday:'HOL',bonus:'BONUS',reimbursement:'REIMB'},
  accounts:{wages:'6500',taxes:'6550',liabilities:'2300',cash:'1000',reimbursement:'6600'}
}
export const accountNames={wages:'Wages',taxes:'Payroll taxes',liabilities:'Payroll liabilities',cash:'Checking',reimbursement:'Travel'}
const yearFields=['gross','fitWages','ssWages','medicareWages','futaWages','sutaWages','fit','ss','medicare','additional','state','deferral','qualified']

export function openStore(file=':memory:',{today=localDay,sample=false}={}) {
  const db=new DatabaseSync(file)
  db.exec(`
    PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS revision(value INTEGER NOT NULL);
    INSERT INTO revision SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM revision);
    CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS employees(id INTEGER PRIMARY KEY, name TEXT NOT NULL, title TEXT NOT NULL,
      number TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
    CREATE UNIQUE INDEX IF NOT EXISTS employee_number ON employees(number) WHERE number<>'';
    -- Pay and tax details start on a day. A change adds a row, so an old payday
    -- can always be explained with the details that applied then.
    CREATE TABLE IF NOT EXISTS terms(id INTEGER PRIMARY KEY, employee INTEGER NOT NULL REFERENCES employees,
      kind TEXT NOT NULL, starts TEXT NOT NULL, data TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS deductions(id INTEGER PRIMARY KEY, employee INTEGER NOT NULL REFERENCES employees,
      data TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, ended TEXT);
    CREATE TABLE IF NOT EXISTS openings(employee INTEGER REFERENCES employees, year TEXT, data TEXT NOT NULL, PRIMARY KEY(employee,year));
    CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, frequency TEXT NOT NULL,
      start TEXT NOT NULL, "end" TEXT NOT NULL, payday TEXT NOT NULL, status TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'payroll',
      entries TEXT NOT NULL, result TEXT, register TEXT, hands TEXT NOT NULL, submitted TEXT, submitted_at TEXT, approved TEXT, approved_at TEXT,
      sole INTEGER NOT NULL DEFAULT 0, paid TEXT, reference TEXT, reverses INTEGER UNIQUE REFERENCES runs, note TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS deposits(id INTEGER PRIMARY KEY, key TEXT NOT NULL, amount INTEGER NOT NULL, day TEXT NOT NULL,
      reference TEXT NOT NULL, actor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS handoffs(ref TEXT PRIMARY KEY, request TEXT NOT NULL UNIQUE, task INTEGER);
    CREATE TABLE IF NOT EXISTS activity(version INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS job_costs(payroll INTEGER NOT NULL REFERENCES runs(id), revision INTEGER NOT NULL,
      source TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, reason TEXT NOT NULL, body TEXT NOT NULL,
      PRIMARY KEY(payroll,revision));
    CREATE TRIGGER IF NOT EXISTS costs_stay BEFORE UPDATE ON job_costs BEGIN SELECT RAISE(ABORT,'cost history is immutable'); END;
    CREATE TRIGGER IF NOT EXISTS costs_keep BEFORE DELETE ON job_costs BEGIN SELECT RAISE(ABORT,'cost history is immutable'); END;
    CREATE TRIGGER IF NOT EXISTS approved_runs_stay BEFORE UPDATE OF kind,frequency,start,"end",payday,source,entries,result,register,hands,submitted,submitted_at,approved,approved_at,sole,reverses
      ON runs WHEN OLD.status IN ('approved','paid') BEGIN SELECT RAISE(ABORT,'approved payroll cannot change'); END;
    CREATE TRIGGER IF NOT EXISTS approved_runs_keep BEFORE DELETE ON runs WHEN OLD.status IN ('approved','paid')
      BEGIN SELECT RAISE(ABORT,'approved payroll cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS approved_runs_forward BEFORE UPDATE OF status ON runs
      WHEN OLD.status='paid' AND NEW.status<>'paid' OR OLD.status='approved' AND NEW.status NOT IN ('approved','paid')
      BEGIN SELECT RAISE(ABORT,'approved payroll cannot reopen'); END;
    CREATE TRIGGER IF NOT EXISTS activity_stays BEFORE UPDATE ON activity BEGIN SELECT RAISE(ABORT,'history cannot change'); END;
    CREATE TRIGGER IF NOT EXISTS activity_keeps BEFORE DELETE ON activity BEGIN SELECT RAISE(ABORT,'history cannot be deleted'); END;
  `)
  db.prepare('INSERT OR IGNORE INTO workspace VALUES(1,?)').run(randomUUID())
  db.prepare('INSERT OR IGNORE INTO settings VALUES(1,?)').run('{}')
  const workspace=db.prepare('SELECT value FROM workspace').get().value
  const all=(sql,...args)=>db.prepare(sql).all(...args)
  const one=(sql,...args)=>db.prepare(sql).get(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  const version=()=>one('SELECT value FROM revision').value

  function settings() {
    const saved=JSON.parse(one('SELECT data FROM settings').data)
    return {...defaults,...saved,codes:{...defaults.codes,...saved.codes},accounts:{...defaults.accounts,...saved.accounts}}
  }
  const employee=id=>{
    const e=one('SELECT * FROM employees WHERE id=?',whole(id,'the person'))
    need(e,'Choose a person.')
    return e
  }
  // A later correction with the same start day wins.
  const term=(id,kind,day)=>{
    const row=one('SELECT data FROM terms WHERE employee=? AND kind=? AND starts<=? ORDER BY starts DESC,id DESC LIMIT 1',id,kind,day)
    return row && JSON.parse(row.data)
  }
  function unpack(r) {
    if(!r) return r
    const list=JSON.parse(r.result??'null')
    return {...r,entries:JSON.parse(r.entries),register:JSON.parse(r.register??'null'),hands:JSON.parse(r.hands),result:list,...sums(list)}
  }
  function sums(list) {
    const totals=zeros(), states={}
    for(const row of list??[]) {
      add(totals,row)
      if(row.state) states[row.stateName||'State']=(states[row.stateName||'State']??0)+row.state
    }
    return {totals,states}
  }
  const runs=()=>all('SELECT * FROM runs ORDER BY id').map(unpack)
  const findRun=id=>{
    const r=unpack(one('SELECT * FROM runs WHERE id=?',whole(id,'the payroll')))
    need(r,'Choose a payroll.')
    return r
  }
  const final=r=>['approved','paid'].includes(r.status)
  // A payroll that was reversed, or is a reversal, no longer covers its period.
  const undone=list=>new Set(list.filter(r=>r.reverses && final(r)).flatMap(r=>[r.reverses,r.id]))

  function yearToDate(id,year,list=runs()) {
    const total=zeros(), taken={}
    const opening=JSON.parse(one('SELECT data FROM openings WHERE employee=? AND year=?',id,year)?.data??'{}')
    add(total,opening)
    for(const r of list) if(final(r) && r.payday.startsWith(year)) for(const row of r.result) if(row.employee===id) {
      add(total,row)
      for(const d of row.deductions) taken[d.id]=(taken[d.id]??0)+d.amount
    }
    return {total,taken}
  }

  // Time off balances for one person. An open payroll counts as the next one.
  function leave(id,list,open) {
    const plans=all("SELECT starts,data FROM terms WHERE employee=? AND kind='leave' ORDER BY starts,id",id).map(t=>({starts:t.starts,data:JSON.parse(t.data)}))
    if(!plans.length) return {now:{},byRun:{}}
    const skip=undone(list)
    const done=list.filter(r=>final(r) && !skip.has(r.id)).sort((a,b)=>a.approved_at<b.approved_at?-1:a.approved_at>b.approved_at?1:a.id-b.id)
    return balances(plans,[...done,...(open?[open]:[])].map(r=>{
      const row=r.result?.find(x=>x.employee===id)
      return {id:r.id,end:r.end,regular:r.kind==='regular',paid:!!row,worked:row?.hours??0,used:r.entries[id]??{}}
    }),today())
  }

  // Works out a draft without saving it.
  function preview(r,list=runs()) {
    const s=settings(), rows=[], problems=[], warnings=[]
    const skip=undone(list)
    const done=list.filter(x=>final(x) && !skip.has(x.id))
    const last=done.filter(x=>x.kind==='regular').at(-1)
    for(const e of all('SELECT * FROM employees ORDER BY name,id')) {
      const entry=r.entries[e.id]
      if(e.archived && !entry) continue
      const pay=term(e.id,'pay',r.end), tax=term(e.id,'tax',r.payday)
      const has=entry && (entry.weeks?.some(w=>w.hours) || Object.keys(entry).some(k=>k!=='weeks'))
      const salaried=r.kind==='regular' && pay?.kind==='salary'
      if(!has && !salaried) {
        if(r.kind==='regular' && !e.archived) (pay?warnings:problems).push(pay?e.name+' has no hours, so nothing is paid.':e.name+': add pay details that start on or before '+r.end+'.')
        continue
      }
      try {
        const weeks=(entry?.weeks??[]).map(w=>({...w,rate:(term(e.id,'pay',w.start)??pay)?.rate,
          prior:done.filter(x=>x.id!==r.id).reduce((n,x)=>n+(x.entries[e.id]?.weeks??[]).filter(p=>p.start===w.start).reduce((m,p)=>m+p.hours,0),0)}))
        if(entry?.weeks?.some(w=>w.hours)) need(pay?.kind==='hourly' && weeks.every(w=>w.rate),'Hours need an hourly rate.')
        const {total,taken}=yearToDate(e.id,r.payday.slice(0,4),list)
        const deductions=all('SELECT id,data FROM deductions WHERE employee=? AND ended IS NULL ORDER BY id',e.id).map(d=>({id:d.id,...JSON.parse(d.data)}))
          .filter(d=>r.kind==='regular' || d.percent)
        const row=calculate({payday:r.payday,frequency:r.frequency,regular:r.kind==='regular',pay,tax,entry:entry??{},weeks,deductions,ytd:total,taken,settings:s})
        const {warnings:notes,...amountsOf}=row
        warnings.push(...notes.map(n=>e.name+': '+n))
        if(r.kind==='extra' && tax.state.method==='amount' && row.state) warnings.push(e.name+': the fixed state amount is taken from this extra payroll too. Check it.')
        const before=last?.result.find(x=>x.employee===e.id)
        if(before?.net>0 && r.kind==='regular' && Math.abs(row.net-before.net)*4>before.net)
          warnings.push(e.name+': take-home pay changed by more than a quarter since the last payroll.')
        const left=leave(e.id,list,{...r,result:[{...row,employee:e.id}]}).byRun[r.id]??{}
        for(const kind of leaveKinds) if(left[kind]?.used && left[kind].left<0)
          warnings.push(e.name+': this uses '+show(-left[kind].left)+' more hours of '+timeOff[kind].toLowerCase()+' than the balance.')
        if(row.gross || row.reimbursement) rows.push({employee:e.id,name:e.name,number:e.number,...amountsOf})
      } catch(error) {
        if(!(error instanceof Problem)) throw error
        problems.push(e.name+': '+error.message)
      }
    }
    if(!rows.length && !problems.length) problems.push('Nobody is paid yet.')
    return {rows,problems:[...new Set(problems)],warnings,changes:changes(last?.approved_at??''),...sums(rows)}
  }
  // What the approver should compare with a letter, a form or a person.
  function changes(since) {
    if(!since) return []
    const found=[]
    for(const t of all('SELECT t.*,e.name FROM terms t JOIN employees e ON e.id=t.employee WHERE t.at>? ORDER BY t.id',since)) {
      const earlier=one('SELECT data FROM terms WHERE employee=? AND kind=? AND id<? ORDER BY starts DESC,id DESC LIMIT 1',t.employee,t.kind,t.id)
      found.push({name:t.name,what:t.kind==='leave'?'leave':t.kind==='pay'?(earlier?'pay':'new'):(earlier?'tax':'newTax'),from:earlier && JSON.parse(earlier.data),to:JSON.parse(t.data),starts:t.starts,actor:t.actor})
    }
    for(const d of all('SELECT d.*,e.name FROM deductions d JOIN employees e ON e.id=d.employee WHERE d.at>? OR d.ended>? ORDER BY d.id',since,since))
      found.push({name:d.name,what:d.ended?'deductionEnded':'deduction',to:JSON.parse(d.data),actor:d.actor})
    return found
  }

  // The pay, tax and deduction records behind one person's pay in a payroll, as they stood at that moment.
  function basis(r,id,at) {
    const found=(kind,day)=>one('SELECT id,actor FROM terms WHERE employee=? AND kind=? AND starts<=? AND at<=? ORDER BY starts DESC,id DESC LIMIT 1',id,kind,day,at)
    const records=new Map()
    for(const t of [found('pay',r.end),found('tax',r.payday),...(r.entries[id]?.weeks??[]).map(w=>found('pay',w.start))]) if(t) records.set('term '+t.id,t.actor)
    for(const d of all('SELECT * FROM deductions WHERE employee=? AND at<=? AND (ended IS NULL OR ended>?)',id,at,at))
      if(r.kind==='regular' || JSON.parse(d.data).percent) records.set('deduction '+d.id,d.actor)
    return records
  }
  // Who entered pay, tax details or deductions that no approved payroll has used yet.
  function setters(r,list=runs()) {
    const people=new Set()
    if(r.kind==='reversal') return []
    for(const {employee:id} of r.result) {
      const past=list.filter(x=>final(x) && x.kind!=='reversal' && x.result.some(row=>row.employee===id))
      const reviewed=new Set(past.flatMap(x=>[...basis(x,id,x.approved_at).keys()]))
      for(const [record,actor] of basis(r,id,'9999-12-31T23:59:59.999Z')) if(!reviewed.has(record)) people.add(actor)
      for(const d of all('SELECT * FROM deductions WHERE employee=? AND ended IS NOT NULL',id)) {
        const applies=x=>x.kind==='regular' || JSON.parse(d.data).percent
        if(!applies(r) || !reviewed.has('deduction '+d.id) || past.some(x=>applies(x) && x.approved_at>=d.ended)) continue
        // The history is the only place that says who ended it.
        const by=one("SELECT actor FROM activity WHERE action='endDeduction' AND at>=? ORDER BY version LIMIT 1",d.ended)
        if(by) people.add(by.actor)
      }
    }
    return [...people]
  }

  function period(x,s) {
    const start=date(x.start,'the first day'), end=date(x.end,'the last day'), payday=date(x.payday,'the payday')
    need(supported().includes(+payday.slice(0,4)),'This version has tax tables for '+supported().join(' and ')+' only.')
    need(payday>=start,'The payday can’t be before the period starts.')
    need(payday<=shift(end,45),'The payday is more than 45 days after the period.')
    const days={weekly:6,biweekly:13}[s.frequency]
    if(days) need(weekday(start)===s.weekStart && end===shift(start,days),'With '+frequencies[s.frequency].toLowerCase()+', a period starts on the first day of your workweek and lasts '+(days+1)+' days.')
    else if(s.frequency==='monthly') need(start.endsWith('-01') && end===monthEnd(start),'A monthly period is one calendar month.')
    else need(start.endsWith('-01') && end===start.slice(0,8)+'15' || start.endsWith('-16') && end===monthEnd(start),'Twice a month means the 1st to the 15th, or the 16th to the last day.')
    return {start,end,payday}
  }
  function entryFrom(x,r,s) {
    const pay=term(x.employee,'pay',r.end)
    const entry={}
    const starts=weeksIn(r.start,r.end,s.weekStart)
    const weeks=(Array.isArray(x.weeks)?x.weeks:[]).map(w=>{
      need(starts.includes(w?.start),'Choose a workweek that ends in this period.')
      const out={start:w.start,hours:decimal(w.hours,'the hours',{max:16800})}
      const overtime=decimal(w.overtime,'the overtime hours',{max:16800})
      if(overtime) out.overtime=overtime
      need(overtime<=out.hours,'Overtime is part of the hours worked, so it can’t be more.')
      return out
    }).filter(w=>w.hours)
    need(new Set(weeks.map(w=>w.start)).size===weeks.length,'Each workweek can be entered once.')
    if(weeks.length) entry.weeks=weeks
    for(const key of Object.keys(timeOff)) { const n=decimal(x[key],'the time off',{max:40000}); if(n) entry[key]=n }
    for(const [key,label] of [['bonus','the bonus'],['workBonus','the bonus for work'],['reimbursement','the reimbursement']]) {
      const n=decimal(x[key],label,{max:1e10}); if(n) entry[key]=n
    }
    if(pay?.kind==='salary' && String(x.salary??'').trim()!=='') entry.salary=decimal(x.salary,'the salary amount')
    return entry
  }
  function saveEntries(r,entries,actor) {
    run('UPDATE runs SET entries=?,hands=? WHERE id=?',JSON.stringify(entries),JSON.stringify([...new Set([...r.hands,actor])]),r.id)
  }
  const latestPayday=()=>one("SELECT max(payday) day FROM runs WHERE status IN ('approved','paid')").day

  const actions={
    saveCosts(x,actor) {
      const r=findRun(x.run)
      need(!one('SELECT 1 FROM runs WHERE reverses=?',r.id),'This payroll has a reversal.')
      const b=costBasis(workspace,r)
      need(x.source===b.source,'Reopen the original payroll.')
      const last=one('SELECT revision,body FROM job_costs WHERE payroll=? ORDER BY revision DESC LIMIT 1',r.id)
      need(x.previous===(last?.revision??0),'Refresh the saved allocation.',409)
      const lines=distribute(b,x.sheet)
      const body=JSON.stringify(lines)
      need(body!==last?.body,'Already saved.')
      const reason=text(x.reason,'the evidence or correction reason',160)
      run('INSERT INTO job_costs VALUES(?,?,?,?,?,?,?)',r.id,x.previous+1,b.source,stamp,actor,reason,body)
      return 'Job cost review for payroll #'+r.id+' revision '+(x.previous+1)
    },
    settings(x) {
      const s={...settings()}
      s.name=text(x.name,'the business name',80)
      s.frequency=choice(x.frequency,periods,'how often you pay')
      s.weekStart=whole(x.weekStart,'the workweek',6)
      s.schedule=choice(x.schedule,{monthly:1,semiweekly:1},'the deposit schedule')
      s.sole=x.sole==='on' || x.sole===true
      s.futa=decimal(x.futa,'the federal unemployment rate',{places:3,max:10000})
      s.suta=decimal(x.suta,'the state unemployment rate',{places:3,max:30000})
      s.sutaBase=decimal(x.sutaBase,'the state unemployment wage base')
      s.provider=choice(x.provider,{none:1,adp:1,paychex:1,gusto:1,other:1},'a payroll service')
      s.adpCode=text(x.adpCode??'','the ADP company code',3,true).toUpperCase()
      need(/^([A-Z0-9]{2,3})?$/.test(s.adpCode),'An ADP company code is 2 or 3 letters or digits.')
      s.paychexClient=text(x.paychexClient??'','the Paychex client ID',8,true)
      s.codes=Object.fromEntries(Object.keys(defaults.codes).map(k=>[k,text(x['code_'+k]??s.codes[k],'the pay codes',20)]))
      s.accounts=Object.fromEntries(Object.keys(defaults.accounts).map(k=>{
        const code=text(x['account_'+k]??s.accounts[k],'the account codes',8)
        need(/^\d{3,8}$/.test(code),'An account code is 3 to 8 digits.')
        return [k,code]
      }))
      const before=settings()
      run('UPDATE settings SET data=? WHERE id=1',JSON.stringify(s))
      return before.sole===s.sole?'Settings saved':s.sole?'Sole-operator mode turned on':'Sole-operator mode turned off'
    },
    employee(x) {
      const values=[text(x.name,'the name'),text(x.title??'','the job title',80,true),text(x.number??'','the employee number',20,true)]
      if(x.id) {
        const e=employee(x.id)
        run('UPDATE employees SET name=?,title=?,number=? WHERE id=?',...values,e.id)
        return 'Edited #'+e.id+' '+e.name+(e.name===values[0]?'':' to '+values[0])
      }
      const {lastInsertRowid:id}=run('INSERT INTO employees(name,title,number) VALUES(?,?,?)',...values)
      return 'Added #'+id+' '+values[0]
    },
    archive(x) {
      const e=employee(x.id)
      run('UPDATE employees SET archived=? WHERE id=?',e.archived?0:1,e.id)
      return (e.archived?'Restored ':'Archived ')+e.name
    },
    pay(x,actor) {
      const e=employee(x.employee), starts=date(x.starts,'the start day')
      const kind=choice(x.kind,{hourly:1,salary:1},'hourly or salary')
      const rate=decimal(x.rate,'the pay rate',{max:kind==='hourly'?100000:1e9})
      need(rate>0,'Enter a pay rate.')
      if(kind==='hourly') need(weekday(starts)===settings().weekStart,'An hourly rate starts on the first day of a workweek, so a week never has two rates.')
      run('INSERT INTO terms(employee,kind,starts,data,at,actor) VALUES(?,?,?,?,?,?)',e.id,'pay',starts,JSON.stringify({kind,rate}),stamp,actor)
      return 'Pay for '+e.name+' from '+starts
    },
    tax(x,actor) {
      const e=employee(x.employee), starts=date(x.starts,'the start day')
      const method=choice(x.stateMethod,{none:1,percent:1,amount:1},'how state income tax works')
      const state={method,name:method==='none'?'':text(x.stateName,'the state',20)}
      if(method==='percent') state.percent=decimal(x.statePercent,'the state percent',{places:3,max:20000})
      if(method==='amount') state.amount=decimal(x.stateAmount,'the state amount')
      const data={status:choice(x.status,filingStatuses,'a filing status'),step2:x.step2==='on' || x.step2===true,exempt:x.exempt==='on' || x.exempt===true,
        credits:decimal(x.credits,'Step 3'),other:decimal(x.other,'Step 4(a)'),deductions:decimal(x.deductions,'Step 4(b)'),extra:decimal(x.extra,'Step 4(c)'),state}
      run('INSERT INTO terms(employee,kind,starts,data,at,actor) VALUES(?,?,?,?,?,?)',e.id,'tax',starts,JSON.stringify(data),stamp,actor)
      return 'Tax details for '+e.name+' from '+starts
    },
    leave(x,actor) {
      const e=employee(x.employee), starts=date(x.starts,'the start day'), list=runs(), skip=undone(list)
      const last=list.filter(r=>final(r) && !skip.has(r.id) && r.result.some(row=>row.employee===e.id)).map(r=>r.end).sort().at(-1)
      need(!last || starts>last,'A payroll through '+last+' is approved. Start on a later day, so balances on old pay stubs stay the same.')
      const data={}
      for(const kind of leaveKinds) {
        const name=timeOff[kind].toLowerCase(), read=(key,max)=>decimal(x[kind+'_'+key],'the hours of '+name,{max})
        if(!['on',true].includes(x[kind])) continue
        const p={earn:read('earn',40000)}
        if(String(x[kind+'_balance']??'').trim()!=='') p.balance=read('balance',1000000)
        if(choice(x[kind+'_every'],{payroll:1,worked:1},'how '+name+' is earned')==='worked') {
          p.worked=read('worked',1000000)
          need(p.worked>0 && p.earn>0,'Enter how many hours of '+name+' are earned, and for how many hours worked.')
        }
        const limit=read('limit',1000000)
        if(limit) p.limit=limit
        data[kind]=p
      }
      run('INSERT INTO terms(employee,kind,starts,data,at,actor) VALUES(?,?,?,?,?,?)',e.id,'leave',starts,JSON.stringify(data),stamp,actor)
      return (Object.keys(data).length?'Time off plan for ':'No time off balances for ')+e.name+' from '+starts
    },
    deduction(x,actor) {
      const e=employee(x.employee)
      const data={name:text(x.name,'the deduction name',40),kind:choice(x.kind,deductionKinds,'when it is taken')}
      if(x.basis==='percent') data.percent=decimal(x.amount,'the percent',{places:3,max:100000})
      else data.amount=decimal(x.amount,'the amount')
      need(data.percent || data.amount,'Enter an amount.')
      const limit=decimal(x.limit,'the yearly limit')
      if(limit) data.limit=limit
      run('INSERT INTO deductions(employee,data,at,actor) VALUES(?,?,?,?)',e.id,JSON.stringify(data),stamp,actor)
      return data.name+' for '+e.name
    },
    endDeduction(x) {
      const d=one('SELECT d.*,e.name FROM deductions d JOIN employees e ON e.id=d.employee WHERE d.id=? AND ended IS NULL',whole(x.id,'the deduction'))
      need(d,'Choose a deduction.')
      run('UPDATE deductions SET ended=? WHERE id=?',stamp,d.id)
      return 'Ended '+JSON.parse(d.data).name+' for '+d.name
    },
    opening(x) {
      const e=employee(x.employee), year=String(whole(x.year,'the year'))
      need(supported().includes(+year),'Choose a supported year.')
      need(!runs().some(r=>final(r) && r.payday.startsWith(year) && r.result.some(row=>row.employee===e.id)),'Amounts from before can only be entered ahead of the first payroll of the year.')
      const data=Object.fromEntries(yearFields.map(k=>[k,decimal(x[k],'the amounts')]))
      run('INSERT INTO openings VALUES(?,?,?) ON CONFLICT(employee,year) DO UPDATE SET data=excluded.data',e.id,year,JSON.stringify(data))
      return year+' amounts from before for '+e.name
    },
    // The same amounts for everyone at once, from a file. One wrong row stops the whole file.
    openings(x) {
      const year=String(whole(x.year,'the year'))
      need(supported().includes(+year),'Choose a supported year.')
      const rows=readOpenings(x.text,all('SELECT * FROM employees WHERE archived=0'))
      const paid=runs().filter(r=>final(r) && r.payday.startsWith(year))
      for(const row of rows) {
        need(!paid.some(r=>r.result.some(p=>p.employee===row.employee)),row.name+' already has a payroll in '+year+'. Amounts from before can only be entered ahead of the first one.')
        run('INSERT INTO openings VALUES(?,?,?) ON CONFLICT(employee,year) DO UPDATE SET data=excluded.data',row.employee,year,JSON.stringify(row.data))
      }
      return year+' amounts from before for '+rows.length+(rows.length===1?' person':' people')
    },
    run(x,actor) {
      const s=settings(), kind=choice(x.kind,{regular:1,extra:1},'a kind of payroll')
      need(s.name,'Enter the business name in Settings first.')
      const p=period(x,s), list=runs(), skip=undone(list)
      if(kind==='regular') need(!list.some(r=>r.kind==='regular' && !skip.has(r.id) && r.start<=p.end && r.end>=p.start),'A payroll already covers those days. Use an extra payroll for late hours or a bonus.')
      need(p.payday>=(latestPayday()??''),'Paydays go in order. The latest approved one is '+latestPayday()+'.')
      const {lastInsertRowid:id}=run('INSERT INTO runs(kind,frequency,start,"end",payday,status,entries,hands) VALUES(?,?,?,?,?,?,?,?)',kind,s.frequency,p.start,p.end,p.payday,'draft','{}',JSON.stringify([actor]))
      return 'Payroll #'+id+' started for '+p.payday
    },
    entry(x,actor) {
      const r=findRun(x.run), s=settings()
      need(r.status==='draft','Return the payroll to draft before changing it.')
      const e=employee(x.employee), entry=entryFrom({...x,employee:e.id},r,s)
      const entries={...r.entries,[e.id]:entry}
      if(!Object.keys(entry).length) delete entries[e.id]
      saveEntries(r,entries,actor)
      return 'Payroll #'+r.id+' · '+e.name
    },
    hours(x,actor) {
      const r=findRun(x.run), s=settings()
      need(r.status==='draft','Return the payroll to draft before changing it.')
      const people=all('SELECT * FROM employees WHERE archived=0')
      const found=readHours(x.text,people,weeksIn(r.start,r.end,s.weekStart),s.weekStart)
      const entries={...r.entries}
      for(const [id,value] of found) {
        // A time sheet from somebody on a salary counts for the days off only.
        if(term(id,'pay',r.end)?.kind==='salary') value.weeks=[]
        else need(term(id,'pay',r.end),people.find(p=>p.id===id).name+' has no hourly rate, so hours can’t be imported.')
        entries[id]=entryFrom({...rawEntry(entries[id]),...value,employee:id},r,s)
      }
      saveEntries(r,entries,actor)
      return 'Payroll #'+r.id+' · hours for '+found.size+' people imported'
    },
    submit(x,actor) {
      const r=findRun(x.run)
      need(r.status==='draft','This payroll was already submitted.')
      const p=preview(r)
      need(!p.problems.length,p.problems[0])
      run("UPDATE runs SET status='review',result=?,submitted=?,submitted_at=?,hands=? WHERE id=?",JSON.stringify(p.rows),actor,stamp,JSON.stringify([...new Set([...r.hands,actor])]),r.id)
      return 'Payroll #'+r.id+' submitted'
    },
    return(x) {
      const r=findRun(x.run)
      need(r.status==='review','Only a payroll that is waiting can be returned.')
      if(r.kind==='reversal') { run('DELETE FROM runs WHERE id=?',r.id); return 'Reversal of payroll #'+r.reverses+' withdrawn. '+text(x.note,'the reason',300) }
      run("UPDATE runs SET status='draft',source='payroll',result=NULL,register=NULL,submitted=NULL,submitted_at=NULL,note=? WHERE id=?",text(x.note,'the reason',300),r.id)
      return 'Payroll #'+r.id+' returned. '+x.note.trim()
    },
    discard(x) {
      const r=findRun(x.run)
      need(r.status==='draft','Only a draft can be deleted.')
      run('DELETE FROM runs WHERE id=?',r.id)
      return 'Draft payroll #'+r.id+' for '+r.payday+' deleted'
    },
    register(x) {
      const r=findRun(x.run)
      need(r.status==='review' && r.kind!=='reversal','Submit the payroll first. Then compare it with the payroll service.')
      need(r.source==='payroll','The service’s amounts are already in use. Return the payroll to start again.')
      run('UPDATE runs SET register=? WHERE id=?',JSON.stringify(readRegister(x.text,r.result)),r.id)
      return 'Payroll #'+r.id+' compared with the payroll service'
    },
    adopt(x,actor) {
      const r=findRun(x.run)
      need(r.status==='review' && r.register && r.source==='payroll','Compare the payroll with the service first.')
      const result=r.result.map(row=>{
        const theirs=r.register.find(t=>t.employee===row.employee)
        need(theirs,row.name+' is not in the service’s file.')
        need(theirs.gross===row.gross,row.name+' has a different gross pay at the service. Correct the hours here or there first.')
        const used=Object.fromEntries(registerFields.filter(k=>theirs[k]!==undefined && k!=='gross' && k!=='employer').map(k=>[k,theirs[k]]))
        const next={...row,...used}
        next.net=next.gross-withheld(next)-next.cafeteria-next.deferral-next.after+next.reimbursement
        need(theirs.net===undefined || next.net===theirs.net,row.name+' does not add up to the service’s net pay. Check the deductions in both places.')
        if(theirs.employer!==undefined) {
          // The file has one amount for the employer. Social Security and Medicare match
          // the employee's, and what is left is unemployment tax.
          const left=theirs.employer-next.ss-next.medicare
          need(left>=0,row.name+' has less employer tax than Social Security and Medicare need.')
          Object.assign(next,{employerSs:next.ss,employerMedicare:next.medicare,futa:Math.min(left,next.futa)})
          next.suta=left-next.futa
        } else Object.assign(next,{employerSs:next.ss,employerMedicare:next.medicare})
        return next
      })
      run("UPDATE runs SET result=?,source='service',hands=? WHERE id=?",JSON.stringify(result),JSON.stringify([...new Set([...r.hands,actor])]),r.id)
      return 'Payroll #'+r.id+' uses the payroll service’s amounts'
    },
    approve(x,actor) {
      const r=findRun(x.run), s=settings()
      need(r.status==='review','This payroll is not waiting for approval.')
      const set=setters(r).includes(actor)
      need(s.sole || !r.hands.includes(actor),'You helped prepare this payroll, so someone else has to approve it. An owner who works alone can turn on sole-operator mode in Settings.',403)
      need(s.sole || !set,'You entered pay, tax details or deductions that this payroll uses for the first time, so someone else has to approve it. An owner who works alone can turn on sole-operator mode in Settings.',403)
      need(r.payday>=(latestPayday()??''),'Paydays go in order. A later payday was approved after this was submitted. Return it and change the payday.')
      if(r.source==='payroll' && r.kind!=='reversal') {
        const now=preview(r)
        need(!now.problems.length && JSON.stringify(now.rows)===JSON.stringify(r.result),'Pay, tax details or settings changed after this was submitted. Return it to draft and submit it again.')
      }
      run("UPDATE runs SET status='approved',approved=?,approved_at=?,sole=? WHERE id=?",actor,stamp,s.sole && (set || r.hands.includes(actor))?1:0,r.id)
      return 'Payroll #'+r.id+' approved'
    },
    paid(x) {
      const r=findRun(x.run)
      need(r.status==='approved','Approve the payroll before paying it.')
      const day=date(x.day,'the day')
      need(day<=today(),'Use today or an earlier day.')
      run("UPDATE runs SET status='paid',paid=?,reference=? WHERE id=?",day,text(x.reference,'the reference',80),r.id)
      return 'Payroll #'+r.id+' marked paid on '+day
    },
    reverse(x,actor) {
      const r=findRun(x.run)
      need(final(r) && r.kind!=='reversal','Only an approved payroll can be reversed.')
      need(!one('SELECT 1 FROM runs WHERE reverses=?',r.id),'This payroll already has a reversal.')
      const payday=date(x.payday,'the day'), note=text(x.note,'the reason',300)
      need(payday.slice(0,4)===r.payday.slice(0,4),'Reverse a payroll in the same calendar year. For an earlier year, ask your accountant about corrected forms.')
      need(payday>=latestPayday(),'Paydays go in order. The latest approved one is '+latestPayday()+'.')
      const result=r.result.map(row=>({...row,...Object.fromEntries(amounts.map(k=>[k,row[k]?-row[k]:0])),
        lines:row.lines.map(l=>({...l,amount:-l.amount,...(l.hours?{hours:-l.hours}:{})})),deductions:row.deductions.map(d=>({...d,amount:-d.amount}))}))
      const {lastInsertRowid:id}=run(`INSERT INTO runs(kind,frequency,start,"end",payday,status,source,entries,result,hands,submitted,submitted_at,reverses,note)
        VALUES('reversal',?,?,?,?,'review',?,'{}',?,?,?,?,?,?)`,r.frequency,r.start,r.end,payday,r.source,JSON.stringify(result),JSON.stringify([actor]),actor,stamp,r.id,note)
      return 'Reversal #'+id+' of payroll #'+r.id+'. '+note
    },
    deposit(x,actor) {
      const due=owed().find(d=>d.key===x.key)
      need(due && due.left>0,'Choose an amount that is still owed.')
      const amount=decimal(x.amount,'the amount')
      need(amount>0 && amount<=due.left,'Enter an amount up to what is still owed.')
      const day=date(x.day,'the day')
      need(day<=today(),'Use today or an earlier day.')
      run('INSERT INTO deposits(key,amount,day,reference,actor) VALUES(?,?,?,?,?)',due.key,amount,day,text(x.reference,'the confirmation number',80),actor)
      return 'Tax payment recorded for '+due.key
    }
  }
  const show=n=>n===undefined?'':(n/100).toFixed(2)
  function rawEntry(entry={}) {
    return {...entry,...Object.fromEntries(['pto','sick','holiday','bonus','workBonus','reimbursement'].map(k=>[k,show(entry[k])])),
      weeks:(entry.weeks??[]).map(w=>({start:w.start,hours:show(w.hours),overtime:show(w.overtime)}))}
  }
  function owed(list=runs()) {
    const paid=Object.groupBy(all('SELECT * FROM deposits ORDER BY id'),d=>d.key)
    const found=liabilities(list.filter(final),settings().schedule)
    const known=new Set(found.map(g=>g.key))
    // A deposit stays visible if a later correction or schedule change moved its group.
    const orphans=Object.keys(paid).filter(k=>!known.has(k)).map(key=>({key,kind:key.split(':')[0],due:null,amount:0,runs:[]}))
    return [...found,...orphans].map(g=>{
      const payments=paid[g.key]??[]
      return {...g,payments,left:g.amount-payments.reduce((n,p)=>n+p.amount,0)}
    })
  }
  function reports(list) {
    const quarters={}, people={}
    for(const r of list.filter(final)) {
      const year=r.payday.slice(0,4), q=year+' Q'+Math.ceil(+r.payday.slice(5,7)/3)
      quarters[q]??={total:zeros(),people:new Set()}
      for(const row of r.result) { add(quarters[q].total,row); quarters[q].people.add(row.employee) }
    }
    const yearsUsed=new Set([...list.filter(final).map(r=>r.payday.slice(0,4)),...all('SELECT DISTINCT year FROM openings').map(o=>o.year)])
    for(const year of yearsUsed) {
      people[year]=all('SELECT id,name,number FROM employees ORDER BY name').map(e=>({...e,total:yearToDate(e.id,year,list).total})).filter(e=>amounts.some(k=>e.total[k]))
    }
    return {quarters:Object.entries(quarters).map(([name,q])=>({name,total:q.total,people:q.people.size})).toReversed(),people}
  }
  function read() {
    db.exec('BEGIN')
    try {
      const list=runs(), skip=undone(list), s=settings()
      const people=all('SELECT * FROM employees ORDER BY archived,name,id').map(e=>({...e,leave:leave(e.id,list)}))
      const shown=list.map(r=>{
        const extra=r.status==='draft'?{preview:preview(r,list)}:r.status==='review' && r.kind!=='reversal'?{preview:{...preview(r,list),rows:undefined},setters:setters(r,list)}:{}
        const open=!final(r) && r.kind!=='reversal' && {...r,result:r.result??extra.preview.rows}
        const left=Object.fromEntries(people.flatMap(e=>{
          const found=(open?leave(e.id,list,open):e.leave).byRun[r.id]
          return found && Object.keys(found).length?[[e.id,found]]:[]
        }))
        return {...r,undone:skip.has(r.id),weeks:weeksIn(r.start,r.end,s.weekStart),leave:left,...extra}
      })
      return {version:version(),today:today(),settings:s,supported:supported(),
        employees:people.map(e=>({...e,leave:e.leave.now,
          terms:all('SELECT id,kind,starts,data,at,actor FROM terms WHERE employee=? ORDER BY starts DESC,id DESC',e.id).map(t=>({...t,data:JSON.parse(t.data)})),
          deductions:all('SELECT * FROM deductions WHERE employee=? ORDER BY id',e.id).map(({data,...d})=>({...d,...JSON.parse(data)})),
          openings:Object.fromEntries(all('SELECT year,data FROM openings WHERE employee=?',e.id).map(o=>[o.year,JSON.parse(o.data)]))})),
        runs:shown.toReversed(),
        deposits:owed(list),reports:reports(list),
        tasks:Object.fromEntries(all('SELECT ref,task FROM handoffs WHERE task IS NOT NULL').map(h=>[h.ref,h.task])),
        activity:all('SELECT * FROM activity ORDER BY version DESC LIMIT 500')}
    } finally { db.exec('COMMIT') }
  }
  function log(actor,action,detail) {
    const next=version()+1
    run('INSERT INTO activity VALUES(?,?,?,?,?)',next,stamp,actor,action,detail)
    run('UPDATE revision SET value=?',next)
  }
  // A single sortable instant per committed action. The lock makes the
  // previous version authoritative across connections and process restarts.
  // Resolve millisecond ties in revision order without mutating past rows.
  // If the computer's clock was set back, keep counting from the last entry.
  // Refusing here would lock the app until the clock caught up, and would drop
  // the history of account changes that were already saved.
  let stamp
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const previous=one('SELECT at FROM activity ORDER BY version DESC LIMIT 1')
      const last=previous ? Date.parse(previous.at) : -Infinity
      stamp=new Date(Math.max(Date.now(),last+1)).toISOString()
      const result=work()
      db.exec('COMMIT')
      return result
    }
    catch(e) {
      db.exec('ROLLBACK')
      if(e.errcode===2067) throw new Problem('That employee number is already used.')
      throw e
    }
  }
  function write(x,actor='local') {
    need(Object.hasOwn(actions,x.action),'Unknown action.')
    transaction(()=>{
      need(x.version===version(),'Someone else saved a change. Check the page and try again.',409)
      log(actor,x.action,actions[x.action](x,actor))
    })
  }
  function costs(id,sheet) {
    db.exec('BEGIN')
    try {
      const r=findRun(id), b=costBasis(workspace,r)
      const history=all('SELECT * FROM job_costs WHERE payroll=? ORDER BY revision DESC',r.id)
      const reversal=one('SELECT id,status FROM runs WHERE reverses=?',r.id)
      const current=history[0]
      need(!current || current.source===b.source,'Review the original payroll source.')
      const saved=current?JSON.parse(current.body):[]
      const offset=reversal && final(reversal)?saved.map(p=>({...p,units:-p.units,cents:-p.cents})):[]
      if(saved.length) b.template=csv([['Component','Job','Department','Center','Class','Units','Evidence'],
        ...saved.map(p=>[p.key,p.job,p.department,p.center,p.kind,p.units,p.evidence])])
      const lines=sheet===undefined?saved:distribute(b,sheet)
      return {...b,lines,offset,reversal,version:version(),previous:current?.revision??0,
        history:history.map(({body,...meta})=>meta),saved}
    } finally { db.exec('COMMIT') }
  }
  return {db,workspace,sample,read,write,costs,findRun,settings,yearToDate,owed,today,
    note:(actor,action,detail)=>transaction(()=>log(actor,action,detail)),close:()=>db.close()}
}
export {employerTax,withheld}
