// Injury details on incidents, plus people, training, chemicals and hours worked.
import {caseTypes,categories,localTime,outcomes,results,severeKinds,severeStatus,signals,tally} from './public/rules.js'

export class Invalid extends Error {
  constructor(message,status=400) { super(message); this.status=status }
}
export function check(ok,message='Check the selected options.') {
  if(!ok) throw new Invalid(message)
}
export function field(value,name,max=80,optional=false) {
  check(typeof value==='string' && (optional || value.trim()) && value.length<=max,
    'Check '+name+' (up to '+max+' characters).')
  return value.trim()
}
export function date(value) {
  check(typeof value==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(value) &&
    new Date(value).toJSON()?.slice(0,10)===value,'Enter a valid calendar date.')
  return value
}
function past(value,today) {
  check(date(value)<=today,'The date cannot be in the future.')
  return value
}
function whole(value,name,min,max) {
  const n=/^\d{1,10}$/.test(String(value??'').trim())?Number(value):NaN
  check(n>=min && n<=max,'Enter '+name+' as a whole number from '+min+' to '+max+'.')
  return n
}
function pick(value,options,name) {
  check(typeof value==='string' && Object.hasOwn(options,value),'Choose '+name+'.')
  return value
}
const yes=(value,name)=>pick(value,{yes:1,no:1},name)==='yes'
function moment(value,name) {
  check(typeof value==='string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value),'Enter '+name+'.')
  date(value.slice(0,10))
  check(value<=localTime(),name[0].toUpperCase()+name.slice(1)+' cannot be in the future.')
  return value
}

export const emptyLibrary=()=>({people:[],courses:[],certificates:[],chemicals:[],years:[]})
const prefixes={people:'EMP',courses:'TRN',certificates:'CERT',chemicals:'CHEM'}
function find(list,id) {
  const item=list.find(i=>i.id===id)
  check(item,'Select a record from the list.')
  return item
}

// Actions on one incident. The activity log says that details changed, never what they say.
const incident={
  case(p,row,{library,today,log}) {
    const old=row.case
    if(!yes(p.hurt,'whether someone was hurt or made ill')) {
      check(!old?.severe?.length,'This has a death, hospital stay, amputation or eye loss on it.')
      const reason=field(p.reason??'','the reason',500,!old?.hurt)
      row.case={hurt:false}
      return log(row,'Injury check','Nobody was hurt or made ill.'+(reason?' '+reason:''))
    }
    const type=pick(p.type,caseTypes,'injury or illness'), on=past(p.date,today)
    const time=field(p.time??'','the time',5,true)
    check(!time || (/^([01]\d|2[0-3]):[0-5]\d$/.test(time) && on+'T'+time<=localTime()),'Check the time it happened.')
    const work_related=yes(p.work_related,'whether it is work-related'), new_case=yes(p.new_case,'whether it is a new case')
    const outcome=pick(p.outcome,outcomes,'the most serious outcome')
    const logged=work_related && new_case && !['none','first_aid'].includes(outcome)
    const person=p.person?find(library.people,p.person).id:null
    check(person || !logged,'Choose the employee. The log needs a name and job title. Add people on the Training page.')
    const category=type==='injury'?'injury':pick(p.category,categories,'the kind of illness')
    check(type==='injury' || category!=='injury','Choose the kind of illness.')
    const days_away=whole(p.days_away||0,'days away',0,9999), days_restricted=whole(p.days_restricted||0,'days restricted',0,9999)
    if(outcome!=='death') {
      check((outcome==='away')===days_away>0,days_away
        ?'With days away, the most serious outcome is Days away from work.':'Enter the days away so far.')
      check(outcome==='away' || (outcome==='restricted')===days_restricted>0,days_restricted
        ?'With restricted days, the most serious outcome is Restricted work or job transfer.':'Enter the restricted days so far.')
    }
    const severe=old?.severe??[]
    check(outcome==='death' || severe.every(s=>s.kind!=='death'),'A death is on this record. Choose Death as the outcome.')
    check(severe.every(s=>s.happened>=on+'T'+(time||'00:00')),'A severe event on this record happened before that date and time.')
    row.case={hurt:true,type,date:on,time,person,work_related,new_case,outcome,category,days_away,days_restricted,
      private:p.private==='yes',log_text:field(p.log_text??'','the log description',300,!logged),
      cause:field(p.cause??'','the cause',1200,true),severe}
    log(row,old?.hurt?'Injury details changed':'Injury details added',logged?'On the injury log.':'Not on the injury log.')
  },
  severe(p,row,{log}) {
    const kind=pick(p.severe,severeKinds,'what happened')
    check(row.case?.hurt,'Add the injury details first.')
    check(!row.case.severe.some(s=>s.kind===kind),'This is already on the record.')
    const happened=moment(p.happened,'the time it happened'), learned=moment(p.learned,'the time you learned of it')
    check(happened>=row.case.date+'T'+(row.case.time||'00:00'),'It cannot come before the event itself.')
    check(learned>=happened,'You cannot have learned of it before it happened.')
    row.case.severe.push({kind,happened,learned,reported:null,reference:'',exempt:''})
    if(kind==='death') row.case.outcome='death'
    log(row,'Severe event added','Check the injury details for the OSHA deadline.')
  },
  told(p,row,{log}) {
    const event=row.case?.severe?.find(s=>s.kind===p.severe)
    check(event && !event.reported && !event.exempt,'This is already settled.')
    if(yes(p.answer,'whether OSHA was told')) {
      const reported=moment(p.reported,'the time OSHA was told')
      check(reported>=event.learned,'The report cannot come before you learned of it.')
      event.reference=field(p.reference,'who you spoke to or a reference',200)
      event.reported=reported
      log(row,'Reported to OSHA',event.reference)
    } else {
      event.exempt=field(p.reference,'why no report is needed',200)
      log(row,'No OSHA report needed',event.exempt)
    }
  }
}

function save(kind,p,{library,log},label,data,note) {
  const list=library[kind]
  if(p.id) {
    const item=find(list,p.id)
    Object.assign(item,data,{archived:false})
    return log(item,label+' changed',note)
  }
  const item={id:prefixes[kind]+'-'+String(list.length+1).padStart(4,'0'),...data}
  list.push(item)
  log(item,label+' added',note)
}
const actions={
  person(p,cx) {
    const name=field(p.name,'name')
    save('people',p,cx,'Person',{name,job:field(p.job,'job title'),department:field(p.department,'department',60)},name)
  },
  course(p,cx) {
    const name=field(p.name,'course name',100)
    const departments=[...new Set(field(p.departments??'','departments',400,true).split(',').map(d=>d.trim()).filter(Boolean))]
    save('courses',p,cx,'Course',{name,months:whole(p.months||0,'months until it expires',0,240),departments},name)
  },
  certificate(p,{library,today,log}) {
    const course=find(library.courses,p.course), on=past(p.date,today), trainer=field(p.trainer,'who gave the training',100)
    check(Array.isArray(p.people) && p.people.length && p.people.length<=500,'Choose who was trained.')
    for(const id of new Set(p.people)) {
      const person=find(library.people,id)
      const item={id:'CERT-'+String(library.certificates.length+1).padStart(4,'0'),course:course.id,person:person.id,date:on,trainer}
      library.certificates.push(item)
      log(item,'Training recorded',person.name+', '+course.name+', '+on)
    }
  },
  void(p,{library,log}) {
    const item=find(library.certificates,p.id)
    check(!item.void,'This is already removed.')
    const note=field(p.note,'the reason',500)
    item.void=true
    log(item,'Training record removed',note)
  },
  chemical(p,cx) {
    const name=field(p.name,'product name',120)
    save('chemicals',p,cx,'Chemical',{name,maker:field(p.maker,'maker',100),place:field(p.place,'where it is kept',100),
      signal:pick(p.signal,signals,'the signal word on the label'),hazards:field(p.hazards??'','hazards',500,true),
      amount:field(p.amount??'','amount',60,true),sheet:field(p.sheet??'','data sheet location',500,true)},name)
  },
  archive(p,{library,log}) {
    const item=['people','courses','chemicals'].map(k=>library[k].find(i=>i.id===p.id)).find(Boolean)
    check(item && !item.archived,'Select an active record.')
    item.archived=true
    log(item,'Taken off the list',item.name)
  },
  year(p,{library,today,log}) {
    const year=whole(p.year,'the year',2000,Number(today.slice(0,4)))
    const data={employees:whole(p.employees,'the average number of employees',1,1000000),
      hours:whole(p.hours,'the hours worked',1,1000000000)}
    const item=library.years.find(y=>y.year===year)
    if(item) Object.assign(item,data)
    else library.years.push({id:'YEAR-'+year,year,...data})
    log({id:'YEAR-'+year},'Hours worked saved',data.employees+' employees, '+data.hours+' hours')
  }
}

// Returns false when the action belongs to the register itself.
export function change(p,cx) {
  if(Object.hasOwn(incident,p.action)) {
    const row=cx.rows.find(r=>r.id===p.id)
    check(row?.kind==='Incident','Select an incident.')
    // Closed incidents stay open to this, because days away keep counting after closure.
    incident[p.action](p,row,cx)
  } else if(Object.hasOwn(actions,p.action)) actions[p.action](p,cx)
  else return false
  return true
}

// What someone without injury access gets: no answers, no injury activity, no hours.
export const injuryActions=['case','severe','told','year']
const injuryEvents=['Injury check','Injury details added','Injury details changed','Severe event added',
  'Reported to OSHA','No OSHA report needed','Hours worked saved']
export function withoutInjuries(state) {
  return {...state,rows:state.rows.map(({case:_,...row})=>row),library:{...state.library,years:[]},
    events:state.events.filter(e=>!injuryEvents.includes(e.label))}
}

// Inspection checklists. One line of text is one item.
export function checklist(text,old=[]) {
  const names=[...new Set(field(text??'','the checklist',5000,true).split('\n').map(i=>i.trim()).filter(Boolean))]
  check(names.length<=40 && names.every(n=>n.length<=120),'Use up to 40 checklist items of up to 120 characters.')
  return names.map(text=>old.find(i=>i.text===text)??{text,result:'',note:''})
}
const lists={
  items(p,row,log) {
    const items=checklist(p.items,row.items)
    check(items.length || row.items?.length,'Enter at least one item.')
    row.items=items
    log(row,'Checklist changed',items.length+(items.length===1?' item':' items'))
  },
  marks(p,row,log) {
    check(row.items?.length && Array.isArray(p.marks) && p.marks.length===row.items.length,'Reload the checklist.')
    row.items=row.items.map(({text},i)=>{
      const result=p.marks[i]?.result||'', note=field(p.marks[i]?.note??'','the checklist notes',200,true)
      check(!result || Object.hasOwn(results,result))
      check(result!=='problem' || note,'Say what is wrong with "'+text+'".')
      return {text,result,note}
    })
    log(row,'Checklist saved',tally(row.items))
  }
}
export function changeList(p,row,log) {
  if(!Object.hasOwn(lists,p.action)) return false
  check(row.kind==='Inspection','Select an inspection.')
  lists[p.action](p,row,log)
  return true
}

export function checkClosure(row,rows,injuries=true) {
  check(!row.items?.some(i=>!i.result),'Answer every checklist item and save the checklist first.')
  const open=rows.filter(r=>r.source===row.id && r.status!=='Closed').map(r=>r.id)
  check(!open.length,'Close '+open.join(', ')+' first.')
  check((row.case?.severe??[]).every(s=>!['open','late'].includes(severeStatus(row.case,s).state)),
    injuries?'Settle the OSHA report first.':'Someone with injury access has to finish this incident first.')
}
