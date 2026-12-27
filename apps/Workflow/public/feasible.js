import { validateTwin } from './twin.js';

// Independently reconstruct resource use from the proposed jobs and the
// effective snapshot. No dispatch heuristic or reported subtotal is trusted.
export function validatePlan(s,plan) {
  validateTwin(s);
  function check(ok,message) {
    if(!ok) throw Error('Infeasible plan · '+message);
  }
  const byId=rows=>new Map(rows.map(x=>[x.id,x]));
  const machines=byId(s.machines), people=byId(s.people), orders=byId(s.orders);
  const lots=byId(s.lots), lanes=byId(s.routes);
  const calendars=new Map();
  const consumed=new Map(), remainder=new Set();
  const delivered=new Map(s.orders.map(o=>[o.id,{onTime:0,late:0,moved:0,unplanned:o.qty}]));
  const book=(resource,step)=>{
    const intervals=calendars.get(resource)??[...resource.reserved,...(resource.down??[])];
    check(intervals.every(([a,b])=>step.start>=b || step.end<=a),'resource conflict '+resource.id);
    intervals.push([step.start,step.end]);
    calendars.set(resource,intervals);
  };
  const use=(resource,qty,limit)=>{
    const count=(consumed.get(resource)??0)+qty;
    check(count<=limit,'capacity exceeded '+resource.id);
    consumed.set(resource,count);
  };

  check(Array.isArray(plan?.jobs) && plan.jobs.length<=300,'job list');
  for(const j of plan.jobs) {
    const o=orders.get(j.order);
    check(o && j.destination===o.site && j.due===o.due,'order reference '+j.order);
    const tally=delivered.get(o.id);
    check(Number.isSafeInteger(j.qty) && j.qty>0 && j.qty<=tally.unplanned,'quantity '+o.id);
    if(j.qty!==o.batch) {
      check(j.qty===o.qty%o.batch && !remainder.has(o.id),'batch size '+o.id);
      remainder.add(o.id);
    }
    check(Array.isArray(j.steps) && j.steps.length===o.steps.length,'operation count '+o.id);
    let ready=o.release;
    for(const [i,x] of j.steps.entries()) {
      const m=machines.get(x.machine),p=people.get(x.employee);
      check(m && p && m.site===j.site && p.site===j.site && m.operation===o.steps[i] &&
        x.operation===m.operation && x.skill===m.skill,'incompatible assignment '+o.id);
      check(Number.isSafeInteger(x.start) && x.start>=ready && x.end===x.start+m.minutes*j.qty &&
        x.end<=s.horizon,'operation time '+o.id);
      check(p.shifts.some(([a,b])=>a<=x.start && x.end<=b),'outside shift '+p.id);
      check(p.skills.some(q=>q.id===m.skill && q.passed && q.from<=x.start && x.end<=q.until),
        'qualification '+p.id);
      book(m,x);
      book(p,x);
      ready=x.end;
    }

    const required=new Map(o.parts.map(part=>[part.id,part.each*j.qty]));
    check(Array.isArray(j.draws),'material list '+o.id);
    for(const draw of j.draws) {
      const lot=lots.get(draw.lot);
      check(lot && lot.site===j.site && lot.part===draw.part && draw.at===lot.at &&
        ['stock','confirmed'].includes(lot.state) && lot.at<=j.steps[0].start,'unavailable lot '+draw.lot);
      check(Number.isSafeInteger(draw.qty) && draw.qty>0 && draw.qty<=required.get(lot.part),
        'component quantity '+lot.part);
      required.set(lot.part,required.get(lot.part)-draw.qty);
      use(lot,draw.qty,lot.qty-lot.reserved);
    }
    check([...required.values()].every(q=>q===0),'missing component '+o.id);

    if(j.site===o.site) check(j.lane===null,'unexpected transfer '+o.id);
    else {
      const lane=lanes.get(j.lane);
      check(lane?.confirmed && lane.from===j.site && lane.to===o.site,'transfer lane '+o.id);
      use(lane,j.qty,lane.limit);
      ready+=lane.minutes;
      tally.moved+=j.qty;
    }
    check(j.arrival===ready && ready<=s.horizon,'arrival '+o.id);
    tally[ready<=o.due?'onTime':'late']+=j.qty;
    tally.unplanned-=j.qty;
  }

  function reconcile(rows,source,fields,expected) {
    check(Array.isArray(rows) && rows.length===source.size && byId(rows).size===rows.length,'ledger coverage');
    for(const row of rows) {
      const record=source.get(row.id);
      check(record && fields.every(k=>row[k]===record[k]) &&
        Object.entries(expected(record)).every(([k,v])=>row[k]===v),'ledger mismatch '+row.id);
    }
  }
  reconcile(plan.lots,lots,['site','part','qty','reserved','state','at','vendor','po','line','rev','unit'],l=>{
    const used=consumed.get(l)??0;
    return {used,free:l.qty-l.reserved-used};
  });
  reconcile(plan.lanes,lanes,['from','to','limit','confirmed','minutes'],l=>({used:consumed.get(l)??0}));
  reconcile(plan.orders,orders,['item','qty','due'],o=>delivered.get(o.id));
  for(const key of ['onTime','late','unplanned','moved'])
    check(plan[key]===[...delivered.values()].reduce((n,row)=>n+row[key],0),'total '+key);
  return true;
}
