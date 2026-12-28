import {resourceCheck} from './resource-check.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {hash} from 'node:crypto';
import {siteDate} from './report.mjs';
import {requireThat} from './problem.mjs';

const code=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(x);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const unique=a=>new Set(a).size===a.length;
const check=(v,m='Check approved crew, resources and lot evidence.')=>requireThat(v,m,409);

// Manager-controlled local policy. Only opaque codes and decision evidence leave the reader.
export function crewEvidence(path,site,link,now,pulse,event,runs) {
  check(path&&isAbsolute(path),'Crew policy unavailable.');
  const policy=JSON.parse(readFileSync(path,'utf8'));
  const {workspace,zone,training,slots}=policy;
  check(policy.version===1&&policy.site===site&&isAbsolute(training)&&code(workspace)&&typeof zone==='string');
  const transfer=['previewHandoff','handoff'].includes(event?.action);
  const history=policy.handoffs??[];
  const pool=[...slots,...history].filter(x=>x.demand===link.demand);
  const signature=x=>hash('sha256',JSON.stringify([workspace,zone,x,policy.resources.purchasing]));
  if(transfer) {
    check(link.state==='Paused'&&!link.expired&&link.crew?.proof&&policy.resources&&link.good<link.units,
      'Pause unfinished verified work before handoff.');
    for(const log of link.logs.filter(x=>['plan','handoff'].includes(x.action))) {
      const old=log.fields.crew;
      check(pool.filter(x=>x.review===old.review&&signature(x)===old.fingerprint).length===1,
        'Restore the original reviewed slots.');
    }
  }
  const matches=transfer?history.filter(x=>x.demand===link.demand&&x.after===link.crew.review):
    link.crew?.after?history.filter(x=>x.demand===link.demand&&x.review===link.crew.review):
    slots.filter(x=>x.demand===link.demand);
  check(matches.length===1,'Expected one reviewed slot for this demand.');
  const s=matches[0],{facility,stations,lot}=s;
  const start=Date.parse(s.start),end=Date.parse(s.end);
  check(s.start?.endsWith('Z')&&s.end?.endsWith('Z')&&start<end&&end>now&&end-start<=86400000&&
    s.sale===link.sale&&s.units===link.units&&code(facility)&&s.released===true&&code(s.review),
    'Review the released shift window, sale and planned quantity.');
  check(Array.isArray(stations)&&stations.length>0&&stations.length<=20&&
    ['operator','person','asset'].every(k=>unique(stations.map(x=>x[k]))));
  // One canonical operator code per Training person across the workspace.
  const roster=[...slots,...history].flatMap(x=>x.stations);
  for(const a of stations) {
    check(code(a.operator)&&code(a.asset)&&code(a.skill)&&positive(a.person)&&a.available===true&&a.restricted===false&&
      a.maintenanceReleased===true&&Array.isArray(a.courses)&&a.courses.length&&a.courses.every(positive)&&unique(a.courses)&&
      roster.every(x=>(x.operator===a.operator)===(x.person===a.person)),
      'Restricted or ambiguous operator, asset or course mapping.');
  }
  check(code(lot.sku)&&code(lot.id)&&positive(lot.opening)&&lot.opening<=1e9&&positive(lot.perUnit)&&
    positive(lot.reserve)&&lot.reserve<=lot.opening&&lot.reserve>=lot.perUnit*s.units&&lot.available===true,
    'Stock missing, held or insufficient for reservation.');
  if(transfer) {
    const skills=rows=>JSON.stringify(rows.map(t=>t.skill).sort());
    check(unique(pool.map(x=>x.review))&&s.review!==link.crew.review&&
      !link.logs.some(l=>l.fields.crew?.review===s.review)&&facility===link.facility&&
      start>=link.intervals.at(-1).end&&skills(stations)===skills(link.crew.team),
      'Use a new, non-overlapping same-site shift with matching skills.');
    check(!runs.some(r=>r!==link&&!['Cancelled','Complete'].includes(r.state)&&
      (r.crew?start<r.crew.end&&r.crew.start<end:r.state==='Running')&&
      (r.crew?.team??[r]).some(t=>stations.some(a=>a.asset===t.asset||a.operator===t.operator))),
      'Replacement conflicts with another assignment.');
  }
  const from=siteDate(zone,new Date(start)),through=siteDate(zone,new Date(end-1));
  const db=new DatabaseSync(training,{readOnly:true});
  try {
    db.exec('BEGIN');
    check(db.prepare('SELECT value FROM draft_workspace WHERE id=1').get()?.value===workspace,'Wrong Training workspace.');
    const read=db.prepare(`SELECT a.passed,a.due,p.ended FROM assignments a
      JOIN people u ON u.id=a.person JOIN courses c ON c.id=a.course LEFT JOIN plan p ON p.assignment=a.id
      WHERE a.person=? AND a.course=? AND NOT EXISTS(SELECT 1 FROM archive
        WHERE (kind='person' AND id=a.person) OR (kind='course' AND id=a.course))`);
    const team=stations.map(({operator,asset,skill,person,courses})=>{
      const required=db.prepare("SELECT course FROM requirements JOIN people ON people.role=requirements.role COLLATE NOCASE OR requirements.role='Everyone' WHERE people.id=?").all(person);
      for(const course of new Set([...courses,...required.map(x=>x.course)])) {
        const row=read.get(person,course);
        check(row&&!row.ended&&date(row.passed)&&row.passed<=from&&row.passed<=siteDate(zone,new Date(now)),
          'Missing active Training pass. Review qualifications.');
        check(row.due===null||date(row.due)&&row.due>=through,'Qualification expires before shift completion.');
      }
      return {operator,asset,skill};
    });
    const live=Object.hasOwn(policy,'resources');
    const proof=live?resourceCheck(policy,s,pulse,event,link,runs):null;
    if(live) event.resources=proof;
    const fingerprint=hash('sha256',JSON.stringify(live?[workspace,zone,s,policy.resources.purchasing]:[workspace,zone,s]));
    return {facility,start,end,team,review:s.review,fingerprint,...(s.after?{after:s.after}:{}),
      ...(live?{proof}:{}),stock:{...(live?{trace:lot.trace,unit:lot.unit,bin:lot.bin}:{}),sku:lot.sku,lot:lot.id,opening:lot.opening,reserve:lot.reserve,perUnit:lot.perUnit}};
  } finally {db.close();}
}

