// B.A.R.T.A. planning snapshot v1. All intervals are [start,end) in minutes
// from one UTC origin. Never mutate a source record or reserve real capacity.
const code = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value);
const int = (n, max=1000000) => Number.isSafeInteger(n) && n>=0 && n<=max;
const need = (ok,msg) => { if (!ok) throw Error(msg); };
const orderById = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
function siteDate(ms, zone) {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms);
  const value=type=>parts.find(p=>p.type===type).value;
  return [value('year'),value('month'),value('day')].join('-');
}
function index(rows,name,max,empty=false) {
  need(Array.isArray(rows) && rows.length<=max && (empty || rows.length), 'Check '+name+' list.');
  const ids = new Set();
  for (const row of rows) {
    need(code(row?.id) && !ids.has(row.id), 'Invalid or duplicate '+name+' ID.');
    ids.add(row.id);
  }
  return ids;
}
function calendar(windows, horizon, owner) {
  need(Array.isArray(windows) && windows.length<=32 && windows.every(w=>Array.isArray(w) &&
    w.length===2 && int(w[0],horizon) && int(w[1],horizon) && w[0]<w[1]), 'Invalid calendar for '+owner);
}
export function validateTwin(s, workflow) {
  need(s?.version===1 && typeof s.sample==='boolean' && code(s.workspace), 'Expected a version 1 planning snapshot.');
  const origin=Date.parse(s.start);
  need(typeof s.start==='string' && Number.isFinite(origin) && new Date(origin).toISOString()===s.start &&
    s.start.endsWith(':00.000Z') && int(s.horizon,10080) && s.horizon>0, 'Use a whole-minute UTC start and at most seven days.');
  need(typeof s.zone==='string' && s.zone.length>0 && s.zone.length<=64 &&
    typeof s.asOf==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s.asOf) && Number.isFinite(Date.parse(s.asOf)) &&
    new Date(s.asOf).toISOString().slice(0,10)===s.asOf && siteDate(origin,s.zone)>=s.asOf,'Check the snapshot date and site time zone.');
  const sites=index(s.sites,'facility',12);
  need(s.sites.every(t=>typeof t.name==='string' && t.name.trim() && t.name.length<=64),'Check facility names.');
  index(s.machines,'equipment',60);
  index(s.people,'employee',100);
  index(s.lots,'inventory lot',500,true);
  index(s.orders,'order',60);
  index(s.routes,'lane',80,true);
  for (const m of s.machines) {
    need(sites.has(m.site) && code(m.operation) && code(m.skill) && int(m.minutes,1440) && m.minutes>0, 'Invalid equipment '+m.id);
    calendar(m.down,s.horizon,m.id);
    calendar(m.reserved,s.horizon,m.id);
  }
  for (const p of s.people) {
    need(sites.has(p.site),'Unknown employee site.');
    calendar(p.shifts,s.horizon,p.id);
    calendar(p.reserved,s.horizon,p.id);
    index(p.skills,'qualification',30,true);
    for(const q of p.skills) need(int(q.from,s.horizon) && int(q.until,s.horizon) && q.from<q.until &&
      typeof q.passed==='boolean','Check qualification for '+p.id);
  }
  for (const l of s.lots) {
    need(sites.has(l.site) && code(l.part) && int(l.qty) && int(l.reserved,l.qty) && int(l.at,100000) &&
      ['stock','confirmed','pending','hold'].includes(l.state), 'Invalid lot '+l.id);
    if (l.state==='stock') need(l.at===0,'On-hand lots must be present at minute zero.');
    if (['confirmed','pending'].includes(l.state)) need(code(l.vendor) && code(l.po),'Supply needs vendor and PO references.');
  }
  const pairs=new Set();
  for (const r of s.routes) {
    const key=r.from+'/'+r.to;
    need(sites.has(r.from) && sites.has(r.to) && r.from!==r.to && !pairs.has(key) &&
      int(r.minutes,10080) && r.minutes>0 && int(r.limit) && typeof r.confirmed==='boolean','Check transfer lane '+r.id);
    pairs.add(key);
  }
  let batches=0, checks=0;
  const workload=new Map();
  for (const m of s.machines) {
    let windows=0;
    for (const p of s.people) if (p.site===m.site && p.skills.some(q=>q.id===m.skill && q.passed))
      windows+=p.shifts.length;
    workload.set(m.operation,(workload.get(m.operation)||0)+windows);
  }
  for (const o of s.orders) {
    need(sites.has(o.site) && code(o.item) && int(o.qty) && o.qty>0 && int(o.batch,o.qty) && o.batch>0 &&
      int(o.release,s.horizon) && int(o.due,s.horizon) && Array.isArray(o.steps) && o.steps.length>0 &&
      o.steps.length<=6 && o.steps.every(code),'Check order '+o.id);
    index(o.parts,'component',12);
    need(o.parts.every(p=>int(p.each,10000) && p.each>0),'Invalid component count.');
    batches+=Math.ceil(o.qty/o.batch);
    for (const op of o.steps) checks+=Math.ceil(o.qty/o.batch)*(workload.get(op)||0);
  }
  need(batches<=300,'Limit this run to 300 batches. Increase batch size or narrow the window.');
  need(checks<=200000,'Too many candidate shift windows. Narrow the snapshot.');
  if (workflow) {
    need(s.sample===workflow.demo && s.workspace===workflow.site?.site,'Snapshot belongs to a different workspace or mode.');
    need(s.asOf===workflow.today && s.zone===workflow.site.time_zone,'Refresh the plan date before comparing.');
    for (const name of ['desk','shipping']) {
      const f=workflow.feeds[name];
      need(f?.state===(workflow.demo?'sample':'verified') && !f.stale,'Refresh '+name+' before comparing.');
    }
    const ids=index(workflow.sales,'Workflow sale',100000);
    const sales=new Map(workflow.sales.map(x=>[x.id,x]));
    for (const o of s.orders) {
      const sale=sales.get(o.id);
      need(ids.has(o.id) && sale.status==='confirmed' && sale.item===o.item &&
        siteDate(origin+o.due*60000,s.zone)===sale.due && Number.isSafeInteger(sale.dispatch?.remaining) &&
        o.qty<=sale.dispatch.remaining,'Verify item, deadline and remaining dispatch quantity for '+o.id);
    }
  }
  return true;
}

