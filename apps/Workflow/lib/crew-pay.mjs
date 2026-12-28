import {siteDate} from './report.mjs';

function check(v) {if(!v) throw Error('Check payroll scope, employee links, shift dates and complete allocation.');}
const natural=n=>Number.isSafeInteger(n)&&n>=0;

// Allocate the entire pay component once, including residual cents.
export function splitCents(cents,parts) {
  check(natural(cents)&&parts.length&&parts.every(p=>natural(p.hours)&&p.hours>0)&&
    new Set(parts.map(p=>p.id)).size===parts.length);
  const weight=parts.reduce((a,p)=>a+BigInt(p.hours),0n);
  const shares=parts.map(({hours,id})=>{
    const product=BigInt(hours)*BigInt(cents);
    return {id,amount:Number(product/weight),rest:product%weight};
  }).sort((a,b)=>a.rest===b.rest?(a.id<b.id?-1:1):a.rest>b.rest?-1:1);
  const extra=cents-shares.reduce((a,b)=>a+b.amount,0);
  return new Map(shares.map((s,i)=>[s.id,s.amount+(i<extra?1:0)]));
}

export function allocateCrew(plan,db,register,use) {
  const groups=new Map(),out=new Map(),mapped=new Map();
  const components=['gross','employerSs','employerMedicare','futa','suta','benefits'];
  for(const r of plan.runs) for(const row of r.rows) {
    if(row.kind!=='labor'||!row.data.crew) continue;
    const {run,crew}=row.data;
    check(register?.site===plan.site&&natural(run)&&run>0&&Array.isArray(crew)&&crew.length);
    const work=register.runs.find(x=>x.id===r.id);
    check(work?.state==='Complete'&&work.crew&&!work.expired&&work.job===r.job&&work.demand===r.demand&&
      new Set(work.intervals.flatMap(x=>(x.team??work.crew.team).map(t=>t.operator))).size===crew.length&&!out.has(r.id));
    const amount={hours:0,gross:0,employerSs:0,employerMedicare:0,futa:0,suta:0,benefits:0};
    out.set(r.id,amount);

    check(new Set(crew.map(x=>x.operator)).size===crew.length&&typeof plan.zone==='string');
    for(const {operator,employee,benefits} of crew) {
      const intervals=work.intervals.filter(x=>(x.team??work.crew.team).some(t=>t.operator===operator));
      const hours=Math.round(intervals.reduce((a,x)=>a+x.end-x.start,0)/36000);
      check(hours>0&&natural(employee)&&employee>0&&natural(benefits));
      check(!mapped.has(operator)||mapped.get(operator)===employee);
      for(const [other,id] of mapped) check(id!==employee||operator===other);
      mapped.set(operator,employee);
      const key='pay/'+run+'/'+employee;
      if(!groups.has(key)) {
        use(key);
        const record=db.prepare(`SELECT start,"end",result FROM runs r WHERE id=? AND kind='regular'
          AND status IN ('approved','paid') AND payday<=?
          AND NOT EXISTS(SELECT 1 FROM runs v WHERE v.reverses=r.id)`).get(run,plan.asOf);
        check(record);
        const list=JSON.parse(record.result).filter(p=>p.employee===employee);
        check(list.length===1);
        groups.set(key,{record,pay:{...list[0],benefits},parts:[]});
      }
      const {record,pay,parts}=groups.get(key);
      check(pay.benefits===benefits&&intervals.every(x=>x.end>x.start&&
        siteDate(plan.zone,new Date(x.start))>=record.start&&siteDate(plan.zone,new Date(x.end-1))<=record.end));
      parts.push({id:r.id,hours});amount.hours+=hours;
    }
  }
  for(const {pay,parts} of groups.values()) {
    check(parts.reduce((n,p)=>n+p.hours,0)===pay.hours);
    for(const k of components) for(const [id,n] of splitCents(pay[k],parts)) out.get(id)[k]+=n;
  }
  return out;
}
