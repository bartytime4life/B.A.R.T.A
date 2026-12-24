// What is owed to tax agencies, grouped by the day it is due.
import {shift,weekday,monthEnd} from '../public/domain.js'
import {addBusinessDays,nextBusinessDay} from './tax.mjs'
import {federalDeposit} from './calculate.mjs'

const nextDay=10000000
const quarterEnd=day=>monthEnd(day.slice(0,5)+String(Math.ceil(+day.slice(5,7)/3)*3).padStart(2,'0')+'-01')

// Wednesday to Friday paydays close on Friday, Saturday to Tuesday ones on Tuesday.
export function semiweekly(payday) {
  let close=payday
  while(![2,5].includes(weekday(close))) close=shift(close,1)
  return addBusinessDays(close,3)
}
export function monthly(payday) {
  return nextBusinessDay(shift(monthEnd(payday),15))
}
export function liabilities(runs,schedule) {
  const groups=new Map()
  function put(key,kind,due,run,amount) {
    if(!groups.has(key)) groups.set(key,{key,kind,due,amount:0,runs:[]})
    const g=groups.get(key)
    g.amount+=amount
    if(!g.runs.includes(run.id)) g.runs.push(run.id)
    return g
  }
  const open=new Map(), unemployment=new Map()
  const own=runs.filter(r=>r.source==='payroll').toSorted((a,b)=>a.payday.localeCompare(b.payday) || a.id-b.id)
  for(const run of own) {
    const {payday,totals}=run, quarter=quarterEnd(payday)
    const due=schedule==='semiweekly'?semiweekly(payday):monthly(payday)
    const span=due+'/'+quarter
    // Reaching $100,000 closes the group early and makes it due the next business day.
    const part=open.get(span)??0
    const g=put('federal:'+span+(part?':'+part:''),'federal',due,run,federalDeposit(totals))
    if(g.amount>=nextDay) {
      g.due=addBusinessDays(payday,1)
      g.rush=true
      open.set(span,part+1)
    }
    if(totals.state) for(const [name,amount] of Object.entries(run.states)) put('state:'+name+':'+payday.slice(0,7),'state',null,run,amount).name=name
    if(totals.suta) put('suta:'+quarter,'suta',null,run,totals.suta)
    if(totals.futa) {
      const list=unemployment.get(payday.slice(0,4))??new Map()
      unemployment.set(payday.slice(0,4),list)
      const q=list.get(quarter)??{amount:0,runs:[]}
      q.amount+=totals.futa
      q.runs.push(run.id)
      list.set(quarter,q)
    }
  }
  // FUTA waits until more than $500 has built up, or the year ends.
  for(const list of unemployment.values()) {
    let carried={amount:0,runs:[]}
    const ends=[...list.keys()].sort()
    for(const [i,quarter] of ends.entries()) {
      const q=list.get(quarter)
      carried={amount:carried.amount+q.amount,runs:[...carried.runs,...q.runs]}
      if(carried.amount<=50000 && i<ends.length-1) continue
      const closing=carried.amount>50000?quarter:quarter.slice(0,4)+'-12-31'
      groups.set('futa:'+closing,{key:'futa:'+closing,kind:'futa',due:nextBusinessDay(monthEnd(shift(closing,1))),...carried})
      carried={amount:0,runs:[]}
    }
  }
  return [...groups.values()].filter(g=>g.amount).sort((a,b)=>(a.due??'9').localeCompare(b.due??'9'))
}
