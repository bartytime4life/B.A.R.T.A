// Injury log, training and chemical rules, shared by the server and the page.
// References are to 29 CFR 1904, the federal OSHA recordkeeping rule.
import {localDay,shift} from './domain.js'

export const caseTypes={injury:'Injury',illness:'Illness'}
export const outcomes={
  none:'No treatment needed', first_aid:'First aid only', medical:'Medical treatment beyond first aid',
  consciousness:'Loss of consciousness', diagnosis:'Diagnosed cancer, chronic disease, fracture or punctured eardrum',
  restricted:'Restricted work or job transfer', away:'Days away from work', death:'Death'
}
export const categories={injury:'Injury',skin:'Skin disorder',respiratory:'Respiratory condition',
  poisoning:'Poisoning',hearing:'Hearing loss',other:'All other illnesses'}
export const severeKinds={death:'Death',hospital:'In-patient hospitalization',amputation:'Amputation',eye:'Loss of an eye'}
export const signals={danger:'Danger',warning:'Warning',none:'No signal word'}
// 1904.39(a): hours to report. 1904.39(b)(6): only when it follows the event this soon.
const reportWithin={death:8,hospital:24,amputation:24,eye:24}
const followsWithin={death:30*24,hospital:24,amputation:24,eye:24}
const dayCap=180 // 1904.7(b)(3)(vii)
const reviewDays=7 // 1904.29(b)(3)
const hour=3600000

export const daysBetween=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000)
export function addMonths(day,n) {
  const [y,m,d]=day.split('-').map(Number)
  const last=new Date(Date.UTC(y,m+n,0))
  last.setUTCDate(Math.min(d,last.getUTCDate()))
  return last.toISOString().slice(0,10)
}
// Wall-clock times are YYYY-MM-DDTHH:MM on this computer's clock.
export const localTime=(date=new Date())=>localDay(date)+'T'+date.toTimeString().slice(0,5)

export const recordable=row=>Boolean(row.case?.hurt && row.case.work_related && row.case.new_case &&
  !['none','first_aid'].includes(row.case.outcome))

// When OSHA has to hear about a severe event, or why it does not.
export function severeStatus(entry,event,now=new Date()) {
  // Without a time of day, allow for the latest moment the event could have been.
  const start=new Date(entry.date+'T'+(entry.time||'23:59'))
  const reportable=new Date(event.happened)-start<=followsWithin[event.kind]*hour
  const deadline=new Date(+new Date(event.learned)+reportWithin[event.kind]*hour)
  const state=event.reported?'reported':event.exempt?'exempt':!reportable?'outside':now>deadline?'late':'open'
  return {state,due:localTime(deadline)}
}

// The cases for one year, in the columns of the OSHA 300 log.
export function logFor(year,rows,people) {
  return rows.filter(r=>recordable(r)&&r.case.date.startsWith(year+'-'))
    .sort((a,b)=>a.case.date.localeCompare(b.case.date)||a.id.localeCompare(b.id)).map(r=>{
      const c=r.case, person=people.find(p=>p.id===c.person), away=Math.min(dayCap,c.days_away)
      return {id:r.id,name:c.private?'Privacy case':person?.name??'',job:person?.job??'',date:c.date,place:r.area,
        description:c.log_text,outcome:c.outcome,column:{death:'G',away:'H',restricted:'I'}[c.outcome]??'J',
        away,restricted:Math.min(dayCap-away,c.days_restricted),category:c.category}
    })
}
export function summaryFor(log,hours) {
  const count=test=>log.filter(test).length, total=key=>log.reduce((n,r)=>n+r[key],0)
  const rate=n=>hours?Math.round(n*200000/hours.hours*100)/100:null
  return {G:count(r=>r.column==='G'),H:count(r=>r.column==='H'),I:count(r=>r.column==='I'),J:count(r=>r.column==='J'),
    K:total('away'),L:total('restricted'),M:Object.keys(categories).map(c=>count(r=>r.category===c)),
    rate:rate(log.length),dart:rate(count(r=>'HI'.includes(r.column)))}
}

// Where one person stands on one course.
export function trainingStatus(person,course,certificates,today) {
  const held=certificates.filter(c=>!c.void&&c.person===person.id&&c.course===course.id)
    .sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))[0]
  const needed=!course.departments.length ||
    course.departments.some(d=>d.toLowerCase()===person.department.toLowerCase())
  if(!held) return {state:needed?'missing':'none',needed}
  const expires=course.months?addMonths(held.date,course.months):null
  return {state:!expires||expires>shift(today,30)?'current':expires<today?'expired':'expiring',needed,expires,id:held.id,date:held.date}
}

// Incidents where nobody has recorded yet whether someone was hurt.
export const unchecked=rows=>rows.filter(r=>r.kind==='Incident'&&!r.case)

// What the injury log, training and chemical pages need from someone.
export function notices({rows,events,library,today,user},now=new Date()) {
  const list=[], add=(level,page,text,id)=>list.push({level,page,text,id})
  for(const row of rows) for(const event of row.case?.severe??[]) {
    const {state,due}=severeStatus(row.case,event,now)
    if(['late','open'].includes(state)) add('late','injuries',
      (state==='late'?'OSHA report is late: ':'Report to OSHA: ')+severeKinds[event.kind].toLowerCase()+' on '+row.id+', due '+
      new Date(due).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),row.id)
  }
  const waiting=user?.injuries===false?[]:unchecked(rows)
  // Seven calendar days run from when the record was opened, the first day anyone here knew.
  const late=waiting.filter(r=>{
    const opened=events.findLast(e=>e.id===r.id)?.at
    return opened && shift(localDay(new Date(opened)),reviewDays)<today
  }).length
  if(waiting.length) add(late?'late':'soon','injuries',waiting.length+(waiting.length===1?' incident needs':' incidents need')+
    ' an injury check'+(late?', '+late+' for more than 7 days':''),waiting.length===1?waiting[0].id:null)
  const people=library.people.filter(p=>!p.archived)
  const states=library.courses.filter(c=>!c.archived).flatMap(c=>people.map(p=>trainingStatus(p,c,library.certificates,today)))
    .filter(s=>s.needed).map(s=>s.state)
  const gaps=states.filter(s=>['missing','expired'].includes(s)).length, ending=states.filter(s=>s==='expiring').length
  if(gaps) add('late','training',gaps+(gaps===1?' training record is':' training records are')+' missing or expired')
  if(ending) add('soon','training',ending+(ending===1?' training record expires':' training records expire')+' within 30 days')
  const sheets=library.chemicals.filter(c=>!c.archived&&!c.sheet).length
  if(sheets) add('late','chemicals',sheets+(sheets===1?' chemical has':' chemicals have')+' no safety data sheet')
  return list
}
