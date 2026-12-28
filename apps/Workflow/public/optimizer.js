import { scheduleTwin, validateTwin } from './twin.js';
import { projectPulse, drillFeed } from './pulse.js';
import { sampleNetwork } from './twin-sample.js';
import { validatePlan } from './feasible.js';

function insist(ok,message) { if(!ok) throw Error(message); }
const totalOf=(rows,value)=>rows.reduce((n,x)=>n+value(x),0);
const amountOK=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const lookup=(rows,id)=>rows.find(x=>x.id===id);
const byKey=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;

export function recoveryDefaults() {
  return {delay:72,outage:true,absent:false,frames:14,limit:16,demand:18,transfer:6,
    laneRate:0,freight:30000,split:18000,truck:14000,overtime:24000,alternate:38000,lead:480,
    budget:65000,margin:12500,wait:0,profile:'service',lock:'',goal:24,disabled:[]};
}

// Only this generated fixture carries assumptions about approved lanes,
// alternative suppliers and availability of the relief inspector.
export function recoveryFixture(o) {
  const s=sampleNetwork();
  lookup(s.machines,'SLN-A').down=[];
  lookup(s.lots,'SLN-Frame').qty=1+o.frames;
  lookup(s.routes,'HUT-SLN').limit=o.limit;
  lookup(s.orders,'DS-2002').qty=o.demand;
  if(o.absent) lookup(s.people,'E104').shifts.splice(1,1);
  const f=drillFeed(s,o.outage?1:0,o.delay>0);
  if(o.delay) f.inbound.history[0].eta=f.now+(120+o.delay*60)*60000;
  return {s,r:projectPulse(s,f),now:f.now};
}

function disrupted(s,r) {
  const copy=structuredClone(s);
  for(const w of r.windows) lookup(copy.machines,w.machine).down.push([w.left,w.right]);
  for(const c of r.changes) lookup(copy.lots,c.lot).at=c.available;
  validateTwin(copy);
  return copy;
}

// Keep the original jobs whose material and equipment are still available.
// Fixed assignments never claim a replacement lot without replanning.
function retained(s,base) {
  return base.jobs.filter(j=>j.draws.every(d=>lookup(s.lots,d.lot).at<=j.steps[0].start) &&
    j.steps.every(x=>!lookup(s.machines,x.machine).down.some(([a,b])=>x.start<b&&a<x.end)))
    .map(j=>({...j,draws:j.draws.map(d=>({...d,at:lookup(s.lots,d.lot).at}))}));
}

function assemble(s,jobs) {
  const lots=s.lots.map(l=>({...l,used:0,free:l.qty-l.reserved}));
  const lanes=s.routes.map(l=>({...l,used:0}));
  const orders=s.orders.map(o=>({id:o.id,item:o.item,due:o.due,qty:o.qty,onTime:0,late:0,unplanned:o.qty,moved:0}));
  for(const j of jobs) {
    const o=lookup(orders,j.order);
    o.unplanned-=j.qty;
    o[j.arrival<=o.due?'onTime':'late']+=j.qty;
    if(j.lane){o.moved+=j.qty;lookup(lanes,j.lane).used+=j.qty;}
    for(const d of j.draws) {const l=lookup(lots,d.lot);l.used+=d.qty;l.free-=d.qty;}
  }
  const p={jobs,lots,lanes,orders};
  for(const k of ['onTime','late','unplanned','moved']) p[k]=totalOf(orders,o=>o[k]);
  validatePlan(s,p);
  return p;
}

function remainingSnapshot(s,fixed,at) {
  const work=structuredClone(s);
  for(const job of fixed) {
    lookup(work.orders,job.order).qty-=job.qty;
    for(const step of job.steps) {
      lookup(work.people,step.employee).reserved.push([step.start,step.end]);
      lookup(work.machines,step.machine).reserved.push([step.start,step.end]);
    }
    for(const d of job.draws) lookup(work.lots,d.lot).reserved+=d.qty;
    if(job.lane) lookup(work.routes,job.lane).limit-=job.qty;
  }
  work.orders=work.orders.filter(o=>o.qty>0);
  for(const o of work.orders) {o.release=Math.max(at,o.release);o.batch=Math.min(o.batch,o.qty);}
  return work;
}

