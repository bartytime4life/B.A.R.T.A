// One employee's pay for one run, from hours to take-home. Pure arithmetic: no
// database, no clock. Returns the amounts, or throws a Problem that stops the run.
import {need} from './problem.mjs'
import {periods,timeOff} from '../public/domain.js'
import {rules,divide,share,rate,additionalOver,futaBase,incomeTax} from './tax.mjs'

const fullWeek=4000
export const minimumWage=725
const exemptWeekly=68400

// Every amount that adds up over a year, a quarter or a run.
export const amounts=['gross','reimbursement','cafeteria','deferral','after','fitWages','ssWages','medicareWages',
  'additionalWages','futaWages','sutaWages','fit','ss','medicare','additional','state','net',
  'employerSs','employerMedicare','futa','suta','qualified','hours']
export const zeros=()=>Object.fromEntries(amounts.map(k=>[k,0]))
export function add(total,row,sign=1) {
  for(const k of amounts) total[k]+=sign*(row[k]??0)
  return total
}
export const withheld=r=>r.fit+r.ss+r.medicare+r.additional+r.state
export const employerTax=r=>r.employerSs+r.employerMedicare+r.futa+r.suta
export const federalDeposit=r=>r.fit+r.ss+r.medicare+r.additional+r.employerSs+r.employerMedicare

