// Files for payroll services, accounting programs and the bank. Each one leaves
// out what the receiver has no use for, and none holds a Social Security or bank number.
import {need} from './problem.mjs'
import {csv,plain,shift,timeOff,taxName} from '../public/domain.js'
import {withheld,employerTax} from './calculate.mjs'
import {accountNames} from './store.mjs'

const hours=n=>n?plain(n):''
const us=day=>day.slice(5,7)+'/'+day.slice(8,10)+'/'+day.slice(0,4)

// Debits are positive, credits negative. The lines always add up to zero.
export function journal(run,accounts) {
  const t=run.totals
  const lines=[
    ['wages','Gross pay',t.gross],
    ['taxes','Employer payroll taxes',employerTax(t)],
    ['reimbursement','Reimbursed expenses',t.reimbursement],
    ['liabilities','Taxes withheld from employees',-withheld(t)],
    ['liabilities','Employer payroll taxes owed',-employerTax(t)],
    ['liabilities','Other deductions owed',-(t.cafeteria+t.deferral+t.after)],
    ['cash','Net pay',-t.net]
  ].filter(l=>l[2]).map(([key,label,amount])=>({code:accounts[key],account:accountNames[key],label,amount}))
  need(lines.reduce((n,l)=>n+l.amount,0)===0,'The journal does not balance. Nothing was exported.',500)
  return lines
}
const title=run=>(run.kind==='reversal'?'Payroll reversal ':'Payroll ')+run.start+' to '+run.end+' (#'+run.id+')'

// Hours by employee. Salaries are left to the payroll service, which already knows them.
function work(run) {
  return run.result.map(row=>{
    const sum=label=>row.lines.filter(l=>l.label===label).reduce((n,l)=>n+(l.hours??0),0)
    const pay=label=>row.lines.filter(l=>l.label===label).reduce((n,l)=>n+l.amount,0)
    const codes={regular:sum('Regular'),overtime:sum('Overtime at 1.5')}
    for(const [key,label] of Object.entries(timeOff)) codes[key]=sum(label)
    return {row,codes,bonus:pay('Bonus')+pay('Bonus for work')+pay('Overtime on bonus'),reimbursement:row.reimbursement}
  }).filter(w=>Object.values(w.codes).some(Boolean) || w.bonus || w.reimbursement)
}
function numbered(run,service) {
  const list=work(run)
  const missing=list.filter(w=>!w.row.number).map(w=>w.row.name)
  need(!missing.length,'Add the '+service+' number for '+missing.join(', ')+' under People, then return and submit the payroll again.')
  need(list.length,'This payroll has no hours, bonuses or reimbursements to send.')
  return list
}