function catalog(s,r,o,at,demo) {
  const list=[],rejected=[];
  function proposal(id,role,label,cost,ready,deadline,source,apply) {
    const action={version:1,id,role,label,cost,ready,deadline,source,at,lot:id==='freight'?late.lot:null,approval:'Manager and '+role,
      verify:'Recheck source, availability and quoted cost before approval.',undo:'Discard proposal. No operational changes applied.'};
    const why=o.disabled.includes(id)?'Excluded by user':cost===null?'Missing cost':ready>s.horizon||at>deadline?'Window closed':null;
    if(why) rejected.push({id,why});
    else list.push({action,apply});
  }
  const late=r.changes.find(c=>c.lot===o.lot)??r.changes.find(c=>c.firstNeed!==null);
  if(late && late.firstNeed!==null) {
    if(o.lead===null) rejected.push({id:'freight',why:'Missing lead time'});
    else {
      const l=lookup(s.lots,late.lot);
      const eta=Math.max(late.planned,at+o.lead);
      const last=Math.min(s.horizon,late.available-1)-o.lead;
      proposal('freight','Purchasing','Expedite '+l.id,o.freight,eta,last,late.po+' #'+late.seq,
        t=>{lookup(t.lots,l.id).at=eta;});
      if(demo && late.qty>=4) proposal('split','Purchasing','Expedite four frames',o.split,eta,last,late.po,
        t=>{const lot=lookup(t.lots,l.id);lot.qty-=4;t.lots.push({...lot,id:'Split',qty:4,reserved:0,at:eta});});
    }
  }
  if(demo) {
    if(o.transfer>0) proposal('truck','Shipping','Move '+o.transfer+' frames SLN → HUT',o.truck,at+180,s.horizon-180,'Synthetic dedicated truck · capacity 8',
      t=>{
        const l=lookup(t.lots,'SLN-Frame');
        insist(o.transfer<=8 && l.qty-l.reserved>=o.transfer,'Truck or donor inventory insufficient');
        l.qty-=o.transfer;
        t.lots.push({id:'Truck',site:'HUT',part:'Frame',qty:o.transfer,reserved:0,state:'confirmed',at:at+180,vendor:'SLN',po:'Transfer'});
      });
    proposal('overtime','Staffing','Relief inspection at EMP · 4 hours',o.overtime,1440,1320,'Synthetic eligible E107 · 120 min notice',
      t=>t.people.push({id:'E107',site:'EMP',shifts:[[1440,1680]],reserved:[],skills:[{id:'Quality',passed:true,from:1440,until:1680}]}));
    proposal('alternate','Purchasing','Eight approved alternative frames',o.alternate,at+720,s.horizon-720,'Synthetic alternate · eight delivered units',
      t=>t.lots.push({id:'Extra',site:'HUT',part:'Frame',qty:8,reserved:0,state:'confirmed',at:at+720,vendor:'Alternate',po:'Quote'}));
  }
  return {list,rejected};
}

function summarize(id,actions,p,baseline,o) {
  actions=actions.map(a=>{
    const lot={truck:'Truck',split:'Split',alternate:'Extra',freight:a.lot}[a.id];
    const used=p.jobs.filter(j=>a.id==='overtime'?j.steps.some(x=>x.employee==='E107'):j.draws.some(d=>d.lot===lot));
    const firstUse=used.length?Math.min(...used.map(j=>j.steps[0].start)):null;
    const lead={truck:180,alternate:720,freight:o.lead,split:o.lead}[a.id];
    const deadline=firstUse!==null && lead!==undefined?Math.min(a.deadline,firstUse-lead):a.deadline;
    return {...a,deadline,firstUse,orders:[...new Set(used.map(j=>j.order))]};
  });
  const extra=totalOf(p.lanes,l=>Math.max(0,l.used-lookup(baseline.lanes,l.id).used));
  const delivery=extra===0?0:o.laneRate===null?null:extra*o.laneRate;
  const cost=delivery===null?null:totalOf(actions,a=>a.cost)+delivery;
  insist(cost===null||Number.isSafeInteger(cost),'Cost exceeds precision');
  const units=p.onTime-baseline.onTime;
  const protectedCents=o.margin===null?null:units*o.margin;
  insist(protectedCents===null||Number.isSafeInteger(protectedCents),'Amount exceeds precision');
  const finish=Math.max(0,...p.jobs.map(j=>j.arrival));
  const orderCounts=Object.fromEntries(p.orders.map(x=>[x.id,x.onTime]));
  const why=cost===null?'Missing transfer rate':cost>o.budget?'Over budget':o.lock && orderCounts[o.lock]!==lookup(p.orders,o.lock)?.qty?'Protected order incomplete':null;
  return {id,actions,extra,delivery,cost,units,protectedCents,net:protectedCents===null||cost===null?null:protectedCents-cost,
    onTime:p.onTime,late:p.late,unplanned:p.unplanned,moved:p.moved,finish,orderCounts,why};
}

