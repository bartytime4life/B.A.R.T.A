import { recoveryDefaults, recoveryFixture } from './optimizer.js';
import { forecast } from './forecast.js';

export const execScenes=['Baseline','Supplier delay','Press outage','Staff absence','Consequences','Decide','Recovery','Compare'];

// The exercise shares the optimizer fixture. No scenario is derived from
// business records, and the sample day is distinct from its future plan.
export function executiveScene(index) {
  if(!Number.isInteger(index)||!execScenes[index]) throw Error('Unknown exercise step.');
  const options={...recoveryDefaults(),delay:index>=1?72:0,outage:index>=2,absent:index>=3};
  return {...recoveryFixture(options),options};
}

export function execIndex(records) {
  const byId=new Map(),edges=new Map();
  for(const item of records) {
    if(byId.has(item.id)) throw Error('Duplicate evidence ID '+item.id);
    byId.set(item.id,item);edges.set(item.id,new Set());
  }
  for(const item of records) for(const ref of item.refs) {
    if(!edges.has(ref)||ref===item.id) continue;
    edges.get(item.id).add(ref);
    edges.get(ref).add(item.id);
  }
  return {byId,edges};
}
export function execSearch(index,term,type='') {
  const query=term.toLowerCase().trim();
  const rows=[];
  for(const row of index.byId.values()) {
    if(type && row.type!==type) continue;
    if([row.id,row.type,row.label,row.status,row.owner].some(v=>String(v??'').toLowerCase().includes(query))) rows.push(row);
  }
  return rows.sort((a,b)=>Number(b.id.toLowerCase()===query)-Number(a.id.toLowerCase()===query)||a.id.localeCompare(b.id));
}
export function execReach(index,id,depth=1) {
  if(!index.byId.has(id)) return [];
  const found=new Set([id]),paths=[[id]];
  for(const path of paths) {
    if(path.length>depth) continue;
    for(const next of index.edges.get(path.at(-1))) {
      if(!found.has(next)){found.add(next);paths.push([...path,next]);}
    }
  }
  return paths.slice(1);
}

