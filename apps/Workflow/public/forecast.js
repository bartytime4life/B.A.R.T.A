// All cutoffs use elapsed UTC minutes. Job windows are half-open. A receipt
// usable at the instant of issue can cover that issue.
const minuteMs=60000;
const stamp=(s,m)=>Date.parse(s.start)+m*minuteMs;
const sumBy=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0);
function forecastAssert(ok,reason) { if(!ok) throw Error(reason); }

// Retain original demand even if the disrupted scheduler drops a batch.
// Pool only identical parts within a facility. Never move a reservation.
export function supplyCurve(s,r) {
  const groups=new Map();
  function add(site,part,at,delta) {
    const key=site+'/'+part;
    if(!groups.has(key)) groups.set(key,{site,part,ticks:new Map()});
    const {ticks}=groups.get(key);
    ticks.set(at,(ticks.get(at)||0)+delta);
  }
  for(const lot of r.plan.lots) if(['stock','confirmed'].includes(lot.state) && lot.at<=s.horizon)
    add(lot.site,lot.part,lot.at,lot.qty-lot.reserved);
  for(const job of r.base.jobs) for(const d of job.draws) add(job.site,d.part,job.steps[0].start,-d.qty);
  return [...groups.values()].map(({site,part,ticks})=>{
    let balance=0,first=null,peak=0;
    const points=[...ticks.entries()].sort(([a],[b])=>a-b).map(([at,delta])=>{
      balance+=delta;
      if(balance<0 && first===null) first=at;
      peak=Math.max(peak,-balance);
      return {at,balance};
    });
    return {site,part,points,first,peak};
  }).sort((a,b)=>(a.first??Infinity)-(b.first??Infinity));
}

// Measure one full-lot expedite against the same frozen jobs. Never
// attribute a rescue to freight if a press or another material blocks it.
export function decision(s,r,lot,asOf,lead,fee,rate) {
  const c=r.changes.find(x=>x.lot===lot);
  if(!c || c.firstNeed===null) return null;
  for(const n of [lead,fee,rate]) forecastAssert(n===null || (Number.isSafeInteger(n)&&n>=0&&n<=1000000),'Use whole nonnegative values up to 1,000,000.');
  const jobs=r.base.jobs.filter(j=>j.arrival<=j.due &&
    j.draws.some(d=>d.lot===lot && j.steps[0].start<c.available) &&
    !j.draws.some(d=>r.changes.some(x=>x.lot!==lot && x.lot===d.lot && j.steps[0].start<x.available)) &&
    !j.steps.some(op=>r.windows.some(w=>op.machine===w.machine && op.start<w.right && op.end>w.left)));
  const needAt=stamp(s,c.firstNeed);
  const deadline=lead===null?null:needAt-lead*minuteMs;
  const option=(label,wait)=>{
    const at=wait===null||lead===null?null:asOf+(wait+lead)*minuteMs;
    const rescued=wait===null?0:at===null?null:sumBy(jobs,j=>stamp(s,j.steps[0].start)>=at?j.qty:0);
    return {label,wait,at,rescued,onTime:rescued===null?null:r.hold+rescued,
      cost:wait===null?0:fee,protectedValue:rate===null||rescued===null?null:rescued*rate};
  };
  const spans=s.people.flatMap(p=>p.shifts).sort(([a,b],[c,d])=>a-c||b-d);
  const active=spans.find(([a,b])=>stamp(s,a)<=asOf && stamp(s,b)>asOf);
  const next=Math.min(...spans.filter(([a])=>!active||a>=active[1]).map(([a])=>stamp(s,a)).filter(t=>t>asOf));
  const options=[option('Act now',0),option('In 1 hour',60),
    ...(Number.isFinite(next)?[option('Next shift',(next-asOf)/minuteMs)]:[]),option('Next day',1440),
    option('In 3 days',4320),option('In 7 days',10080),option('No action',null)];
  for(const row of options) row.waitExposure=options[0].protectedValue===null?null:
    options[0].protectedValue-row.protectedValue;
  return {lot,po:c.po,site:c.site,part:c.part,quantity:c.qty,notice:c.seq,needAt,deadline,
    remaining:deadline===null?null:Math.floor((deadline-asOf)/minuteMs),lead,fee,rate,options,
    orders:[...new Set(jobs.map(j=>j.order))]};
}