// weeks: [{start, hours, overtime, rate, prior}]. prior is hours already paid
// for that week, so late hours still earn overtime.
export function calculate({payday,frequency,regular,pay,tax,entry,weeks,deductions,ytd,taken,settings}) {
  const year=rules(payday), perYear=periods[frequency]
  need(pay,'Add pay details that start on or before this period.')
  need(tax,'Add Form W-4 details that start on or before the payday.')
  const lines=[], warnings=[]
  const line=(label,amount,hours,per)=>{ if(amount || hours) lines.push({label,amount,hours,rate:per}) }
  let qualified=0, worked=0, overtimeHours=0, federalOvertime=0

  if(pay.kind==='salary') {
    need(!weeks.some(w=>w.hours),'A salary already covers the hours worked. Clear them.')
    const full=divide(pay.rate,perYear)
    const amount=entry.salary??(regular?full:0)
    line(amount===full?'Salary':'Salary, adjusted',amount)
    // Time off is part of the salary. It is listed only to keep the balance right.
    for(const [key,label] of Object.entries(timeOff)) if(entry[key]) line(label+', in the salary',0,entry[key])
    if(divide(pay.rate,52)<exemptWeekly) warnings.push('This salary is under $684 a week, the usual federal floor for overtime-exempt work. Check whether overtime is owed.')
  } else {
    need(entry.salary===undefined,'Hourly pay has no salary amount.')
    for(const w of weeks) {
      if(!w.hours) continue
      const before=w.prior??0
      const federal=Math.max(0,before+w.hours-fullWeek)-Math.max(0,before-fullWeek)
      const overtime=Math.max(federal,w.overtime??0)
      need(overtime<=w.hours,'Overtime can’t be more than the hours worked.')
      line('Regular',divide((w.hours-overtime)*w.rate,100),w.hours-overtime,w.rate)
      line('Overtime at 1.5',divide(overtime*w.rate*3,200),overtime,divide(w.rate*3,2))
      qualified+=divide(federal*w.rate,200)
      worked+=w.hours
      overtimeHours+=overtime
      federalOvertime+=federal
      if(before+w.hours>8000) warnings.push('More than 80 hours in the week of '+w.start+'.')
    }
    for(const [key,label] of Object.entries(timeOff)) if(entry[key]) line(label,divide(entry[key]*pay.rate,100),entry[key],pay.rate)
    if(pay.rate<minimumWage || weeks.some(w=>w.hours && w.rate<minimumWage)) warnings.push('The rate is under the federal minimum wage of $7.25.')
  }

  // A bonus promised for work raises the regular rate, so it adds half-time on
  // overtime hours. It is spread by hours over the weeks in the run.
  line('Bonus',entry.bonus??0)
  line('Bonus for work',entry.workBonus??0)
  if(entry.workBonus && overtimeHours) {
    line('Overtime on bonus',divide(entry.workBonus*overtimeHours,2*worked))
    qualified+=divide(entry.workBonus*federalOvertime,2*worked)
  }
  const merged=[]
  for(const l of lines) {
    const same=merged.find(m=>m.label===l.label && m.rate===l.rate)
    if(same) { same.amount+=l.amount; same.hours=(same.hours??0)+(l.hours??0) } else merged.push({...l})
  }
  const gross=lines.reduce((n,l)=>n+l.amount,0)
  const bonus=lines.filter(l=>/bonus/i.test(l.label)).reduce((n,l)=>n+l.amount,0)
  const reimbursement=entry.reimbursement??0

  const held=deductions.map(d=>{
    let amount=d.percent?share(gross,d.percent):gross?d.amount:0
    if(d.limit) amount=Math.min(amount,Math.max(0,d.limit-(taken[d.id]??0)))
    return {id:d.id,name:d.name,kind:d.kind,amount}
  }).filter(d=>d.amount)
  const total=kind=>held.filter(d=>d.kind===kind).reduce((n,d)=>n+d.amount,0)
  const cafeteria=total('cafeteria'), deferral=total('deferral'), after=total('after')
  need(cafeteria+deferral<=gross,'Deductions before tax are more than the pay. Lower them for this run.')

  const covered=gross-cafeteria, fitWages=covered-deferral
  const ssWages=Math.min(covered,Math.max(0,year.ssBase-ytd.ssWages))
  const additionalWages=Math.max(0,ytd.medicareWages+covered-additionalOver)-Math.max(0,ytd.medicareWages-additionalOver)
  const futaWages=settings.futa?Math.min(covered,Math.max(0,futaBase-ytd.futaWages)):0
  const sutaWages=settings.suta?Math.min(covered,Math.max(0,settings.sutaBase-ytd.sutaWages)):0

  // The flat 22% needs income tax held from regular pay before. Otherwise a bonus
  // is taxed together with the regular pay beside it.
  const bonusWages=Math.min(bonus,fitWages)
  need(bonus<=100000000,'A bonus over $1 million has its own tax rule. Ask your accountant.')
  let fit=incomeTax(payday,fitWages-bonusWages,perYear,tax)
  if(bonusWages && !tax.exempt) {
    if(fit>0 || ytd.fit>0) fit+=share(bonusWages,rate.supplemental)
    else {
      need(fitWages>bonusWages,'No income tax has been held for this person this year. Pay the bonus in a regular payroll.')
      fit=incomeTax(payday,fitWages,perYear,tax)
    }
  }
  if(!gross) fit=0
  const ss=share(ssWages,rate.ss), medicare=share(covered,rate.medicare), additional=share(additionalWages,rate.additional)
  const state=!gross || tax.state.method==='none'?0:tax.state.method==='percent'?share(fitWages,tax.state.percent):tax.state.amount

  const disposable=gross-fit-ss-medicare-additional-state
  const net=disposable-cafeteria-deferral-after+reimbursement
  need(net>=0,'Taxes and deductions are more than the pay. Lower a deduction for this run.')
  if(after*4>disposable && after) warnings.push('Deductions after tax are over a quarter of disposable pay. Check the legal limit if any is a garnishment.')

  return {lines:merged,deductions:held,warnings,gross,reimbursement,cafeteria,deferral,after,fitWages,ssWages,
    medicareWages:covered,additionalWages,futaWages,sutaWages,fit,ss,medicare,additional,state,stateName:tax.state.name??'',net,
    employerSs:ss,employerMedicare:medicare,futa:share(futaWages,settings.futa),suta:share(sutaWages,settings.suta),
    qualified,hours:worked}
}