const ledgerHeader=['Date','Description','Account code','Account','Line','Debit','Credit']
const makers={
  // One row per person. Each extra kind of hours or earnings takes another row.
  adp(run,s) {
    need(s.adpCode,'Enter the ADP company code in Settings.')
    const day=run.payday.replaceAll('-','').slice(2)
    const rows=[['Co Code','Batch ID','File #','Temp Dept','Temp Rate','Reg Hours','O/T Hours','Hours 3 Code','Hours 3 Amount','Earnings 5 Code','Earnings 5 Amount']]
    for(const w of numbered(run,'ADP file')) {
      const off=Object.keys(timeOff).filter(k=>w.codes[k]).map(k=>[s.codes[k],hours(w.codes[k])])
      const extra=[['bonus',w.bonus],['reimbursement',w.reimbursement]].filter(e=>e[1]).map(([k,n])=>[s.codes[k],plain(n)])
      for(let i=0;i<Math.max(1,off.length,extra.length);i++)
        rows.push([s.adpCode,day,w.row.number,'','',i?'':hours(w.codes.regular),i?'':hours(w.codes.overtime),...(off[i]??['','']),...(extra[i]??['',''])])
    }
    return ['PR'+s.adpCode.padEnd(3,'_')+'EPI.csv',rows]
  },
  // The first twelve columns of the Standard Payroll Import, in its order.
  paychex(run,s) {
    need(s.paychexClient,'Enter the Paychex client ID in Settings.')
    const rows=[['Client ID','Worker ID','Org','Job Number','Pay Component','Rate','Rate Number','Hours','Units','Line Date','Amount','Check Seq Number']]
    for(const w of numbered(run,'Paychex worker')) {
      const put=(component,time,amount)=>rows.push([s.paychexClient,w.row.number,'','',component,'','',time,'','',amount,'1'])
      for(const [k,n] of Object.entries(w.codes)) if(n) put(s.codes[k],plain(n),'')
      if(w.bonus) put(s.codes.bonus,'',plain(w.bonus))
      if(w.reimbursement) put(s.codes.reimbursement,'',plain(w.reimbursement))
    }
    return ['paychex-hours-'+run.payday+'.csv',rows]
  },
  // For Gusto's Smart Import, and services that let you match columns yourself.
  hours(run) {
    const list=work(run)
    need(list.length,'This payroll has no hours, bonuses or reimbursements to send.')
    return ['hours-'+run.payday+'.csv',[['Employee ID','Employee name','Pay period start','Pay period end','Regular hours','Overtime hours','PTO hours','Sick hours','Holiday hours','Bonus','Reimbursement'],
      ...list.map(w=>[w.row.number,w.row.name,run.start,run.end,...Object.values(w.codes).map(hours),w.bonus?plain(w.bonus):'',w.reimbursement?plain(w.reimbursement):''])]]
  },
  ledger(run,s) {
    return ['ledger-journal-'+run.payday+'.csv',[ledgerHeader,
      ...journal(run,s.accounts).map(l=>[run.payday,title(run),l.code,l.account,l.label,l.amount>0?plain(l.amount):'',l.amount<0?plain(-l.amount):''])]]
  },
  quickbooks(run,s) {
    return ['quickbooks-journal-'+run.payday+'.csv',[['Journal No.','Journal Date','Account Name','Journal/Description','Debits','Credits'],
      ...journal(run,s.accounts).map(l=>['PY'+String(run.id).padStart(4,'0'),us(run.payday),l.account,title(run)+' · '+l.label,l.amount>0?plain(l.amount):'',l.amount<0?plain(-l.amount):''])]]
  },
  xero(run,s) {
    return ['xero-journal-'+run.payday+'.csv',[['*Narration','*Date','Description','*AccountCode','*TaxRate','*Amount'],
      ...journal(run,s.accounts).map(l=>[title(run),us(run.payday),l.label,l.code,'Tax Exempt',l.amount/100])]]
  },
  payments(run) {
    return ['payments-'+run.payday+'.csv',[['Pay on','Employee number','Employee name','Net pay'],...run.result.map(r=>[run.payday,r.number,r.name,plain(r.net)])]]
  },
  register(run) {
    return ['register-'+run.payday+'.csv',[['Employee number','Employee name','Hours','Gross pay','Pre-tax deductions','Federal income tax','Social Security','Medicare','Additional Medicare','State income tax','After-tax deductions','Reimbursement','Net pay','Employer taxes'],
      ...run.result.map(r=>[r.number,r.name,plain(r.hours),...[r.gross,r.cafeteria+r.deferral,r.fit,r.ss,r.medicare,r.additional,r.state,r.after,r.reimbursement,r.net,employerTax(r)].map(plain)])]]
  }
}
// Hours may go out before approval, because the service pays from them.
const early=['adp','paychex','hours','register']
export function exportRun(run,type,settings) {
  need(Object.hasOwn(makers,type),'Choose a file.')
  need(run.result,'Submit the payroll first.')
  need(['approved','paid'].includes(run.status) || run.status==='review' && early.includes(type),'Approve the payroll before making this file.')
  need(run.kind!=='reversal' || ['ledger','quickbooks','xero','register'].includes(type),'A reversal has no hours or payments to send.')
  const [name,rows]=makers[type](run,settings)
  if(run.sole && !['adp','paychex','hours','quickbooks','xero','ledger'].includes(type)) rows.push([],['Prepared and approved by one person (sole-operator mode)'])
  return {name,text:csv(rows)}
}
// A tax payment settles what the paydays added to taxes owed. The number keeps two equal payments apart in Ledger.
export function exportDeposit(owed,id,{accounts}) {
  const tax=owed.find(d=>d.payments.some(p=>p.id===id)), paid=tax?.payments.find(p=>p.id===id)
  need(paid,'Choose a recorded tax payment.')
  const title='Payroll tax payment: '+taxName(tax)+' (#T'+id+')', amount=plain(paid.amount)
  const line=(key,label,debit,credit)=>[paid.day,title,accounts[key],accountNames[key],label,debit,credit]
  return {name:'ledger-tax-payment-'+paid.day+'-'+id+'.csv',text:csv([ledgerHeader,line('liabilities','Payroll tax paid',amount,''),line('cash','Payment to the agency','',amount)])}
}
export function exportYear(people,year) {
  need(people?.length,'No amounts for that year.')
  return {name:'year-totals-'+year+'.csv',text:csv([['Employee number','Employee name','W-2 box 1 Wages','Box 2 Federal income tax','Box 3 Social Security wages','Box 4 Social Security tax','Box 5 Medicare wages','Box 6 Medicare tax','Box 12 TT Qualified overtime','Retirement deferrals','State income tax'],
    ...people.map(({name,number,total:t})=>[number,name,...[t.fitWages,t.fit,t.ssWages,t.ss,t.medicareWages,t.medicare+t.additional,t.qualified,t.deferral,t.state].map(plain)])])}
}