export function enforceCrew(path,site,action,link,event,pulse,runs) {
  if(!['previewHandoff','handoff','previewCrew','plan','clear','start','output','issue','inspect'].includes(action)) return;
  if(!path&&!link?.crew&&!['previewCrew','previewHandoff','handoff'].includes(action)) return;
  check(path,'Restore the approved crew policy before continuing.');
  let crew;
  try {crew=crewEvidence(path,site,link,event.at,pulse,event,runs);}
  catch(e) {if(e.status===409) throw e;check(false,'Crew policy or Training unavailable.');}
  const token=crew.proof?hash('sha256',JSON.stringify([crew.fingerprint,crew.proof])):crew.fingerprint;
  if(['previewHandoff','handoff'].includes(action)) {
    check(JSON.stringify(crew.stock)===JSON.stringify(link.crew.stock),'Keep the same lot and reservation.');
    const approval=hash('sha256',JSON.stringify([token,link.id,event.previous]));
    if(action==='previewHandoff') return {...crew,fingerprint:approval,handoff:link.id};
    check(event.fields.approval===approval,'Preview the current handoff before accepting.');
    event.fields={crew};
    event.training='Qualified';
    return;
  }
  if(action==='previewCrew') return {...crew,fingerprint:token};
  if(action==='plan') {
    check(event.fields.approval===token,'Preview the current crew before reserving.');
    const {approval,...fields}=event.fields;
    check(!link.crew,'Use the server-approved crew only.');
    const {operator,asset,skill}=crew.team[0];
    event.fields={...fields,facility:crew.facility,operator,asset,skill,crew};
  } else {
    check(link.crew?.fingerprint===crew.fingerprint,'Approved resources changed. Review the plan.');
    if(action==='clear') check(event.fields.until>=crew.end,'Clearance must cover the whole shift.');
    if(action!=='clear') check(event.at>=crew.start&&event.at<crew.end,'Outside approved shift.');
  }
  event.training='Qualified';
}
