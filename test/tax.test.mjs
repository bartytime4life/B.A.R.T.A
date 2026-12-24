import test from 'node:test'
import assert from 'node:assert/strict'
import {years,incomeTax,businessDay,share,divide} from '../lib/tax.mjs'
import {calculate,zeros} from '../lib/calculate.mjs'
import {monthly,semiweekly,liabilities} from '../lib/deposits.mjs'
import {weeksIn} from '../public/domain.js'

const w4={status:'single',step2:false,exempt:false,credits:0,other:0,deductions:0,extra:0}
const tax={...w4,state:{method:'none'}}
const settings={futa:600,suta:2000,sutaBase:1400000}
const pay=(x={})=>calculate({payday:'2027-03-05',frequency:'biweekly',regular:true,pay:{kind:'hourly',rate:2000},tax,entry:{},weeks:[],deductions:[],ytd:zeros(),taken:{},settings,...x})
const week=(hours,x={})=>({start:'2027-02-15',hours:hours*100,rate:2000,...x})

test('each IRS bracket starts where the one below it ends',()=>{
  for(const [year,{standard,checkbox}] of Object.entries(years)) for(const [kind,set] of Object.entries({standard,checkbox}))
    for(const [status,rows] of Object.entries(set)) {
      assert.equal(rows.length,8)
      for(let i=1;i<8;i++) {
        const expected=rows[i-1].base+(rows[i].start-rows[i-1].start)*rows[i-1].rate/100
        // The IRS rounds the halved checkbox wages to a dollar, so its base can differ by some cents.
        assert.ok(Math.abs(rows[i].base-expected)<=(kind==='standard'?0:51),`${year} ${kind} ${status} row ${i}: ${rows[i].base} and ${expected}`)
      }
      if(kind==='checkbox') rows.forEach((r,i)=>assert.ok(Math.abs(r.rate-standard[status][i].rate)===0))
    }
})
test('Worksheet 1A by hand',()=>{
  // 2000.00 x 26 = 52000, less 8600 = 43400. 1280 + 12% of 22600 = 3992. 3992 / 26 = 153.54
  assert.equal(incomeTax('2027-03-05',200000,26,w4),15354)
  // 2026: 1240 + 12% of 23500 = 4060. / 26 = 156.15
  assert.equal(incomeTax('2026-03-06',200000,26,w4),15615)
  // Checkbox: no 8600. 52000: 2993.50 + 22% of 17687 = 6884.64. / 26 = 264.79
  assert.equal(incomeTax('2027-03-05',200000,26,{...w4,step2:true}),26479)
  // Joint, 2200 credits, 25 extra: 52000 - 12900 = 39100. 10% of 18800 = 1880 / 26 = 72.31, less 84.62, plus 25
  assert.equal(incomeTax('2027-03-05',200000,26,{...w4,status:'joint',credits:220000,extra:2500}),2500)
  assert.equal(incomeTax('2027-03-05',200000,26,{...w4,exempt:true,extra:2500}),0)
  assert.throws(()=>incomeTax('2028-01-07',200000,26,w4),/tax tables for 2026 and 2027/)
})
test('half a cent rounds up, both ways',()=>{
  assert.equal(divide(5,10),1)
  assert.equal(divide(4,10),0)
  assert.equal(divide(-5,10),-1)
  assert.equal(share(100,1450),1)
})
test('overtime counts each workweek by itself',()=>{
  const r=pay({weeks:[week(30),week(50)]})
  assert.deepEqual(r.lines.map(l=>[l.label,l.hours,l.amount]),[['Regular',7000,140000],['Overtime at 1.5',1000,30000]])
  assert.equal(r.qualified,10000)
})
test('late hours remember what was already paid for that week',()=>{
  const r=pay({regular:false,weeks:[week(5,{prior:3800})]})
  assert.deepEqual(r.lines.map(l=>[l.label,l.hours]),[['Regular',200],['Overtime at 1.5',300]])
})
test('overtime set by a state is paid but is not federal qualified overtime',()=>{
  const r=pay({weeks:[week(38,{overtime:400})]})
  assert.equal(r.gross,34*2000+4*3000)
  assert.equal(r.qualified,0)
})
test('a promised bonus raises overtime, as in the Labor Department example',()=>{
  // Fact Sheet 56C: $10 an hour, 43 hours and a $50 bonus means $16.74 of overtime premium.
  const r=pay({pay:{kind:'hourly',rate:1000},weeks:[week(43,{rate:1000})],entry:{workBonus:5000}})
  assert.equal(r.gross,43000+5000+1674)
  assert.equal(r.qualified,1674)
  assert.equal(pay({pay:{kind:'hourly',rate:1000},weeks:[week(43,{rate:1000})],entry:{bonus:5000}}).gross,43000+5000+1500)
})
test('Social Security stops at the wage base and Additional Medicare starts at $200,000',()=>{
  const salary={kind:'salary',rate:26000000}
  const r=pay({pay:salary,ytd:{...zeros(),ssWages:19000000,medicareWages:19500000,fit:1}})
  assert.equal(r.ssWages,230000)
  assert.equal(r.ss,14260)
  assert.equal(r.medicare,14500)
  assert.equal(r.additionalWages,500000)
  assert.equal(r.additional,4500)
  assert.equal(r.employerMedicare,14500)
  assert.equal(pay({pay:salary,ytd:{...zeros(),ssWages:19230000}}).ss,0)
})
test('unemployment tax stops at each wage base',()=>{
  const r=pay({weeks:[week(40)],ytd:{...zeros(),futaWages:680000,sutaWages:1390000}})
  assert.deepEqual([r.futaWages,r.futa,r.sutaWages,r.suta],[20000,120,10000,200])
})
test('each kind of deduction lowers the right taxes',()=>{
  const deductions=[{id:1,name:'Health',kind:'cafeteria',amount:10000},{id:2,name:'401(k)',kind:'deferral',percent:5000},{id:3,name:'Loan',kind:'after',amount:2500}]
  const r=pay({weeks:[week(40),week(40)],deductions})
  assert.deepEqual([r.gross,r.medicareWages,r.fitWages],[160000,150000,142000])
  assert.equal(r.net,160000-10000-8000-2500-r.fit-r.ss-r.medicare)
  const capped=pay({weeks:[week(40)],deductions:[{...deductions[1],limit:100000}],taken:{2:98000}})
  assert.equal(capped.deferral,2000)
  assert.throws(()=>pay({weeks:[week(1)],deductions}),/more than the pay/)
})
test('a bonus is held at 22% only after regular tax was held',()=>{
  const flat=pay({regular:false,entry:{bonus:100000},ytd:{...zeros(),fit:5000}})
  assert.equal(flat.fit,22000)
  assert.throws(()=>pay({regular:false,entry:{bonus:100000}}),/regular payroll/)
  // Too little regular pay for income tax: the bonus is taxed together with it.
  const together=pay({weeks:[week(10)],entry:{bonus:300000}})
  assert.equal(together.fit,incomeTax('2027-03-05',320000,26,w4))
})
test('amounts always add up',()=>{
  for(let hours=1;hours<=70;hours++) {
    const r=pay({pay:{kind:'hourly',rate:1733},weeks:[week(hours,{rate:1733}),week(hours/2,{rate:1733})],entry:{workBonus:777,reimbursement:1234},tax:{...tax,state:{method:'percent',percent:4950}},deductions:[{id:1,name:'401(k)',kind:'deferral',percent:3300}]})
    assert.equal(r.lines.reduce((n,l)=>n+l.amount,0),r.gross)
    assert.equal(r.net+r.fit+r.ss+r.medicare+r.additional+r.state+r.cafeteria+r.deferral+r.after,r.gross+r.reimbursement)
    for(const [k,v] of Object.entries(r)) if(typeof v==='number') assert.ok(Number.isInteger(v),k)
  }
})
test('workweeks belong to the period they end in',()=>{
  assert.deepEqual(weeksIn('2027-01-04','2027-01-17',1),['2027-01-04','2027-01-11'])
  assert.deepEqual(weeksIn('2027-01-01','2027-01-15',1),['2026-12-28','2027-01-04'])
  assert.deepEqual(weeksIn('2027-01-16','2027-01-31',1),['2027-01-11','2027-01-18','2027-01-25'])
})
test('deposit due dates move past weekends and Washington holidays',()=>{
  assert.equal(businessDay('2027-07-05'),false)
  assert.equal(businessDay('2027-12-31'),false)
  assert.equal(businessDay('2027-04-16'),false)
  assert.equal(businessDay('2027-11-26'),true)
  assert.equal(monthly('2027-04-30'),'2027-05-17')
  assert.equal(monthly('2026-12-18'),'2027-01-15')
  assert.equal(semiweekly('2027-03-05'),'2027-03-10') // Friday to Wednesday
  assert.equal(semiweekly('2027-03-09'),'2027-03-12') // Tuesday to Friday
  assert.equal(semiweekly('2027-07-02'),'2027-07-08') // Monday the 5th is a holiday
})
test('large liabilities are due the next business day, and small FUTA waits',()=>{
  const run=(id,payday,fit,futa=0)=>({id,payday,source:'payroll',states:{},totals:{...zeros(),fit,futa}})
  const big=liabilities([run(1,'2027-03-05',6000000),run(2,'2027-03-12',5000000),run(3,'2027-03-19',100)],'monthly')
  assert.deepEqual(big.map(d=>[d.due,d.amount,!!d.rush]),[['2027-03-15',11000000,true],['2027-04-15',100,false]])
  const futa=liabilities([run(1,'2027-02-05',0,40000),run(2,'2027-05-07',0,20000),run(3,'2027-08-06',0,100)],'monthly')
  assert.deepEqual(futa.map(d=>[d.due,d.amount]),[['2027-08-02',60000],['2028-01-31',100]])
  assert.deepEqual(liabilities([{...run(1,'2027-02-05',500),source:'service'}],'monthly'),[])
})