// Find a non-preemptive common opening. Advance past conflicting intervals,
// never remove or double-subtract overlapping downtime and existing bookings.
function opening(from,until,duration,blocks) {
  let start=from;
  for (const [a,b] of blocks) {
    if (a>=start+duration) break;
    if (b>start) start=b;
  }
  return start+duration<=until ? start : null;
}
function reserveLot(lots,site,parts,qty,includeInbound) {
  const draws=[];
  for (const part of parts) {
    let left=qty*part.each;
    for (const lot of lots) {
      if (lot.site!==site || lot.part!==part.id || !lot.free ||
          !(lot.state==='stock' || (includeInbound && lot.state==='confirmed'))) continue;
      const take=Math.min(left,lot.free);
      draws.push({lot:lot.id,part:part.id,qty:take,at:lot.at});
      left-=take;
      if (!left) break;
    }
    if (left) return {reason:part.id+' short by '+left};
  }
  return {draws};
}

export function scheduleTwin(s,{network=true,inbound=true,balance=false}={}) {
  validateTwin(s);
  const lots=s.lots.map(l=>({...l,free:l.qty-l.reserved,used:0})).sort((a,b)=>a.at-b.at||orderById(a,b));
  const lotById=new Map(lots.map(l=>[l.id,l]));
  const machines=[...s.machines].sort(orderById);
  const people=[...s.people].sort(orderById);
  const lanes=s.routes.map(r=>({...r,used:0}));
  const agenda=new Map([...machines,...people].map(x=>[x,[...x.reserved,...(machines.includes(x) ? x.down : [])]]));
  const sites=[...s.sites].sort(orderById);
  const staff=new Map(machines.map(m=>[m,people.filter(p=>p.site===m.site && p.skills.some(q=>q.id===m.skill && q.passed))]));
  const sequence=[...s.orders].sort((a,b)=>a.due-b.due||orderById(a,b));
  const results=[], jobs=[];
  function trySite(o,site,qty) {
    const lane=site===o.site ? null : lanes.find(r=>r.from===site && r.to===o.site && r.confirmed);
    if (site!==o.site && (!lane || lane.used+qty>lane.limit)) return {site,reason:'No confirmed lane capacity'};
    const stock=reserveLot(lots,site,o.parts,qty,inbound);
    if (stock.reason) return {site,reason:stock.reason};
    let ready=Math.max(o.release,...stock.draws.map(x=>x.at));
    const steps=[];
    for (const op of o.steps) {
      let best=null, equipped=false, qualified=false;
      for (const m of machines) {
        if (m.site!==site || m.operation!==op) continue;
        equipped=true;
        const duration=m.minutes*qty;
        for (const p of staff.get(m)) {
          const q=p.skills.find(x=>x.id===m.skill && x.passed);

          qualified=true;
          const blocks=[...agenda.get(m),...agenda.get(p)].sort((a,b)=>a[0]-b[0]);
          for (const [a,b] of p.shifts) {
            const start=opening(Math.max(ready,a,q.from),Math.min(b,q.until),duration,blocks);
            if (start==null || (best && start+duration>=best.end)) continue;
            best={operation:op,machine:m.id,employee:p.id,skill:q.id,start,end:start+duration};
          }
        }
      }
      if (!best) return {site,reason:op+' · '+(!equipped?'no equipment':!qualified?'no qualified operator':'no common opening before shift or qualification ends')};
      steps.push(best);
      ready=best.end;
    }
    const arrival=ready+(lane?.minutes??0);
    if (arrival>s.horizon) return {site,reason:'Transfer exceeds planning window'};
    return {site,qty,steps,arrival,draws:stock.draws,lane:lane?.id??null};
  }
  // A short-lived qualification can strand capacity if we always
  // choose the earliest arrival. Only prioritize it for on-time routes.
  const load=new Map(s.sites.map(x=>[x.id,0]));
  function expiry(t,due) {
    if(t.arrival>due) return Infinity;
    return Math.min(...t.steps.map(x=>people.find(p=>p.id===x.employee)
      .skills.find(q=>q.id===x.skill && q.passed).until));
  }
  for (const o of sequence) {
    const result={id:o.id,item:o.item,due:o.due,qty:o.qty,onTime:0,late:0,unplanned:0,failures:[],moved:0};
    for (let remaining=o.qty; remaining>0; remaining-=o.batch) {
      const qty=Math.min(remaining,o.batch);
      const attempts=sites.filter(t=>network || t.id===o.site).map(t=>trySite(o,t.id,qty));
      const selected=attempts.filter(t=>!t.reason).sort((a,b)=>{
        if(balance && a.arrival<=o.due && b.arrival<=o.due) {
          const priority=expiry(a,o.due)-expiry(b,o.due) || load.get(a.site)-load.get(b.site);
          if(priority) return priority;
        }
        return a.arrival-b.arrival || Number(!!a.lane)-Number(!!b.lane);
      })[0];
      if (!selected) {
        result.unplanned+=qty;
        for (const t of attempts) {
          const reason=t.site+' · '+t.reason;
          if (!result.failures.includes(reason)) result.failures.push(reason);
        }
        continue;
      }
      // Commit only a complete feasible route. Failed candidates consume nothing.
      for (const draw of selected.draws) {
        const lot=lotById.get(draw.lot);
        lot.free-=draw.qty;
        lot.used+=draw.qty;
      }
      for (const step of selected.steps) {
        const m=machines.find(x=>x.id===step.machine), p=people.find(x=>x.id===step.employee);
        for (const resource of [m,p]) agenda.get(resource).push([step.start,step.end]);
      }
      if (selected.lane) {
        lanes.find(r=>r.id===selected.lane).used+=qty;
        result.moved+=qty;
      }
      result[selected.arrival<=o.due?'onTime':'late']+=qty;
      load.set(selected.site,load.get(selected.site)+1);
      jobs.push({...selected,order:o.id,destination:o.site,due:o.due});
    }
    results.push(result);
  }
  const total=key=>results.reduce((n,r)=>n+r[key],0);
  return {orders:results,jobs,lots,lanes,onTime:total('onTime'),late:total('late'),unplanned:total('unplanned'),moved:total('moved')};
}

