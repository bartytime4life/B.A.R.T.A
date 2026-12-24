import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { localDay, shift, kinds, priorities } from './public/domain.js'
import { send } from './workflow.mjs'

export class Invalid extends Error {
  constructor(message,status=400) { super(message); this.status=status }
}
function check(ok,message='Check the selected options.') {
  if(!ok) throw new Invalid(message)
}
function field(value,name,max=80,optional=false) {
  check(typeof value==='string' && (optional || value.trim()) && value.length<=max,
    'Check '+name+' (up to '+max+' characters).')
  return value.trim()
}
function date(value) {
  check(typeof value==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(value) &&
    new Date(value).toJSON()?.slice(0,10)===value,'Enter a valid calendar date.')
  return value
}

export function openStore(file,env={}) {
  const db=new DatabaseSync(file)
  // Keep draft ownership stable across database restores and folder moves.
  db.exec('CREATE TABLE IF NOT EXISTS draft_workspace (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO draft_workspace VALUES(1,?)').run(randomUUID())
  const workspace=db.prepare('SELECT value FROM draft_workspace WHERE id=1').get().value
  db.exec(`CREATE TABLE IF NOT EXISTS register (
    id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL);
    INSERT OR IGNORE INTO register VALUES(1,0,'{"rows":[],"events":[]}')`)
  const connected=Boolean(env.WF_URL && env.WF_LOGIN && env.WF_PASSWORD && env.WF_SITE)
  function read() {
    const {version,data}=db.prepare('SELECT version,data FROM register').get()
    return {...JSON.parse(data),version,connected,site:connected?env.WF_SITE:null,today:localDay()}
  }
  const conflict=()=>new Invalid('Register changed. Reload and review before retrying.',409)
  let writing=false
  async function write(p) {
    if(writing) throw new Invalid('Another save is pending. Try again shortly.',409)
    writing=true
    try { await apply(p) } finally { writing=false }
  }
  async function apply(p) {
    const {rows,events,version,today}=read()
    if(version!==p.version) throw conflict()
    function log(row,label,note) {
      events.unshift({id:row.id,label,note,at:new Date().toISOString()})
    }
    function create(data,previous=null) {
      const row={...data,previous,id:'CS-'+String(rows.length+1).padStart(4,'0'),
        request:randomUUID(),status:'Open'}
      rows.push(row)
      log(row,'Opened',previous?'Follow-up from '+previous:row.description)
      return row
    }
    if(p.action==='create') {
      check(kinds.includes(p.kind) && priorities.includes(p.priority))
      check([0,7,30,90,365].includes(p.repeat) &&
        (!p.repeat || ['Inspection','Obligation'].includes(p.kind)))
      const occurred=date(p.occurred)
      check(occurred<=today,'Record date cannot be in the future.')
      create({kind:p.kind,title:field(p.title,'title',110),area:field(p.area,'location'),
        description:field(p.description,'details',1200),ref:field(p.ref??'','reference',80,true),
        owner:field(p.owner,'owner'),due:date(p.due),occurred,priority:p.priority,repeat:p.repeat})
    } else {
      const row=rows.find(r=>r.id===p.id)
      check(row && row.status!=='Closed','Select an active record.')
      if(p.action==='handoff') {
        check(connected && !row.task)
        try { row.task=await send(env,row) }
        catch { throw new Invalid('Task unconfirmed. Check Workflow settings and site before retrying.',502) }
        log(row,'Workflow','Task #'+row.task+' at '+env.WF_SITE)
      } else {
        const note=field(p.note,'note or evidence',1200)
        if(p.action==='revise') {
          const owner=field(p.owner,'owner'), due=date(p.due)
          check(owner!==row.owner || due!==row.due,'Change the owner or due date.')
          log(row,'Reassigned or rescheduled',row.owner+' / '+row.due+' → '+owner+' / '+due+'\n'+note)
          Object.assign(row,{owner,due})
        } else if(p.action==='start') {
          check(row.status==='Open')
          row.status='In progress'
        } else if(p.action==='close') {
          row.status='Closed'
          row.closed=today
          if(row.repeat) {
            const {kind,title,area,description,ref,owner,priority,repeat}=row
            const next=create({kind,title,area,description,ref,owner,priority,repeat,
              occurred:today,due:date(shift(today,repeat))},row.id)
            row.next=next.id
          }
        } else check(p.action==='note')
        if(p.action!=='revise') log(row,p.action==='note'?'Note added':row.status,note)
      }
    }
    const result=db.prepare('UPDATE register SET data=?, version=version+1 WHERE version=?')
      .run(JSON.stringify({rows,events}),version)
    if(!result.changes) throw conflict()
  }
  return {workspace,busy:()=>writing,read,write,close:()=>db.close()}
}
