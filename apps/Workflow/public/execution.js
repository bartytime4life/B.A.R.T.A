import { validateExecutionMetrics } from './execution-outcomes.js';

// Pure transition shared by the server and the disconnected exercise. The
// server supplies the previous record, authenticated identity and clock.
function decisionCheck(ok,message) {
  if(!ok) throw Error(message);
}
function decisionText(value) {
  decisionCheck(typeof value==='string' && value.trim() && value.length<=240,'Enter 1 to 240 characters.');
  return value.trim();
}
function decisionKey(value) {
  decisionCheck(typeof value==='string' && /^[a-zA-Z0-9_.-]{1,64}$/.test(value),'Invalid identifier.');
  return value;
}
function decisionLogin(value) {
  decisionCheck(typeof value==='string' && /^[a-zA-Z0-9_.-]{2,48}$/.test(value),'Invalid account.');
  return value.toLowerCase();
}
function decisionNumber(value,max=1e10,min=0) {
  decisionCheck(Number.isSafeInteger(value) && value>=min && value<=max,'Invalid count, amount or duration.');
  return value;
}
function decisionTime(value) {
  decisionCheck(typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value.replace(/:\d\dZ$/,v=>v.slice(0,-1)+'.000Z'),
    'Use a valid UTC date and time.');
  return new Date(value).toISOString();
}

function decisionProposal(c,actor,at) {
  const expires=decisionTime(c.expires);
  decisionCheck(expires>at,'Choose a future expiry.');
  decisionCheck(Array.isArray(c.tasks) && c.tasks.length && c.tasks.length<=50,'Provide 1 to 50 tasks.');
  const tasks=c.tasks.map(t=>{
    const due=decisionTime(t.due);
    decisionCheck(due>at && due<=expires,'Task deadlines must be in the future and within authorization.');
    decisionCheck(Array.isArray(t.depends) && t.depends.length<50 &&
      new Set(t.depends).size===t.depends.length,'Invalid prerequisites.');
    return {id:decisionKey(t.id),title:decisionText(t.title),facility:decisionText(t.facility??'Unspecified'),
      team:decisionText(t.team),owner:decisionLogin(t.owner),minutes:decisionNumber(t.minutes,525600,1),
      due,depends:t.depends.map(decisionKey),state:'planned',worker:null,evidence:null,verifier:null,verification:null};
  });
  return {id:decisionKey(c.id),title:decisionText(c.title),source:decisionText(c.source),expires,
    goal:decisionNumber(c.goal,1e6),baselineUnits:c.baselineUnits==null?null:decisionNumber(c.baselineUnits,1e6),
    marginCents:c.marginCents==null?null:decisionNumber(c.marginCents),limitCents:decisionNumber(c.limitCents),
    projectedCents:decisionNumber(c.projectedCents),predictedMetrics:validateExecutionMetrics(c.predictedMetrics),
    tasks,proposer:actor,approver:null,state:'pending',actualUnits:null,actualCents:null,evidence:null,actualMetrics:null};
}

// Longest dependency chain at nominal duration. Earliest starts assume
// parallel capacity. Flag overlapping assignments instead of promising it.
function decisionSchedule(d,at) {
  const jobs=new Map(d.tasks.map(t=>[t.id,t]));
  decisionCheck(jobs.size===d.tasks.length,'Duplicate task ID.');
  const visiting=new Set(),paths=new Map(),slots=[];
  d.warnings=[];
  function visit(id) {
    if(paths.has(id)) return paths.get(id);
    decisionCheck(jobs.has(id),'Missing prerequisite.');
    decisionCheck(!visiting.has(id),'Dependency cycle.');
    visiting.add(id);
    const t=jobs.get(id);
    const dependencies=t.depends.map(visit);
    const longest=dependencies.reduce((a,b)=>a.lengthMinutes>=b.lengthMinutes?a:b,{lengthMinutes:0,ids:[]});
    const start=Math.max(0,...dependencies.map(x=>x.finish));
    const active=t.state!=='verified' && t.state!=='submitted';
    const finish=start+(active?t.minutes:0);
    if(active && Date.parse(at)+60000*finish>Date.parse(t.due)) d.warnings.push(id+' may miss its deadline.');
    if(active) {
      const clash=slots.find(x=>x.owner===t.owner && x.start<finish && start<x.finish);
      if(clash) d.warnings.push(t.owner+' overlaps on '+clash.id+' and '+id+'.');
      slots.push({id,owner:t.owner,start,finish});
      t.state=d.state!=='approved'?'planned':t.depends.every(key=>jobs.get(key).state==='verified')?'ready':'blocked';
    }
    const path={lengthMinutes:longest.lengthMinutes+t.minutes,ids:[...longest.ids,id],finish};
    paths.set(id,path);
    visiting.delete(id);
    return path;
  }
  const critical=d.tasks.map(t=>visit(t.id)).reduce((a,b)=>a.lengthMinutes>=b.lengthMinutes?a:b);
  d.critical=critical.ids;
  d.criticalMinutes=critical.lengthMinutes;
}

