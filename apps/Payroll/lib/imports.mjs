// Reads two kinds of spreadsheet: hours from a time clock or portal, and the
// register a payroll service makes after a run.
import {need} from './problem.mjs'
import {decimal} from './fields.mjs'
import {parseCsv,shift,weekday} from '../public/domain.js'

const plain=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
function table(text,columns,required) {
  let rows
  try { rows=parseCsv(text) } catch(e) { need(false,e.message) }
  const [head=[],...body]=rows
  const names=head.map(plain), at={}
  for(const [key,options] of Object.entries(columns)) {
    const found=names.flatMap((name,i)=>options.includes(name)?[i]:[])
    need(found.length<2,'Two columns could be '+options[0]+'. Remove one.')
    if(found.length) at[key]=found[0]
  }
  for(const key of required) need(at[key]!==undefined,'Add a column named '+columns[key][0]+'.')
  need(at.number!==undefined || at.name!==undefined,'Add a column named employee number or employee name.')
  need(body.length && body.length<=2000,'The file needs 1 to 2,000 rows under the headings.')
  return body.map((row,i)=>({line:i+2,get:key=>at[key]===undefined?undefined:(row[at[key]]??'').replace(/^'(?=\s*[=+@-])/,'')}))
}
const who={number:['employee number','employee id','worker id','file','file number','emp id'],name:['employee name','employee','name']}

function match(people,row) {
  const number=row.get('number'), name=row.get('name')
  const found=number?people.filter(p=>p.number===number):people.filter(p=>name && plain(p.name)===plain(name))
  need(found.length===1,'Line '+row.line+': '+(found.length?'more than one person is':'nobody is')+' '+(number || name || 'named')+'.')
  return found[0]
}
function day(value,line) {
  const us=/^(\d{1,2})\/(\d{1,2})\/(20\d\d)$/.exec(value??'')
  const iso=us?us[3]+'-'+us[1].padStart(2,'0')+'-'+us[2].padStart(2,'0'):value
  need(/^20\d\d-\d\d-\d\d$/.test(iso??'') && Number.isFinite(Date.parse(iso)) && shift(iso,0)===iso,'Line '+line+': check the date.')
  return iso
}

// One row per person and day, or per person and week. Hours in a week add up.
export function readHours(text,people,weeks,weekStart) {
  const rows=table(text,{...who,date:['date','week','week start','work date','day'],hours:['hours','regular hours','total hours','hours worked'],
    overtime:['overtime','overtime hours','ot hours'],type:['type','pay type','earning type']},['date','hours'])
  const separate=/regular/i.test(parseCsv(text)[0].find(h=>['regular hours','hours','total hours','hours worked'].includes(plain(h)))??'')
  const typed=rows[0].get('type')!==undefined
  const found=new Map()
  for(const row of rows) {
    const id=match(people,row).id
    if(!found.has(id)) found.set(id,{weeks:new Map()})
    const person=found.get(id)
    let start=day(row.get('date'),row.line)
    while(weekday(start)!==weekStart) start=shift(start,-1)
    need(weeks.includes(start),'Line '+row.line+': '+row.get('date')+' is in a workweek that doesn’t end in this period.')
    const hours=decimal(row.get('hours'),'the hours on line '+row.line,{max:16800})
    const overtime=decimal(row.get('overtime'),'the overtime on line '+row.line,{max:16800})
    const type=plain(row.get('type')??'')
    const off={pto:'pto','paid time off':'pto',vacation:'pto',sick:'sick',holiday:'holiday'}[type]
    need(off || ['','regular','work','worked'].includes(type),'Line '+row.line+': use Regular, PTO, Sick or Holiday as the type.')
    if(off) { person[off]=(person[off]??0)+hours; continue }
    const week=person.weeks.get(start)??{hours:0,overtime:0}
    // "Regular hours" leaves overtime out. "Hours" already includes it.
    week.hours+=hours+(separate?overtime:0)
    week.overtime+=overtime
    person.weeks.set(start,week)
  }
  const show=n=>(n/100).toFixed(2)
  return new Map([...found].map(([id,p])=>[id,{
    weeks:[...p.weeks].map(([start,w])=>({start,hours:show(w.hours),overtime:show(w.overtime)})),
    // A file with a Type column says everything about time off, so what it leaves out is cleared.
    ...Object.fromEntries(['pto','sick','holiday'].filter(k=>p[k] || typed).map(k=>[k,show(p[k]??0)]))
  }]))
}

export const registerFields=['gross','fit','ss','medicare','additional','state','net','employer']
export function readRegister(text,result) {
  const rows=table(text,{...who,gross:['gross','gross pay','gross earnings','total gross'],
    fit:['federal income tax','federal tax','fit','federal withholding'],ss:['social security','social security employee','ss','oasdi'],
    medicare:['medicare','medicare employee'],additional:['additional medicare','additional medicare tax'],
    state:['state income tax','state tax','sit','state withholding'],net:['net','net pay','take home','check amount'],
    employer:['employer taxes','employer tax','total employer taxes']},['gross','net'])
  const seen=new Set()
  return rows.map(row=>{
    const person=match(result,row)
    need(!seen.has(person.employee),'Line '+row.line+': '+person.name+' is listed twice.')
    seen.add(person.employee)
    return {employee:person.employee,...Object.fromEntries(registerFields.filter(k=>row.get(k)!==undefined)
      .map(k=>[k,decimal(row.get(k),k+' on line '+row.line,{negative:true})]))}
  })
}

// The year so far for people who were paid elsewhere first: one row per person, from the old system's year-to-date report.
export const openingColumns={gross:['gross pay','gross','gross wages','total gross'],
  fitWages:['wages for income tax','federal taxable wages','taxable wages','box 1'],
  fit:['federal income tax','federal tax','fit','federal withholding','box 2'],
  ssWages:['social security wages','ss wages','box 3'],ss:['social security tax','social security','ss','oasdi','box 4'],
  medicareWages:['medicare wages','box 5'],medicare:['medicare tax','medicare','box 6'],
  additional:['additional medicare tax','additional medicare'],
  futaWages:['federal unemployment wages','futa wages'],sutaWages:['state unemployment wages','suta wages'],
  state:['state income tax','state tax','sit','state withholding'],deferral:['retirement deferrals','retirement','401k','401 k'],
  qualified:['overtime premium','qualified overtime']}
export function readOpenings(text,people) {
  const rows=table(text,{...who,...openingColumns},['gross'])
  const seen=new Set()
  return rows.map(row=>{
    const person=match(people,row)
    need(!seen.has(person.id),'Line '+row.line+': '+person.name+' is listed twice.')
    seen.add(person.id)
    // A column that is missing, or a cell left empty, counts as nothing.
    return {employee:person.id,name:person.name,data:Object.fromEntries(Object.keys(openingColumns).map(k=>
      [k,(row.get(k)??'').trim()?decimal(row.get(k).trim().replace(/^\$/,'').replaceAll(',',''),openingColumns[k][0]+' on line '+row.line):0]))}
  })
}
