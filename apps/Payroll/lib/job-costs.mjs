// Local, non-posting allocations. Each input unit belongs to one approved component.
import {createHash} from 'node:crypto'
import {employerTax} from './calculate.mjs'
import {need,Problem} from './problem.mjs'
import {csv,parseCsv} from '../public/domain.js'

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const header=['Component','Job','Department','Center','Class','Units','Evidence']
const code=v=>typeof v==='string' && /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,47}$/.test(v)

export function basis(workspace,r) {
  need(['approved','paid'].includes(r.status) && r.approved_at && r.source==='payroll' && !r.reverses,
    'Choose an approved in-house payroll.')
  const source=hash([workspace,r.id,r.approved_at,r.result])
  const components=[]
  for(const [personIndex,person] of r.result.entries()) {
    const worker=hash([workspace,person.employee]).slice(0,24)
    let gross=0
    function add(label,cents,hours=0) {
      need(Number.isSafeInteger(cents) && cents>=0 && Number.isSafeInteger(hours) && hours>=0,'Review the payroll components.')
      if(!cents && !hours) return
      const key=source.slice(0,16)+'-'+(components.length+1)
      components.push({personIndex,worker,key,label,cents,unit:hours?'hundredths of an hour':'cents',units:hours||cents})
    }
    for(const line of person.lines) {
      gross+=line.amount
      if(line.amount || ['Regular','Overtime at 1.5'].includes(line.label)) add(line.label,line.amount,line.hours)
    }
    need(gross===person.gross,'Earnings do not reconcile.')
    add('Employer taxes',employerTax(person))
    add('Reimbursement',person.reimbursement)
  }
  const total=components.reduce((sum,c)=>sum+c.cents,0)
  need(components.length && Number.isSafeInteger(total) &&
    total===r.totals.gross+employerTax(r.totals)+r.totals.reimbursement,'Review the expense total.')
  return {schema:1,source,run:r.id,start:r.start,end:r.end,payday:r.payday,approvedAt:r.approved_at,
    components,total,template:csv([header,...components.map(c=>[c.key,'','','','',c.units,''])])}
}

export function distribute(b,input) {
  need(typeof input==='string' && input.length<=350000,'Paste a completed allocation sheet.')
  let rows
  try { rows=parseCsv(input) } catch { throw new Problem('Review the CSV quotation marks.') }
  need(JSON.stringify(rows.shift())===JSON.stringify(header),'Keep the original seven column headings.')
  const groups=new Map(b.components.map(c=>[c.key,[]])), seen=new Set()
  for(const row of rows) {
    const [key,job,department,center,kind,value,evidence]=row
    need(row.length===7 && groups.has(key),'Unknown payroll component or column count.')
    need([job,department,center,evidence].every(code) && ['direct','indirect'].includes(kind),
      'Use short reference codes and direct or indirect for each line.')
    const id=JSON.stringify([key,job,department,center,kind])
    need(!seen.has(id),'Combine duplicate destinations for one component.')
    seen.add(id)
    need(/^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value)),'Units must be positive whole numbers.')
    groups.get(key).push({id,key,job,department,center,kind,evidence,units:Number(value)})
  }
  const lines=[]
  for(const c of b.components) {
    const parts=groups.get(c.key), total=BigInt(c.units)
    need(parts.reduce((s,p)=>s+BigInt(p.units),0n)===total,'Units must match '+c.key+' exactly.')
    let left=c.cents
    const ranked=parts.map(p=>{
      const scaled=BigInt(c.cents)*BigInt(p.units)
      p.cents=Number(scaled/total)
      left-=p.cents
      return {p,rest:scaled%total}
    }).sort((a,b)=>a.rest===b.rest?(a.p.id<b.p.id?-1:1):a.rest>b.rest?-1:1)
    for(const {p} of ranked.slice(0,left)) p.cents++
    for(const {id,...part} of parts.sort((a,b)=>a.id<b.id?-1:1)) lines.push(part)
  }
  need(lines.reduce((s,p)=>s+p.cents,0)===b.total,'Allocation does not reconcile.')
  return lines
}