export function executiveModel(data,ctx) {
  const rows=[...data.records];
  const alerts=[],ideas=[],facilities=[];
  const add=(id,type,label,status,refs=[],owner='Planning')=>rows.push({id,type,label,status,refs,owner});
  const issue=(id,title,role,detail,due,refs)=>alerts.push({id,title,role,detail,due,refs});
  const groups=new Map();
  for(const task of data.tasks) {
    const refs=task.refs.filter(x=>typeof x==='string');
    const id='Task/'+task.id;
    add(id,'Task',task.title,task.severity,refs,task.duty);
    const key=refs[0]||id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push({...task,id});
  }
  for(const [ref,tasks] of groups) {
    const first=tasks[0];
    issue('work/'+ref,first.title,first.duty,tasks.length+' open Workflow item(s) · '+ref,
      first.due||null,tasks.map(t=>t.id));
  }
  for(const f of data.feeds) if(f.state!=='verified')
    issue('source/'+f.id,'Verify '+f.id+' feed','Operations','Source is '+f.state+'. Treat coverage as incomplete.',null,[]);
  let prediction=null;
  if(ctx) {
    const {s,r,now}=ctx;
    if(s.workspace!==data.site||s.sample!==data.demo) throw Error('Workspace or mode mismatch');
    prediction=forecast(s,r,now,{lead:data.demo?480:null,fee:data.demo?300:null,rate:data.demo?125:null});
    const ref=id=>'Plan/'+id;
    const affected=r.orders.filter(o=>o.blocked||o.before>o.onTime);
    const names=affected.map(o=>o.id);
    const causes=[...r.open,...r.changes.filter(c=>c.short).map(c=>c.po)];
    if(causes.length||r.plan.unplanned||r.plan.late) {
      const d=prediction.intervention;
      const reason=causes.length?causes.join(' + '):'Capacity review';
      issue('plan/'+reason,reason,'Production',r.plan.unplanned+' unscheduled · '+r.plan.late+' late · '+
        (names.length?names.join(', '):'Review original open demand'),d?.deadline?new Date(d.deadline).toISOString():null,
        [...affected.map(o=>ref('order/'+o.id)),...r.open.map(x=>ref('machine/'+x)),...r.changes.map(c=>ref('lot/'+c.lot))]);
    }
    for(const q of prediction.qualifications)
      issue('skill/'+q.employee+'/'+q.skill,'Qualification window ends','Training',q.employee+' · '+q.skill+' · '+q.site,
        new Date(q.until).toISOString(),[ref('person/'+q.employee)]);
    for(const site of s.sites) {
      const jobs=r.plan.jobs.filter(j=>j.site===site.id);
      const units=jobs.reduce((n,j)=>n+j.qty,0);
      const machines=s.machines.filter(m=>m.site===site.id);
      const down=machines.filter(m=>r.open.includes(m.id)).length;
      facilities.push({id:site.id,name:site.name,units,down,machines:machines.map(m=>m.id),
        crew:[...new Set(jobs.flatMap(j=>j.steps.map(x=>x.employee)))],orders:[...new Set(jobs.map(j=>j.order))]});
      add(ref('site/'+site.id),'Facility',site.name,units+' scheduled');
    }
    for(const m of s.machines) add(ref('machine/'+m.id),'Equipment',m.id+' · '+m.operation,
      r.open.includes(m.id)?'Open outage':m.down.length?'Calendar block':'Check calendar',[ref('site/'+m.site)]);
    for(const p of s.people) add(ref('person/'+p.id),'Employee',p.id,p.skills.filter(q=>q.passed).map(q=>q.id).join(', '),[ref('site/'+p.site)]);
    const seenPO=new Set();
    for(const l of r.plan.lots) {
      const refs=[ref('site/'+l.site)];
      if(l.po) {
        const id=ref('po/'+l.po);
        if(!seenPO.has(id)) {
          add(id,'Planned supply',l.po+' · '+l.vendor,'Snapshot',data.demo?[]:[l.po]);seenPO.add(id);
        }
        refs.push(id);
      }
      add(ref('lot/'+l.id),'Material',l.part+' · '+l.site,l.state+' · '+l.used+' allocated',refs);
    }
    for(const o of r.orders) {
      const id=ref('order/'+o.id);
      add(id,'Commitment',o.id+' · '+o.item,o.onTime+' of '+o.qty+' on time',[o.id]);
    }
    for(const [phase,plan] of [['Original',r.base],['Replan',r.plan]]) plan.jobs.forEach((j,i)=>{
      add(ref(phase+'/'+(i+1)),phase+' batch',j.order+' × '+j.qty,j.arrival<=j.due?'On time':'Late',
        [ref('order/'+j.order),...j.steps.flatMap(x=>[ref('machine/'+x.machine),ref('person/'+x.employee)]),...j.draws.map(x=>ref('lot/'+x.lot))]);
    });
    const diff=r.plan.onTime-r.hold;
    if(diff) ideas.push({title:diff>0?'Consider network dispatch':'Keep unaffected assignments',
      detail:Math.abs(diff)+' additional on-time units versus '+(diff>0?'holding':'rescheduling')+'. Verify staffing and transport costs.'});
    if(r.plan.onTime>r.home.onTime) ideas.push({title:'Check inter-site lanes',detail:
      (r.plan.onTime-r.home.onTime)+' more on-time units than home sites alone. Confirm dispatch capacity. Do not add this to other gains.'});
    if(prediction.qualifications.length) ideas.push({title:'Review qualification coverage',detail:'Training · Check renewal or qualified backup before the next expiry. Cost and benefit unknown.'});
  }
  alerts.sort((a,b)=>(a.due||'~').localeCompare(b.due||'~')||a.id.localeCompare(b.id));
  return {alerts,ideas,facilities,prediction,index:execIndex(rows)};
}

// Exact references only. Never treat fuzzy search results as an answer.
export function execAnswer(index,text) {
  const tokens=new Set(text.toLowerCase().split(/[^a-z0-9_./-]+/).map(s=>s.replace(/\.$/,'')));
  const hits=[...index.byId.values()].filter(row=>tokens.has(row.id.toLowerCase()));
  if(hits.length!==1) return {status:'ABSTAIN',text:'Include one exact record ID from Evidence.'};
  const row=hits[0];
  return {status:'ANSWER',id:row.id,text:[row.type,row.status,row.owner,
    index.edges.get(row.id).size+' direct links'].join(' · ')};
}
