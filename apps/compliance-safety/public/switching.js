// Takes in the open inspections, obligations, hazards and actions that the Switch to B.A.R.T.A guide checked, and can
// take an import back. Incidents never come this way, because they can say who was hurt.
// The page uses planSwitch to show what would happen, and store.mjs works it out again before it saves.
import {priorities} from './domain.js'
import {monthly} from './rules.js'

export const importKinds=['Inspection','Obligation','Hazard','Action']
const words={owner:'owner',due:'due date',priority:'priority'}
const refuse=message=>{throw new Error(message)}
const same=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase()
export const recordKey=r=>[r.kind,r.title,r.area].map(same).join('|')
const pick=(r,names)=>Object.fromEntries(names.map(k=>[k,r[k]]))
export const lastSwitch=imports=>imports?.findLast(i=>!i.undone)

function clean(r,i) {
  if(!r || typeof r!=='object') refuse('Row '+(i+1)+' can’t be read.')
  const name=typeof r.title==='string' && r.title.trim()||'Row '+(i+1)
  const text=(f,what,max,optional)=>typeof r[f]==='string' && r[f].trim().length<=max && (optional || r[f].trim())?r[f].trim():refuse(name+': check the '+what+' (up to '+max+' characters).')
  if(!importKinds.includes(r.kind)) refuse(name+': only inspections, obligations, hazards and actions can be imported.')
  if(!priorities.includes(r.priority)) refuse(name+': choose a priority.')
  if(typeof r.due!=='string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(r.due) || new Date(r.due).toJSON()?.slice(0,10)!==r.due) refuse(name+': check the due date.')
  const months=r.months||0,repeat=r.repeat||0
  if(![0,7,30,90,365].includes(repeat) || (months && (!Object.hasOwn(monthly,months) || repeat)) || ((repeat || months) && !['Inspection','Obligation'].includes(r.kind)))
    refuse(name+': check how often it repeats.')
  return {kind:r.kind,title:text('title','title',110),area:text('area','location',80),owner:text('owner','owner',80),due:r.due,priority:r.priority,
    ref:text('ref','reference',80,true),description:text('description','details',1200),repeat,months}
}

export function planSwitch({rows,imports},batch) {
  const list=batch.records
  if(!Array.isArray(list) || !list.length) refuse('There is nothing to import.')
  if(list.length>2000) refuse('One import can hold 2,000 records.')
  const here=new Map(),before=new Map(),seen=new Set(),plan={add:[],change:[],same:0,kept:[]}
  // A closed record doesn't come back. A repeating one is followed to its newest review.
  for(const r of rows) if(!(here.has(recordKey(r)) && r.status==='Closed')) here.set(recordKey(r),r)
  for(const i of imports??[]) if(!i.undone) {
    for(const {key,now} of i.added) before.set(key,now)
    for(const {key,now} of i.changed) before.set(key,{...before.get(key),...now})
  }
  list.forEach((row,i)=>{
    const next=clean(row,i),key=recordKey(next),old=here.get(key),last=before.get(key)??{},now={}
    if(seen.has(key)) refuse(next.title+' is in the list twice.')
    seen.add(key)
    if(!old) return plan.add.push(next)
    let kept=false
    if(old.status!=='Closed') for(const f of Object.keys(words)) if(next[f]!==old[f]) {
      if(old[f]===last[f] && !old.previous) now[f]=next[f]
      else if(next[f]!==last[f]) kept=true
    }
    if(kept) plan.kept.push(old.id+' '+old.title)
    if(Object.keys(now).length) plan.change.push({id:old.id,key,title:old.title,was:pick(old,Object.keys(now)),now})
    else plan.same++
  })
  return plan
}
export const changeText=({id,title,was,now})=>id+' '+title+': '+Object.keys(now).map(f=>words[f]+' '+was[f]+' becomes '+now[f]).join(', ')

// create and log are the register's own, so each record gets its number and its line in the activity log.
export function switchImport(state,p,{create,log,today,by}) {
  const plan=planSwitch(state,p),source=(typeof p.source==='string'?p.source.trim().slice(0,60):'')||'your files'
  if(!plan.add.length && !plan.change.length) return
  const added=plan.add.map(({months,...r})=>{
    const row=create({...r,occurred:today,repeat:months?monthly[months]:r.repeat,...(months && {months,day:+r.due.slice(8)})},null,'Brought in from '+source)
    return {id:row.id,key:recordKey(row),now:pick(row,Object.keys(words))}
  })
  for(const {id,was,now} of plan.change) {
    const row=state.rows.find(r=>r.id===id)
    Object.assign(row,now)
    if(now.due && row.months) row.day=+now.due.slice(8)
    log(row,'Updated by an import',Object.keys(now).map(f=>words[f]+' '+was[f]+' → '+now[f]).join('\n'))
  }
  state.imports.push({number:state.imports.length+1,source,at:new Date().toISOString(),by,added,changed:plan.change.map(({id,key,was,now})=>({id,key,was,now}))})
}

export function switchUndo(state,p,{log}) {
  const last=lastSwitch(state.imports)
  if(!last || last.number!==p.number) refuse('There is no such import to undo. Refresh and check again.')
  const kept=[],gone=new Set()
  for(const {id,was,now} of last.changed) {
    const row=state.rows.find(r=>r.id===id)
    if(!row || row.status==='Closed') {kept.push(id);continue}
    const back=Object.keys(was).filter(f=>row[f]===now[f])
    if(back.length<Object.keys(was).length) kept.push(id)
    for(const f of back) row[f]=was[f]
    if(back.includes('due') && row.months) row.day=+row.due.slice(8)
    if(back.length) log(row,'Import undone',back.map(f=>words[f]+' '+now[f]+' → '+was[f]).join('\n'))
  }
  for(const {id,now} of last.added) {
    const row=state.rows.find(r=>r.id===id)
    const untouched=row && row.status==='Open' && !row.task && !row.items?.length && Object.keys(now).every(f=>row[f]===now[f]) &&
      state.events.filter(e=>e.id===id).length===1 && !state.rows.some(r=>r.source===id || r.previous===id)
    if(untouched) gone.add(id); else kept.push(id)
  }
  state.rows.splice(0,Infinity,...state.rows.filter(r=>!gone.has(r.id)))
  state.events.splice(0,Infinity,...state.events.filter(e=>!gone.has(e.id)))
  Object.assign(last,{undone:new Date().toISOString(),removed:gone.size,kept})
  log({id:''},'Import undone','The import from '+last.source+'. Records removed: '+gone.size+(kept.length?'. Used or changed since, so kept: '+kept.join(', '):''))
}
