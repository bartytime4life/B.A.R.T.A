import {compareDispatch} from './pulse.js';
import {validatePlan} from './feasible.js';
import {supplyCurve} from './forecast.js';

export function shortageWatch(s,r,now,history) {
  if(!history) return null;
  const t=structuredClone(s),profiles=new Map(history.profiles.map(p=>[JSON.stringify([p.vendor,p.part,p.unit]),p]));
  const lots=[],unknown=[];
  for(const w of r.windows) t.machines.find(m=>m.id===w.machine).down.push([w.left,w.right]);
  for(const l of t.lots) {
    if(l.state!=='confirmed') continue;
    const planned=l.at;
    l.at=r.plan.lots.find(x=>x.id===l.id).at;
    const p=profiles.get(JSON.stringify([l.vendor,l.part,l.unit]));
    if(!p||p.days===null||p.n<5||p.latest>now||now-p.latest>180*86400000||p.orders.includes(l.po)) {
      unknown.push(l.id);continue;
    }
    const current=l.at;
    l.at=Math.max(current,Math.min(t.horizon+1,planned+p.days*1440));
    lots.push({...p,lot:l.id,po:l.po,site:l.site,planned,current,stress:l.at});
  }
  if(!lots.length) return {unknown,lots,excluded:history.excluded};
  const plan=compareDispatch(t);
  validatePlan(t,plan);
  const home=compareDispatch(t,false);
  validatePlan(t,home);
  const deficits=supplyCurve(t,{base:r.base,plan}).filter(c=>c.first!==null);
  const orders=plan.orders.map(o=>{
    const before=r.plan.orders.find(x=>x.id===o.id).onTime;
    return {id:o.id,due:o.due,qty:o.qty,before,after:o.onTime,lost:Math.max(0,before-o.onTime)};
  });
  return {unknown,lots,excluded:history.excluded,deficits,orders,exposed:orders.reduce((n,o)=>n+o.lost,0),
    home:home.onTime,baseline:r.plan.onTime,stress:plan.onTime,model:'supplier-p75-v1'};
}

export function sampleSupplyHistory(now) {
  return {excluded:0,profiles:[{vendor:'Prairie',part:'Frame',unit:'each',n:8,late:4,days:3,
    orders:Array.from({length:8},(_,i)=>'PO-'+(30+i)),latest:now-86400000},
    {vendor:'Prairie',part:'Wheel',unit:'each',n:8,late:1,days:0,
    orders:Array.from({length:8},(_,i)=>'PO-'+(10+i)),latest:now-86400000}]};
}

// Compare identical matured cases. Positive bias means too many late units predicted.
export function shadowScore(rows) {
  const cases=rows.filter(x=>x.challenger?.model==='supplier-p75-v1'&&
    Date.parse(x.issued)<Date.parse(x.due)&&Date.parse(x.due)<=Date.parse(x.observed)&&
    [x.forecast,x.challenger.late,x.actual].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=x.qty));
  if(!cases.length) return null;
  const mean=f=>cases.reduce((n,x)=>n+f(x),0)/cases.length;
  return {n:cases.length,base:mean(x=>Math.abs(x.forecast-x.actual)),
    stress:mean(x=>Math.abs(x.challenger.late-x.actual)),bias:mean(x=>x.challenger.late-x.actual)};
}