export function forecast(s,r,now,settings={}) {
  forecastAssert(Number.isSafeInteger(now) && now<=stamp(s,s.horizon),'Check the forecast clock.');
  const from=(now-stamp(s,0))/minuteMs;
  const shifts=[...new Map(s.people.flatMap(p=>p.shifts).map(w=>[w.join('/'),w])).values()]
    .sort(([a,b],[c,d])=>a-c||b-d);
  const current=shifts.find(([a,b])=>a<=from && from<b);
  const next=shifts.find(([a])=>a>from && (!current || a>=current[1]));
  const curves=supplyCurve(s,r);
  const windows=[];
  function window(label,a,b) {
    if(b===undefined || a>=s.horizon || b<0) {windows.push({label,coverage:'unknown'});return;}
    const end=Math.min(b,s.horizon),begin=Math.max(0,a);
    // A due time on a shift boundary belongs to the finishing shift.
    const orders=r.plan.orders.filter(o=>(o.due>begin || (begin===0 && o.due===0)) && o.due<=end);
    const late=sumBy(orders,o=>o.late+o.unplanned);
    const demand=sumBy(orders,o=>o.qty);
    const capacity=sumBy(r.plan.jobs,j=>sumBy(j.steps,x=>Math.max(0,Math.min(end,x.end)-Math.max(begin,x.start))));
    const stock=curves.map(c=>({part:c.part,site:c.site,balance:c.points.findLast(p=>p.at<=end)?.balance??0}));
    windows.push({label,coverage:b>s.horizon||a<0?'partial':'full',start:stamp(s,begin),end:stamp(s,end),
      demand,late,capacity,stock,orders:orders.map(o=>o.id)});
  }
  window('Current shift',from,current?.[1]);
  window('Next shift',next?.[0],next?.[1]);
  for(const hours of [24,72,168,336,720,1440,2160])
    window(hours<=72?hours+' hours':hours/24+' days',from,from+hours*60);
  const qualifications=s.people.flatMap(p=>p.skills.filter(q=>q.passed && q.until>from && q.until<s.horizon)
    .map(q=>({site:p.site,employee:p.id,skill:q.id,until:stamp(s,q.until)}))).sort((a,b)=>a.until-b.until);
  const outages=s.machines.flatMap(m=>[...m.down,...r.windows.filter(w=>w.machine===m.id).map(w=>[w.left,w.right])]
    .filter(([,b])=>b>from).map(([a,b])=>({machine:m.id,start:stamp(s,a),end:stamp(s,b)})));
  const lot=settings.lot??r.changes.filter(c=>c.firstNeed!==null).sort((a,b)=>a.firstNeed-b.firstNeed)[0]?.lot;
  return {version:1,asOf:now,workspace:s.workspace,sample:s.sample,start:s.start,through:stamp(s,s.horizon),
    curves,windows,qualifications,outages,orders:r.plan.orders.map(({id,qty,onTime,due})=>({id,qty,onTime,due:stamp(s,due)})),
    intervention:decision(s,r,lot,now,settings.lead??null,settings.fee??null,settings.rate??null)};
}

// Outcome files are explicit observations. Score only complete, matched,
// matured orders. Predictions cannot be recomputed from the later records.
export function evaluateForecast(saved,actual) {
  forecastAssert(saved?.version===1 && actual?.version===1 && saved.workspace===actual.workspace &&
    saved.sample===actual.sample && saved.start===actual.start && Number.isSafeInteger(actual.observedAt) &&
    actual.observedAt>saved.asOf && Array.isArray(actual.orders),'Check outcome identity and observation time.');
  forecastAssert(Array.isArray(saved.orders) && Number.isSafeInteger(saved.asOf) &&
    new Set(saved.orders.map(o=>o.id)).size===saved.orders.length && saved.orders.every(o=>
      Number.isSafeInteger(o.due) && Number.isSafeInteger(o.qty) && o.qty>0 &&
      Number.isSafeInteger(o.onTime) && o.onTime>=0 && o.onTime<=o.qty),
    'Invalid saved forecast.');
  const seen=new Set(),errors=[];
  for(const row of actual.orders) {
    const o=saved.orders.find(x=>x.id===row.id);
    forecastAssert(o && !seen.has(o.id) && o.qty===row.qty && o.due===row.due && o.due>saved.asOf &&
      o.due<=actual.observedAt && Number.isSafeInteger(row.onTime) && row.onTime>=0 && row.onTime<=o.qty,
      'Reject duplicate, premature or mismatched outcomes.');
    seen.add(o.id);
    errors.push(o.onTime-row.onTime);
  }
  forecastAssert(errors.length,'No outcomes to evaluate.');
  return {count:errors.length,total:saved.orders.length,mae:sumBy(errors,Math.abs)/errors.length,
    bias:sumBy(errors,x=>x)/errors.length};
}

// Independent synthetic daily ledger with known scenario inputs. Each day opens with the prior close.
export function season(day=0,delay=3,expedite=false) {
  forecastAssert(Number.isInteger(day)&&day>=0&&day<90&&Number.isInteger(delay)&&delay>=0&&delay<=10,'Check simulation settings.');
  const rows=[];
  for(const [site,daily] of [['SLN',10],['HUT',8],['EMP',6]]) {
    const receipts=Array.from({length:12},(_,i)=>({due:7*(i+1),qty:daily*7}));
    let stock=daily*8,backlog=0;
    for(let d=0;d<90;d++) {
      const demand=daily+(d%7===0?1:d%7===6?-1:0);
      const incoming=sumBy(receipts,r=>r.due+(site==='HUT' && r.due===14 && !expedite?delay:0)===d?r.qty:0);
      const shipped=Math.min(stock+incoming,demand+backlog,daily+3);
      stock+=incoming-shipped;
      backlog+=demand-shipped;
      rows.push({site,d,demand,incoming,shipped,stock,backlog});
    }
  }
  const series=Array.from({length:90},(_,d)=>{
    const sites=rows.filter(x=>x.d===d);
    return {day:d,sites,backlog:sumBy(sites,x=>x.backlog),stock:sumBy(sites,x=>x.stock)};
  });
  // Rolling one-day demand forecast uses only the seven preceding days.
  const history=rows.filter(x=>x.site==='HUT');
  const errors=[],naive=[];
  for(let i=7;i<=day;i++) {
    const observed=history[i].demand;
    errors.push(sumBy(history.slice(i-7,i),x=>x.demand)/7-observed);
    naive.push(history[i-1].demand-observed);
  }
  return {selected:series[day],series,first:series.find(x=>x.backlog)?.day??null,
    n:errors.length,mae:errors.length?sumBy(errors,Math.abs)/errors.length:null,
    naive:naive.length?sumBy(naive,Math.abs)/naive.length:null};
}