export function choosePlans(rows,o) {
  const feasible=rows.filter(x=>!x.why);
  const service=(a,b)=>b.onTime-a.onTime||a.unplanned-b.unplanned||a.cost-b.cost||a.finish-b.finish||byKey(a,b);
  const cost=(a,b)=>a.cost-b.cost||service(a,b);
  const fastest=(a,b)=>a.unplanned-b.unplanned||a.finish-b.finish||service(a,b);
  const stable=(a,b)=>Number(!a.id.startsWith('hold'))-Number(!b.id.startsWith('hold'))||service(a,b);
  const profiles={service,cost,fastest,stable,margin:(a,b)=>b.net-a.net||service(a,b)};
  insist(Object.hasOwn(profiles,o.profile),'Unknown ranking');
  insist(o.profile!=='margin'||o.margin!==null,'Enter contribution per unit first');
  const ranked=feasible.sort(profiles[o.profile]);
  const frontier=ranked.filter(x=>!ranked.some(y=>y.cost<=x.cost&&y.onTime>=x.onTime&&y.unplanned<=x.unplanned&&
    (y.cost<x.cost||y.onTime>x.onTime||y.unplanned<x.unplanned)));
  return {ranked,frontier:frontier.map(x=>x.id),goal:ranked.filter(x=>x.onTime>=o.goal).sort(cost)[0]??null,
    closest:[...ranked].sort(service)[0]??null};
}

export function optimizeRecovery(input,o,progress=()=>{},timeLimit=5000) {
  const started=performance.now();
  for(const key of ['budget','goal','wait']) insist(amountOK(o[key]),'Check '+key);
  for(const key of ['laneRate','freight','truck','overtime','split','alternate','lead','margin']) insist(o[key]===null||amountOK(o[key]),'Check '+key);
  const demo=!input;
  if(demo) {
    for(const [key,max] of Object.entries({frames:100,limit:100,demand:100,transfer:100,delay:720}))
      insist(amountOK(o[key])&&o[key]<=max,'Check '+key);
    insist(o.demand>=2,'Demand must be at least two');
  }
  const {s,r,now}=input??recoveryFixture(o);
  const t=disrupted(s,r);
  const at=Math.ceil((now-Date.parse(s.start))/60000)+o.wait;
  const original=retained(t,r.base);
  const baseline=assemble(t,original);
  insist(baseline.onTime===r.hold,'Hold mismatch');
  const fixed=original.filter(j=>j.steps[0].start<at);
  const {list,rejected}=catalog(t,r,o,at,demo);
  const rows=[],plans=new Map();
  let timedOut=false;
  for(let mask=0;mask<2**list.length;mask++) {
    if(mask && performance.now()-started>=timeLimit){timedOut=true;break;}
    const selected=list.filter((_,i)=>mask&(1<<i));
    const actions=selected.map(x=>x.action),ids=actions.map(a=>a.id);
    if(ids.includes('split')&&ids.includes('freight')) continue;
    const variant=structuredClone(t);
    try {
      for(const entry of selected) entry.apply(variant);
      validateTwin(variant);
      function add(policy,jobs) {
        const id=[policy,...ids].join('+');
        try {
          const p=assemble(variant,jobs);
          rows.push(summarize(id,actions,p,baseline,o));
          plans.set(id,p);
        } catch(e) {rejected.push({id,why:e.message});}
      }
      add('hold',retained(variant,r.base));
      if(at<s.horizon && !o.disabled.includes('replan')) {
        const work=remainingSnapshot(variant,fixed,Math.max(0,at));
        if(work.orders.length) for(const [policy,network,balance] of [['home',false,false],['network',true,false],['balanced',true,true]]) {
          if(!network && fixed.some(j=>j.lane)) continue;
          const extra=scheduleTwin(work,{network,balance});
          add(policy,[...fixed,...extra.jobs]);
        }
      }
    } catch(e) {rejected.push({id:ids.join('+')||'base',why:e.message});}
    progress(mask+1,2**list.length);
  }
  const result=choosePlans(rows,o);
  const best=result.ranked[0]??null;
  const selectedPlan=best?plans.get(best.id):null;
  if(best) {
    const quoted=totalOf(best.actions,a=>a.cost);
    insist(best.cost===quoted+best.delivery && best.cost<=o.budget,'Reconcile selected costs');
    insist(best.net===null || best.net+best.cost===best.units*o.margin,'Reconcile margin');
  }
  const relaxed=rows.filter(x=>x.why==='Over budget' && x.cost<=o.budget+50000 &&
    (!o.lock||x.orderCounts[o.lock]===lookup(s.orders,o.lock)?.qty))
    .sort((a,b)=>b.onTime-a.onTime || a.cost-b.cost)[0];
  const alternative=relaxed && relaxed.onTime>(result.closest?.onTime??-1)?relaxed:null;
  return {version:1,workspace:s.workspace,asOf:now,start:s.start,horizon:s.horizon,demo,at,baseline,original:r.base.onTime,
    disrupted:r.plan.onTime,alternative,options:o,...result,best,selectedPlan,rejected:[...rejected,...rows.filter(x=>x.why)],
    validated:rows.length,timedOut,elapsed:performance.now()-started};
}

