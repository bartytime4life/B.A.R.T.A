import { recoveryDefaults, optimizeRecovery } from './optimizer.js';
import { forecast } from './forecast.js';

// Cutoff for this specific schedule, never a claim that all alternatives
// disappear then. A frozen job cannot be removed or moved after it starts.
function preventCutoff(x) {
  if(!x.best || x.timedOut) return null;
  let limit=Math.min(...x.best.actions.map(a=>a.deadline));
  const jobs=new Map();
  for(const [sign,plan] of [[1,x.baseline],[-1,x.selectedPlan]]) {
    for(const j of plan.jobs) {
      const key=JSON.stringify([j.order,j.qty,j.site,j.lane,j.steps,j.draws.map(d=>[d.lot,d.qty])]);
      const n=jobs.get(key)?.n??0;
      jobs.set(key,{n:n+sign,start:j.steps[0].start});
    }
  }
  for(const job of jobs.values()) if(job.n) limit=Math.min(limit,job.start);
  return Number.isFinite(limit)?new Date(Date.parse(x.start)+60000*limit).toISOString():null;
}

export function prevent(ctx,options={}) {
  const {s,r,now}=ctx;
  const demo=s.sample===true;
  if(demo && !ctx.options) throw Error('Select a sample scene first.');
  // Never carry illustrative costs or interventions into configured plans.
  const o=demo?{...recoveryDefaults(),...options,...Object.fromEntries(
    ['delay','outage','absent','demand','frames','limit'].map(k=>[k,ctx.options[k]]))}:
    {goal:0,profile:'service',lock:'',disabled:[],margin:null,freight:null,lead:null,laneRate:null,
      ...options,split:null,truck:null,overtime:null,alternate:null};
  if(!Number.isSafeInteger(o.budget)) throw Error('Enter a spending ceiling in cents.');
  const f=forecast(s,r,now,{lot:o.lot,lead:o.lead});
  if(f.intervention) o.lot=f.intervention.lot;
  const began=performance.now();
  const run=(wait,ms)=>optimizeRecovery(demo?null:{s,r,now},{...o,wait},undefined,ms);
  const current=run(0,2500);
  if(current.workspace!==s.workspace||current.asOf!==now||current.baseline.onTime!==r.hold||
    current.disrupted!==r.plan.onTime) throw Error('Rebuild the scenario from the same evidence.');
  const waits=[0,15,60,240,480,1440,4320,10080].map(minutes=>{
    const unknown=id=>({minutes,id,onTime:null,cost:null,net:null});
    if(now+minutes*60000>f.through) return unknown('Outside plan');
    const remaining=6500-(performance.now()-began);
    if(remaining<=0) return unknown('Time limit');
    const x=minutes?run(minutes,Math.min(900,remaining)):current;
    if(x.timedOut) return unknown('Partial search');
    if(!x.best) return unknown('No feasible option');
    const {id,onTime,cost,net}=x.best;
    return {minutes,id,onTime,cost,net,closed:x.rejected.filter(a=>a.why==='Window closed').map(a=>a.id)};
  });
  const risks=[],opportunities=[];
  const stamp=m=>new Date(Date.parse(s.start)+60000*m).toISOString();
  for(const c of r.changes) {
    if(c.firstNeed===null) continue;
    const orders=new Set(r.base.jobs.filter(j=>j.steps[0].start<c.available&&j.draws.some(d=>d.lot===c.lot)).map(j=>j.order));
    risks.push({title:c.part+' delivery at risk',source:c.po+' #'+c.seq,site:c.site,
      detail:c.lot+' · '+c.short+' required before revised availability. First need '+stamp(c.firstNeed)+
        '. Affected commitments '+[...orders].join(', ')+'. Check other constraints before expediting.'});
  }
  for(const c of f.curves) if(c.first!==null)
    risks.push({title:'Peak shortage · '+c.peak+' '+c.part,site:c.site,source:'Original schedule / '+c.part,
      detail:'First deficit '+stamp(c.first)+'. Same-site available supply against original demand. Do not add to delayed lot exposure.'});
  for(const outage of f.outages) risks.push({title:'Machine unavailable',site:s.machines.find(m=>m.id===outage.machine).site,
    source:outage.machine,detail:new Date(outage.start).toISOString()+' to '+new Date(outage.end).toISOString()+' · check work orders.'});
  for(const q of f.qualifications) risks.push({title:'Qualification expires',site:q.site,source:q.employee,
    detail:q.skill+' through '+new Date(q.until).toISOString()+'. Verify qualified coverage.'});
  for(const order of f.orders) if(order.onTime<order.qty)
    risks.push({title:'Commitment at risk',source:order.id,site:s.orders.find(a=>a.id===order.id).site,
      detail:(order.qty-order.onTime)+' of '+order.qty+' units exposed after redispatch. Due '+new Date(order.due).toISOString()+'.'});
  if(!current.timedOut) {
    const seen=new Set();
    for(const x of current.ranked) {
      if(!current.frontier.includes(x.id)||x.units<=0) continue;
      const key=[x.onTime,x.unplanned,x.cost].join('/');
      if(seen.has(key)) continue;
      seen.add(key);
      opportunities.push({title:x.id,detail:x.units+' more units on time versus holding. '+x.unplanned+
        ' unscheduled. Extra cost $'+(x.cost/100).toFixed(2)+' · modeled net '+
        (x.net===null?'unknown':'$'+(x.net/100).toFixed(2))+'. Alternatives cannot be combined.'});
      if(opportunities.length===5) break;
    }
  }
  return {current,waits,risks,opportunities,deadline:preventCutoff(current),windows:f.windows};
}
