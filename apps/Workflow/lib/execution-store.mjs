import { hash } from 'node:crypto';
import { executeDecision } from '../public/execution.js';
import { Problem, requireThat } from './problem.mjs';

// Earlier Workflow installations reject extra tables. Keep immutable revisions
// next to the other versioned settings so the existing SQLite backup covers all.
const digest=value=>hash('sha256',JSON.stringify(value));
const prefix='execution:v1:';
export function executionBasis(snapshot,notices,equipment) {
  const {site,feeds,events}=snapshot;
  return digest([site.site,site.currency,feeds,events,notices,equipment?.assets,equipment?.events]);
}

function overlaps(decision,others) {
  const conflicts=new Set();
  for(const task of decision.tasks) {
    if(task.state==='verified') continue;
    const end=Date.parse(task.due);
    for(const other of others) {
      if(other.id===decision.id || other.state!=='approved') continue;
      for(const t of other.tasks) {
        const b=Date.parse(t.due);
        if(t.owner===task.owner && t.state!=='verified' && end-task.minutes*60000<b && b-t.minutes*60000<end)
          conflicts.add(task.owner+' · '+task.id+' may overlap '+other.id+' / '+t.id);
      }
    }
  }
  return [...conflicts];
}

function checkedHeads(db,site) {
  return db.prepare("SELECT key,value FROM settings WHERE key GLOB 'execution:v1:head:*' ORDER BY key").all().map(row=>{
    const {receipt,...entry}=JSON.parse(row.value);
    requireThat(receipt===digest(entry)&&entry.site===site&&row.key===prefix+'head:'+entry.decision.id,
      'Decision history needs review.',409);
    return {...entry,receipt};
  });
}

// The basis identifies a shared snapshot, never an order-level allocation.
export function closedContext(db,site,history) {
  const bases=new Set(history.map(x=>x.basis));
  return checkedHeads(db,site).filter(x=>x.decision.state==='closed'&&bases.has(x.basis))
    .map(({basis,decision:d,receipt})=>({basis,receipt,id:d.id,title:d.title,
      approved:d.history.findLast(e=>e.action==='approve')?.at,closed:d.history.at(-1).at,
      owners:[...new Set(d.tasks.map(t=>t.owner))],goal:d.goal,reported:d.actualUnits,
      projected:d.projectedCents,cost:d.actualCents}));
}

// Run within Board.transaction for every POST. No GET creates tasks or edits
// decisions. A changed source renders the stored approval ineffective.
export function executionRegister(db,{site,basis,people,login,demo,now=new Date().toISOString()},command=null) {
  const actor=command?.simulate??login;
  requireThat(!command?.expectedLogin||command.expectedLogin===login,'Session changed. Reload before recording work.',403);
  requireThat(!command || !Object.hasOwn(command,'simulate') || demo,'Simulation is limited to demo mode.',403);
  requireThat(people.includes(login)&&people.includes(actor),'Active manager required.',403);
  const items=checkedHeads(db,site);
  function view(item) {
    const d=structuredClone(item.decision);
    d.receipt=item.receipt;
    if(['pending','approved'].includes(d.state)) {
      if(Date.parse(now)>=Date.parse(d.expires)) {
        d.state='expired';d.holdReason='Approval window expired. Revise deadlines.';
      } else if(item.basis!==basis || [d.proposer,d.approver,...d.tasks.map(t=>t.owner)].some(a=>a&&!people.includes(a))) {
        d.state='invalidated';d.holdReason='Source records or manager access changed. Recheck the plan and submit a revision.';
      }
      if(d.holdReason) for(const t of d.tasks) if(t.state!=='verified') t.state='blocked';
    }
    return d;
  }
  if(command) {
    const c=command;
    requireThat(typeof c.id==='string' && /^[a-zA-Z0-9_.-]{1,64}$/.test(c.id),'Check decision ID.');
    const prior=items.find(x=>x.decision.id===c.id);
    const request=digest([actor,c]);
    // A transport retry returns the existing result, never a second task set.
    if(prior?.request!==request) {
      const previous=prior?.decision??null;
      requireThat(c.version===(previous?.version??0),'Version changed. Reload and check the latest decision.',409);
      if(['propose','revise','approve'].includes(c.action))
        requireThat(c.basis===basis,'Evidence changed. Reload and review the sources.',409);
      if(prior && view(prior).holdReason && !['cancel','revise','expire','invalidate'].includes(c.action))
        throw new Problem(view(prior).holdReason,409);
      let decision;
      try {decision=executeDecision(previous,c,actor,now);}
      catch(e) {throw new Problem(e.message,409);}
      if(['pending','approved'].includes(decision.state)) {
        requireThat(decision.tasks.every(t=>people.includes(t.owner)),'Select active manager owners.',409);
        if(c.action==='approve') requireThat(!overlaps(decision,items.map(view)).length,
          'Another approved plan reserves this owner near the deadline. Revise timing or ownership.',409);
      }
      const entry={site,basis,decision,request,previous:prior?.receipt??null};
      const row={...entry,receipt:digest(entry)};
      const json=JSON.stringify(row);
      db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(prefix+'revision:'+c.id+':'+decision.version,
        JSON.stringify({site,basis,request,previous:entry.previous,receipt:row.receipt,event:decision.history.at(-1)}));
      db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(prefix+'head:'+c.id,json);
      if(prior) items.splice(items.indexOf(prior),1,row);
      else items.push(row);
    }
  }
  const decisions=items.map(view).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for(const d of decisions) d.conflicts=['pending','approved'].includes(d.state)?overlaps(d,decisions):[];
  return {decisions,people,login,basis};
}
