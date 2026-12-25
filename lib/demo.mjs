// A made-up workshop with three finished paydays and one waiting for approval.
import {localDay,shift,weekday} from '../public/domain.js'

export function seed(store) {
  const add=(action,data={},actor='jordan')=>store.write({action,version:store.read().version,...data},actor)
  let monday=store.today()
  while(weekday(monday)!==1) monday=shift(monday,-1)
  // Start far enough back for four periods, inside the years that have tax tables.
  let first=shift(monday,-49)
  if(first<'2026-01-05') first='2026-01-05'
  if(first>'2027-10-04') first='2027-10-04'
  const long=shift(first,-364)
  add('settings',{name:'Smoky Hill Cycles',frequency:'biweekly',weekStart:1,schedule:'monthly',sole:true,futa:'0.6',suta:'1.75',sutaBase:'14000',
    provider:'adp',adpCode:'SHC',paychexClient:'0099SHC'},'demo')
  const people=[
    ['Maya Chen','Assembly lead','1001','hourly','27.50','joint',2200,'401(k)','deferral','percent','5'],
    ['Eli Brooks','Wheel builder','1002','hourly','23.00','single',0],
    ['Amara Lewis','Buyer','1003','salary','62400','head',2200,'Health plan','cafeteria','amount','85'],
    ['Theo Grant','Assembler','1004','hourly','19.75','single',0],
    ['Nora Patel','Controller','1005','salary','83200','joint',4400,'Health plan','cafeteria','amount','140'],
    ['Cal Reed','Driver','1006','hourly','21.25','single',0]
  ]
  people.forEach(([name,title,number,kind,rate,status,credits,deduction,when,basis,amount],i)=>{
    const employee=i+1
    add('employee',{name,title,number})
    add('pay',{employee,starts:long,kind,rate})
    add('tax',{employee,starts:long,status,credits,stateMethod:'percent',stateName:'Sample state',statePercent:'4.5'})
    add('leave',{employee,starts:long,pto:true,pto_balance:String(24+i*9),pto_every:'payroll',pto_earn:'3.08',pto_limit:'120',
      ...(kind==='hourly'?{sick:true,sick_balance:'12',sick_every:'worked',sick_earn:'1',sick_worked:'30',sick_limit:'48'}:{})})
    if(deduction) add('deduction',{employee,name:deduction,kind:when,basis,amount})
  })
  const hours=[[[42,40],[40,40],[38,41],[40,38]],[[40,44.5],[43,40],[40,40],[46,41.25]],[[40,40],[32,40],[40,39.5],[40,40]],[[36,38],[40,42],[40,40],[24,40]]]
  for(let n=0;n<4;n++) {
    const start=shift(first,n*14), end=shift(start,13), payday=shift(end,5)
    add('run',{kind:'regular',start,end,payday})
    const run=store.read().runs[0].id
    ;[1,2,4,6].forEach((employee,i)=>add('entry',{run,employee,weeks:[0,1].map(w=>({start:shift(start,7*w),hours:hours[i][n][w]})),
      ...(employee===4 && n===1?{pto:'8'}:{}),...(employee===2 && n===3?{workBonus:'150'}:{}),...(employee===6?{reimbursement:'38.40'}:{})}))
    if(n===3) add('pay',{employee:4,starts:start,kind:'hourly',rate:'20.50'})
    add('submit',{run})
    if(n===3) break
    add('approve',{run},'morgan')
    if(payday<=store.today()) add('paid',{run,day:payday,reference:'Checks '+(2040+n*6)+' to '+(2045+n*6)})
  }
}
