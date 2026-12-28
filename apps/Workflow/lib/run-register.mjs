import {custodyStockGate} from './custody.mjs';
import {enforceCrew} from './crew.mjs';
import {hash} from 'node:crypto';
import {runStep,checkReservation} from '../public/run-events.js';
import {requireThat} from './problem.mjs';
import {salesOrder} from '../src/sales.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const prefix='production:v1:';
const keyFor=i=>prefix+String(i).padStart(9,'0');

export function runDemand(snapshot) {
  const desk=snapshot.feeds.desk;
  if(desk?.state!=='verified'||desk.stale) return [];
  const latest=new Map();
  for(const e of snapshot.events) if(e.module==='desk'&&e.type==='demand_signal'&&e.site===snapshot.site.site)
    latest.set(e.id,e.record);
  return [...latest.values()].filter(d=>d.kind==='sale'&&['confirmed','fulfilled'].includes(d.status)&&salesOrder(d.order_reference))
    .map(d=>({demand:d.id,sale:d.order_reference,units:d.qty,status:d.status}));
}

// Caller holds the board transaction for the complete append. No edits to publisher data.
export function registerRuns(db,site,login,orders,cmd=null,now=Date.now(),policy=null,pulse=null) {
  const rows=db.prepare("SELECT key,value FROM settings WHERE key GLOB 'production:v1:*' ORDER BY key").all();
  const runs=[],seen=new Map();
  let previous='',version=0;
  for(const row of rows) {
    const {event,checksum}=JSON.parse(row.value);
    requireThat(row.key===keyFor(++version)&&event.site===site&&event.seq===version&&event.previous===previous&&
      digest(event)===checksum&&!seen.has(event.key),'Production history needs review.',409);
    runStep(runs,event);previous=checksum;seen.set(event.key,event);
  }
  const head=db.prepare("SELECT value FROM settings WHERE key='runHead:v1'").get()?.value;
  requireThat((!version&&!head)||previous===head,'Check production history and restore boundary.',409);
  const view=()=>({site,now,managed:!!policy,version,runs,orders:orders.map(({sale,demand,units,status})=>({sale,demand,units,status})),checksum:previous});
  if(!cmd) return view();
  const {id,key,action,reason,fields}=cmd;
  requireThat(cmd.site===site&&cmd.login===login&&fields&&typeof fields==='object'&&!Array.isArray(fields),
    'Review site, user and event details.',409);
  const request=digest({login,site,id,key,action,reason,fields});
  if(seen.has(key)) {
    requireThat(seen.get(key).request===request,'Event identifier reused with different evidence.',409);
    return view();
  }
  requireThat(version===cmd.version&&(version<5000||['pause','hold','cancel'].includes(action)),'Reload the run register or review capacity.',409);
  const r=runs.find(x=>x.id===id);
  const link=['plan','previewCrew'].includes(action)?fields:r;
  if(!['pause','cancel','hold'].includes(action)) {
    requireThat(link&&orders.some(o=>o.sale===link.sale&&o.demand===link.demand&&o.units===link.units&&
      (action!=='plan'||o.status==='confirmed')),'Check current Sales and Desk evidence.',409);
  }
  requireThat(!rows.length||now>=JSON.parse(rows.at(-1).value).event.at,'Server clock precedes the last event.',409);
  const event={site,login,id,key,action,fields,reason,at:now,seq:version+1,previous,request};
  const preview=enforceCrew(policy,site,action,link,event,pulse,runs);
  if(preview||action==='plan'||['clear','start','output','inspect','handoff'].includes(action))
    custodyStockGate(db,site,(preview??event.fields.crew??r?.crew)?.stock);
  if(action==='previewCrew') {
    try {checkReservation(runs,{facility:preview.facility,crew:preview});}
    catch(error) {requireThat(false,error.message,409);}
  }
  if(preview) return {...view(),preview:{...preview,demand:fields.demand}};
  if(r?.crew?.proof&&action==='pause') {
    try {
      const feed=pulse(now),start=r.logs.findLast(l=>l.action==='start');
      const outage=feed.events.find(e=>e.down&&e.seq>start.resources.through&&r.crew.team.some(t=>t.asset===feed.assets[e.asset]));
      if(feed.through<start.resources.through||outage&&outage.at<r.logs.at(-1).at) event.unverified=true;
      else if(outage) event.stopped=outage.at;
    } catch {event.unverified=true;}
  }
  try {runStep(runs,event);} catch(error) {requireThat(false,error.message,409);}
  previous=digest(event);
  db.prepare('INSERT INTO settings VALUES(?,?)').run(keyFor(++version),JSON.stringify({event,checksum:previous}));
  db.prepare("INSERT OR REPLACE INTO settings VALUES('runHead:v1',?)").run(previous);
  return view();
}
