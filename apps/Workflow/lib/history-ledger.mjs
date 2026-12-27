import { fabricHistory } from './fabric.mjs';
import {hash} from 'node:crypto';
import {requireThat} from './problem.mjs';
import {notices} from './supply.mjs';
import {forecastRegister} from './forecast-register.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const prefix='history:v1:';
const iso=t=>new Date(t).toISOString();
const key=e=>prefix+JSON.stringify([e.id,e.rev]);
const limit=10000;
function collect(db,site) {
  const events=[];
  function add(id,kind,time,source,label,refs,fields={}) {
    events.push({id,kind,rev:1,facility:'Network',effective:time,recorded:time,source,label,refs,...fields});
  }
  for(const n of notices(db,site).read()) {
    const po='PO/'+n.po+'/'+n.rev+'/'+n.line;
    add(po,'purchase',iso(n.at),'Purchasing · notice '+n.seq,'Purchase reference '+n.po+' line '+n.line,[]);
    add('Notice/'+n.seq,'notice',iso(n.at),'Workflow supplier notice '+n.seq,
      n.po+' · '+(n.eta===null?'ETA withdrawn':'ETA updated to '+iso(n.eta)),[po]);
  }
  for(const f of forecastRegister(db,site,null,null).history) {
    const id='Forecast/'+f.id,facility=f.facility??'Network';
    add(id,'forecast',f.issued,'Workflow · '+f.id,'Order '+f.id+' · '+f.forecast+' predicted late',
      (f.noticeSeq??[]).map(n=>'Notice/'+n),{facility,qty:f.qty,forecast:f.forecast,due:f.due});
    if(f.observed) add('Outcome/'+f.id,'outcome',f.observed,'Workflow dispatch · '+f.evidence,
      f.id+' · '+f.actual+' reported late',[id],{qty:f.qty,facility,actual:f.actual});
  }
  for(const row of db.prepare("SELECT value FROM settings WHERE key GLOB 'execution:v1:head:*' ORDER BY key").iterate()) {
    const {receipt,...entry}=JSON.parse(row.value);
    requireThat(entry.site===site&&receipt===digest(entry),'Review decision evidence.',409);
    const d=entry.decision;
    for(const h of d.history) {
      const ref='Decision/'+d.id+'/';
      add(ref+h.version,'decision',h.at,'Workflow · '+d.id+' v'+h.version,d.id+' · '+h.action+' · '+h.state,
        h.version>1?[ref+(h.version-1)]:[],h.actualCents!=null?{costCents:h.actualCents}:{});
    }
  }
  for(const r of fabricHistory(db,site)) {
    add('Sync/'+r.version,'synchronization',r.at,'Workflow integration',
      r.action+' · '+r.applied+' revisions · '+r.remaining+' pending'+(r.complete?' · checkpoint complete':''),
      r.version>1?['Sync/'+(r.version-1)]:[]);
  }
  // A PO mentioned by multiple notices retains its earliest attested reference.
  const unique=new Map();
  for(const e of events) if(!unique.has(key(e))) unique.set(key(e),e);
  return [...unique.values()];
}

// The caller holds Board.transaction across preview verification and insertion.
export function historyLedger(db,site,login,cmd=null,now=Date.now()) {
  const rows=db.prepare("SELECT key,value FROM settings WHERE key GLOB 'history:v1:*' ORDER BY key LIMIT 10001").all();
  const saved=new Map();
  for(const row of rows) {
    const {checksum,...item}=JSON.parse(row.value);
    requireThat(item.site===site&&key(item.event)===row.key&&digest(item)===checksum,'Check history integrity.',409);
    saved.set(row.key,item.event);
  }
  const view=()=>({events:[...saved.values()].slice(0,limit),truncated:saved.size>limit,issues:[]});
  if(!cmd) return view();
  requireThat(cmd.login===login,'Session changed.',403);
  function append(event) {
    requireThat(saved.size<limit,'Review archival capacity. No changes saved.',409);
    const item={site,event,accepted:iso(now),actor:login};
    db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(key(event),JSON.stringify({...item,checksum:digest(item)}));
    saved.set(key(event),event);
  }
  if(cmd.action==='correct') {
    const prev=saved.get(key(cmd));
    requireThat(prev?.kind==='outcome'&&!saved.has(key({...prev,rev:prev.rev+1}))&&now>Date.parse(prev.recorded),
      'Refresh the current outcome revision.',409);
    requireThat(Number.isSafeInteger(cmd.actual)&&cmd.actual>=0&&cmd.actual<=prev.qty&&cmd.actual!==prev.actual&&
      typeof cmd.evidence==='string'&&cmd.evidence.trim()&&cmd.evidence.length<=160,'Check changed quantity and evidence.');
    append({...prev,rev:prev.rev+1,actual:cmd.actual,recorded:iso(now),source:'Correction · '+cmd.evidence.trim(),
      label:prev.id+' · '+cmd.actual+' late after correction'});
    return view();
  }
  requireThat(['preview','accept'].includes(cmd.action),'Unknown history request.');
  const candidates=collect(db,site),pending=[],issues=[];
  let duplicates=0;
  for(const e of candidates) {
    const old=saved.get(key(e));
    if(Date.parse(e.recorded)>now||!Number.isFinite(Date.parse(e.recorded))) issues.push('Invalid time · '+e.id);
    else if(!old) pending.push(e);
    else if(digest(old)===digest(e)) duplicates++;
    else issues.push('Conflicting source · '+e.id);
  }
  const conflicts=issues.length;
  if(pending.length+saved.size>limit) issues.push('Pilot limit reached. Archive before accepting.');
  const token=digest([site,login,rows.map(r=>r.key),candidates]);
  if(cmd.action==='preview') return {token,count:pending.length,duplicates,conflicts,issues,
    sample:pending.slice(0,20).map(e=>e.id)};
  requireThat(cmd.token===token&&!issues.length,'Evidence changed or conflicted. Preview again.',409);
  pending.forEach(append);
  return view();
}
