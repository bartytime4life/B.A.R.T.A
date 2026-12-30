import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { localDay, kinds, priorities } from './public/domain.js'
import { monthly, nextDue } from './public/rules.js'
import { switchImport, switchUndo } from './public/switching.js'
import { send } from './workflow.mjs'
import { Invalid, change, changeList, check, checkClosure, checklist, date, emptyLibrary, field, injuryActions } from './library.mjs'
import { openAccounts } from './accounts.mjs'

export {Invalid}

export function openStore(file,env={}) {
  const db=new DatabaseSync(file)
  // Keep draft ownership stable across database restores and folder moves.
  db.exec('CREATE TABLE IF NOT EXISTS draft_workspace (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO draft_workspace VALUES(1,?)').run(randomUUID())
  const workspace=db.prepare('SELECT value FROM draft_workspace WHERE id=1').get().value
  db.exec(`CREATE TABLE IF NOT EXISTS register (
    id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL);
    INSERT OR IGNORE INTO register VALUES(1,0,'{"rows":[],"events":[]}')`)
  // Kept apart from the register so that an older version of this app, which
  // rewrites only rows and events, cannot drop people, training or chemicals.
  db.exec('CREATE TABLE IF NOT EXISTS library (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO library VALUES(1,?)').run(JSON.stringify(emptyLibrary()))
  const accounts=openAccounts(db)
  const connected=Boolean(env.WF_URL && env.WF_LOGIN && env.WF_PASSWORD && env.WF_SITE)
  function read() {
    const {version,data,library}=db.prepare(
      'SELECT version, register.data, library.data AS library FROM register JOIN library USING(id)').get()
    return {imports:[],...JSON.parse(data),library:JSON.parse(library),version,connected,site:connected?env.WF_SITE:null,today:localDay()}
  }
  const conflict=()=>new Invalid('Register changed. Reload and review before retrying.',409)
  let writing=false
  // The user is missing only in the sample and its setup.
  async function write(p,user) {
    if(writing) throw new Invalid('Another save is pending. Try again shortly.',409)
    writing=true
    try { await apply(p,user) } finally { writing=false }
  }
  async function apply(p,user) {
    if(user && !user.injuries && injuryActions.includes(p.action))
      throw new Invalid('Ask an owner for injury access.',403)
    const {rows,events,imports,lastNumber,library,version,today}=read()
    if(version!==p.version) throw conflict()
    function log(row,label,note) {
      events.unshift({id:row.id,label,note,at:new Date().toISOString(),...(user && {by:user.login})})
    }
    // Undoing an import removes its untouched records. Their numbers are not given out again.
    let number=Math.max(lastNumber||0,rows.length,+(rows.at(-1)?.id.slice(3)??0))
    function create(data,previous=null,note='') {
      const row={...data,previous,id:'CS-'+String(++number).padStart(4,'0'),
        request:randomUUID(),status:'Open'}
      rows.push(row)
      log(row,'Opened',note?note:previous?'Follow-up from '+previous:row.description)
      return row
    }
    if(change(p,{rows,library,today,log})) {
      // Injury details, people, training and chemicals are handled in library.mjs.
    } else if(['switchImport','switchUndo'].includes(p.action)) {
      if(user && user.role!=='owner') throw new Invalid('Ask an owner to import records.',403)
      const work=p.action==='switchImport'?switchImport:switchUndo
      try { work({rows,events,imports},p,{create,log,today,by:user?.login??'Practice'}) }
      catch(error) { throw new Invalid(error.message) }
    } else if(p.action==='create') {
      check(kinds.includes(p.kind) && priorities.includes(p.priority))
      const months=p.months||0
      check([0,7,30,90,365].includes(p.repeat) && (!months || (Object.hasOwn(monthly,months) && !p.repeat)) &&
        (!(p.repeat || months) || ['Inspection','Obligation'].includes(p.kind)))
      const items=checklist(p.items), due=date(p.due)
      check(!items.length || p.kind==='Inspection','Only inspections have a checklist.')
      const occurred=date(p.occurred)
      check(occurred<=today,'Record date cannot be in the future.')
      check(!p.source || rows.some(r=>r.id===p.source),'Select the record this follows from.')
      create({kind:p.kind,title:field(p.title,'title',110),area:field(p.area,'location'),
        description:field(p.description,'details',1200),ref:field(p.ref??'','reference',80,true),
        owner:field(p.owner,'owner'),due,occurred,priority:p.priority,
        repeat:months?monthly[months]:p.repeat,...(months && {months,day:+due.slice(8)}),...(items.length && {items}),
        ...(p.source && {source:p.source})})
    } else {
      const row=rows.find(r=>r.id===p.id)
      check(row && row.status!=='Closed','Select an active record.')
      if(p.action==='handoff') {
        check(connected && !row.task)
        try { row.task=await send(env,row) }
        catch { throw new Invalid('Task unconfirmed. Check Workflow settings and site before retrying.',502) }
        log(row,'Workflow','Task #'+row.task+' at '+env.WF_SITE)
      } else if(!changeList(p,row,log)) {
        const note=field(p.note,'note or evidence',1200)
        if(p.action==='revise') {
          const owner=field(p.owner,'owner'), due=date(p.due)
          check(owner!==row.owner || due!==row.due,'Change the owner or due date.')
          log(row,'Reassigned or rescheduled',row.owner+' / '+row.due+' → '+owner+' / '+due+'\n'+note)
          if(row.months && due!==row.due) row.day=+due.slice(8)
          Object.assign(row,{owner,due})
        } else if(p.action==='start') {
          check(row.status==='Open')
          row.status='In progress'
        } else if(p.action==='close') {
          checkClosure(row,rows,user?.injuries)
          row.status='Closed'
          row.closed=today
          if(row.repeat) {
            const {kind,title,area,description,ref,owner,priority,repeat,months,day,items}=row
            const next=create({kind,title,area,description,ref,owner,priority,repeat,
              occurred:today,due:date(nextDue(row,today)),
              ...(months && {months,day}),...(items?.length && {items:items.map(i=>({text:i.text,result:'',note:''}))})},row.id)
            row.next=next.id
          }
        } else check(p.action==='note')
        if(p.action!=='revise') log(row,p.action==='note'?'Note added':row.status,note)
      }
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=db.prepare('UPDATE register SET data=?, version=version+1 WHERE version=?')
        .run(JSON.stringify({rows,events,imports,lastNumber:number}),version)
      if(!result.changes) throw conflict()
      db.prepare('UPDATE library SET data=?').run(JSON.stringify(library))
      db.exec('COMMIT')
    } catch(error) { db.exec('ROLLBACK'); throw error }
  }
  return {workspace,accounts,busy:()=>writing,read,write,close:()=>db.close()}
}