// Hold every still-feasible batch fixed. Rebuild only the uncovered demand,
// using stock at the producing facility and confirmed finished-goods lanes.
export function facilityRecovery(input,options,orderId,quotes,exerciseStock=false) {
  const {s,r,now}=input??recoveryFixture(options);
  insist(!input?.equipmentDisabled,'Verify Maintenance before comparing facilities.');
  insist(amountOK(options.wait)&&amountOK(options.budget)&&
    [options.margin,options.laneRate].every(x=>x===null||amountOK(x)),'Review timing and dollar inputs.');
  insist(!options.disabled.includes('replan'),'Replanning excluded.');
  insist(!exerciseStock||!input,'Extra exercise stock is fictional only.');
  const effective=disrupted(s,r);
  if(exerciseStock) for(const part of ['Frame','Wheel']) lookup(effective.lots,'HUT-'+part).qty+=10;
  const fixed=retained(effective,r.base);
  const hold=assemble(effective,fixed);
  const prior=lookup(hold.orders,orderId);
  insist(prior?.unplanned>0,'No uncovered units for this order.');
  const at=Math.max(0,Math.ceil((now-Date.parse(s.start))/60000)+options.wait);
  insist(at<s.horizon,'Decision delay exceeds the planning window.');
  const work=remainingSnapshot(effective,fixed,at);
  work.orders=work.orders.filter(o=>o.id===orderId);
  const order=work.orders[0];
  validateTwin(work);
  insist(hold.onTime===r.hold&&order.qty===prior.unplanned,'Refresh the disrupted schedule.');
  const candidates=[];
  for(const facility of [...s.sites].sort(byKey).concat([null])) {
    const id=facility?.id??null;
    const machines=id?work.machines.filter(m=>m.site===id):work.machines;
    if(!machines.length) {
      candidates.push({id,reason:'No equipment at this facility'});
      continue;
    }
    const extra=scheduleTwin({...work,machines},{inbound:false});
    const plan=assemble(effective,[...fixed,...extra.jobs]);
    const recovered=lookup(plan.orders,orderId);
    const units=recovered.onTime-prior.onTime;
    const moved=extra.moved;
    const used=[...new Set(extra.jobs.map(j=>j.site))];
    const freight=!moved?0:options.laneRate===null?null:moved*options.laneRate;
    let production=0;
    for(const site of used) {
      const rates=quotes.filter(q=>q.site===site);
      if(rates.length!==1||!amountOK(rates[0].setup)||!amountOK(rates[0].unit)) {production=null;break;}
      production+=rates[0].setup+rates[0].unit*totalOf(extra.jobs.filter(j=>j.site===site),j=>j.qty);
    }
    const cost=production===null||freight===null?null:production+freight;
    const net=cost===null||options.margin===null?null:units*options.margin-cost;
    const failures=extra.orders[0].failures.filter(f=>!id||f.startsWith(id+' · '));
    const reason=extra.unplanned?extra.unplanned+' unplanned · '+failures.join(' / '):
      options.lock&&lookup(plan.orders,options.lock)?.onTime!==lookup(plan.orders,options.lock)?.qty?'Protected order would miss deadline':
      recovered.late?'Order would still have late units':
      net===null?'Missing quote or contribution':cost>options.budget?'Over budget':
      net<0?'Negative modeled contribution':null;
    candidates.push({id,units,moved,production,freight,cost,net,reason,jobs:extra.jobs,
      arrival:extra.jobs.length?Math.max(...extra.jobs.map(j=>j.arrival)):null});
  }
  const eligible=candidates.filter(c=>!c.reason).sort((a,b)=>b.net-a.net||a.arrival-b.arrival||a.moved-b.moved);
  return {version:1,execution:false,sample:s.sample,workspace:s.workspace,start:s.start,asOf:now,
    order:orderId,home:order.site,due:order.due,remaining:order.qty,fixedUnits:prior.qty-prior.unplanned,
    exerciseStock,protectedOrder:options.lock,budget:options.budget,margin:options.margin,laneRate:options.laneRate,at,quotes,candidates,winner:eligible[0]??null};
}