// Project the plan at an elapsed minute. Material is issued once when the
// first operation starts, even if the batch waits for a later inspection.
export function twinAt(s,plan,minute,{inbound=true}={}) {
  need(int(minute,s.horizon),'Select a time inside the planning window.');
  const used=new Map(), active=new Map();
  let waiting=plan.unplanned,work=0,transit=0,arrived=0;
  for(const j of plan.jobs) {
    if(j.steps[0].start>minute) { waiting+=j.qty; continue; }
    for(const d of j.draws) used.set(d.lot,(used.get(d.lot)||0)+d.qty);
    if(j.arrival<=minute) arrived+=j.qty;
    else if(j.steps.at(-1).end<=minute) transit+=j.qty;
    else work+=j.qty;
    for(const x of j.steps) if(x.start<=minute && x.end>minute)
      active.set(x.machine,{employee:x.employee,order:j.order});
  }
  const lotState=plan.lots.map(l=>{
    const issued=used.get(l.id)||0;
    const usable=l.state==='stock'||(l.state==='confirmed' && inbound && l.at<=minute);
    return {id:l.id,site:l.site,part:l.part,issued,available:usable?l.qty-l.reserved-issued:0};
  });
  const contains=windows=>windows.some(([a,b])=>a<=minute && b>minute);
  const machines=s.machines.map(m=>({site:m.site,id:m.id,job:active.get(m.id),
    state:contains(m.down)?'Down':contains(m.reserved)?'Booked':active.has(m.id)?'Running':'Idle'}));
  return {waiting,work,transit,arrived,lotState,machines};
}