export function executeDecision(previous,c,actorLogin,now) {
  const actor=decisionLogin(actorLogin),at=decisionTime(now);
  decisionCheck(c && typeof c==='object' && !Array.isArray(c),'Missing command.');
  const {action,id,version}=c;
  decisionCheck(version===(previous?.version??0),'Stale decision version. Refresh before continuing.');
  const history=previous?.history??[];
  decisionCheck(!history.length || history.at(-1).at<=at,'Decision clock moved backwards.');
  if(previous) {
    decisionCheck(previous.id===id,'Wrong decision ID.');
    decisionCheck(previous.state!=='closed' && previous.state!=='cancelled','Decision is final.');
    decisionCheck(action!=='propose','Decision already exists.');
  } else decisionCheck(action==='propose','Propose a decision first.');
  const receipt={actor,at,action,version:version+1,reason:null,task:null};
  let d;
  if(action==='propose'||action==='revise') {
    d=decisionProposal(c,actor,at);
    if(c.reviewBy!=null || previous?.reviewBy) {
      d.reviewBy=decisionTime(previous?.reviewBy??c.reviewBy);
      decisionCheck(at<=d.reviewBy,'Decision window closed. Recalculate a new plan.');
    }
    // Preserve the full approved scope across later revisions.
    receipt.plan=structuredClone(d);
  } else {
    d={...previous,tasks:structuredClone(previous.tasks)};
    const pending=d.state==='pending',approved=d.state==='approved';
    const live=pending||approved;
    const task=d.tasks.find(t=>t.id===c.task);
    if(at>=d.expires) decisionCheck(['expire','cancel','invalidate'].includes(action),'Authorization expired. Revise the plan.');
    switch(action) {
      case 'approve':
        decisionCheck(!d.reviewBy||at<=d.reviewBy,'Decision window closed. Recalculate a new plan.');
        decisionCheck(pending && actor!==d.proposer,'A different manager must approve a pending proposal.');
        decisionCheck(d.projectedCents<=d.limitCents,'Projected cost exceeds the approval limit.');
        d.state='approved';d.approver=actor;
        receipt.limitCents=d.limitCents;
        break;
      case 'reject':
      case 'cancel':
      case 'invalidate':
        decisionCheck(action==='cancel' || (action==='reject'?pending:live),'Invalid decision transition.');
        receipt.reason=decisionText(c.reason);
        d.state={reject:'rejected',cancel:'cancelled',invalidate:'invalidated'}[action];
        d.approver=null;
        break;
      case 'expire':
        decisionCheck(live && at>=d.expires,'Decision is not due to expire.');
        d.state='expired';d.approver=null;
        break;
      case 'reassign':
        decisionCheck(live && task && !task.worker,'Cannot reassign this work.');
        receipt.reason=decisionText(c.reason);
        receipt.task=task.id;
        receipt.owner=decisionLogin(c.owner);
        decisionCheck(receipt.owner!==task.owner,'Choose a different owner.');
        task.owner=receipt.owner;
        d.state='pending';d.approver=null;d.proposer=actor;
        break;
      case 'complete':
        decisionCheck(approved && task?.state==='ready' && task.owner===actor,'Only the assigned owner can submit ready work.');
        receipt.task=task.id;
        task.state='submitted';task.worker=actor;
        task.evidence=receipt.evidence=decisionText(c.evidence);
        break;
      case 'verify':
        decisionCheck(approved && task?.state==='submitted' && task.worker!==actor,'Independent verification is required.');
        receipt.task=task.id;
        task.state='verified';task.verifier=actor;
        task.verification=receipt.evidence=decisionText(c.evidence);
        break;
      case 'close':
        decisionCheck(approved && d.tasks.every(t=>t.state==='verified'),'Verify every assignment first.');
        d.actualUnits=receipt.actualUnits=c.actualUnits==null?null:decisionNumber(c.actualUnits,1e6);
        d.actualCents=receipt.actualCents=c.actualCents==null?null:decisionNumber(c.actualCents);
        d.actualMetrics=receipt.actualMetrics=validateExecutionMetrics(c.actualMetrics);
        d.evidence=receipt.evidence=decisionText(c.evidence);
        d.state='closed';
        break;
      default:throw Error('Unknown decision action.');
    }
  }
  decisionSchedule(d,at);
  receipt.state=d.state;
  d.version=receipt.version;
  d.history=structuredClone([...history,receipt]);
  return d;
}
