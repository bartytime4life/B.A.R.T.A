import { hash } from 'node:crypto';
import { requireThat } from './problem.mjs';
import { buildReport } from '../src/report.mjs';
import ownership from '../docs/alignment/ownership.json' with {type:'json'};

const digest=value=>hash('sha256',JSON.stringify(value));
const owners=['desk','shipping','purchasing','ledger'];
const types=['demand_signal','material_requirement','purchase_order','receipt','shipment','vendor_invoice','payment'];
const only=(row,keys)=>row&&typeof row==='object'&&Object.keys(row).every(k=>keys.includes(k));
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(x);
const cents=n=>Number.isSafeInteger(n)&&n>0&&n<=1e12;
const same=(a,b)=>digest(a)===digest(b);
const cap=8000;

// Only source-owned, reader-validated fields enter the local mirror. Supplier
// payments and customer remittances belong to distinct namespaces.
export function fabricSource(snapshot) {
  const site=snapshot.site.site;
  const feeds=owners.map(id=>{
    const f=snapshot.feeds[id];
    return {id,state:f?.stale?'stale':f?.state??'missing',latest:f?.latestAt??null};
  });
  const events=[],seen=new Map();
  for(const e of snapshot.events) {
    if(!types.includes(e.type)||!feeds.some(f=>f.id===e.module&&f.state==='verified')) continue;
    requireThat(e.site===site&&ownership.records[e.type].owner===e.module&&e.id===e.record.id&&validId(e.id),
      'Check publisher identity.',409);
    const id=[site,e.module,e.type,e.id].join('/');
    requireThat(e.rev===(seen.get(id)??0)+1,'Review source revision sequence.',409);
    seen.set(id,e.rev);
    events.push({key:id+'/'+e.rev,id:e.id,owner:e.module,type:e.type,rev:e.rev,at:e.at,
      status:e.record.status,fingerprint:digest(e.record)});
  }
  const report=buildReport(snapshot);
  const latest=new Map(snapshot.events.filter(e=>types.includes(e.type)&&feeds.some(f=>f.id===e.module&&f.state==='verified')).map(e=>[e.type+'/'+e.id,e.record]));
  const rows=type=>[...latest].filter(([k])=>k.startsWith(type+'/')).map(([,r])=>r);
  const requirements=rows('material_requirement'),orders=rows('purchase_order'),receipts=rows('receipt');
  const sales=report.dispatch.map(d=>{
    const mr=requirements.filter(r=>r.sources?.includes(d.id)).map(r=>r.id);
    const po=orders.filter(r=>r.lines.some(l=>mr.includes(l.mr))).map(r=>r.id);
    const received=receipts.filter(r=>po.includes(r.purchase_order)).map(r=>r.id);
    return {id:d.id,qty:d.qty,fulfilled:d.fulfilled,shipped:d.shipped,returned:d.returned,remaining:d.remaining,due:d.due,
      note:d.note,mr,po,received,refs:d.refs};
  });
  const findings=report.findings.map(({code,title,severity,refs,resolver})=>({code,title,severity,refs,resolver}));
  return {site,feeds,events,sales,findings,currency:snapshot.site.currency};
}

function receivables(source,file,prior) {
  const rows=[],invoices=new Set(),orders=new Set(),payments=new Set(),sales=new Set();
  if(!file) return prior;
  requireThat(only(file,['site','version','currency','rows'])&&file.version===1&&file.site===source.site&&source.currency==='USD'&&file.currency==='USD'&&
    Array.isArray(file.rows)&&file.rows.length<=500,'Check receivables version, workspace, currency or size.');
  for(const r of file.rows) {
    const d=source.sales.find(x=>x.id===r?.demand);
    requireThat(d&&only(r,['sale','invoice','demand','units','totalCents','payments'])&&validId(r.sale)&&validId(r.invoice)&&!sales.has(r.sale)&&!orders.has(r.demand)&&!invoices.has(r.invoice)&&
      Number.isSafeInteger(r.units)&&r.units>0&&r.units<=d.qty&&cents(r.totalCents)&&Array.isArray(r.payments)&&r.payments.length<=100,
      'Unknown order, duplicate identity or invalid invoice. Resolve at source.',409);
    orders.add(r.demand);invoices.add(r.invoice);sales.add(r.sale);
    const paid=r.payments.map(p=>{
      requireThat(only(p,['id','cents'])&&validId(p?.id)&&!payments.has(p.id)&&cents(p.cents),'Duplicate or invalid customer payment.',409);
      payments.add(p.id);return {id:p.id,cents:p.cents};
    });
    requireThat(paid.reduce((a,b)=>a+b.cents,0)<=r.totalCents,'Overpayment needs Accounting review.',409);
    rows.push({sale:r.sale,demand:r.demand,invoice:r.invoice,units:r.units,totalCents:r.totalCents,payments:paid});
  }
  for(const old of prior) {
    const row=rows.find(r=>r.invoice===old.invoice);
    requireThat(row&&same({...row,payments:row.payments.slice(0,old.payments.length)},old),
      'Existing mappings and payments must be preserved. Review the full export.',409);
  }
  return rows;
}
export function fabricReconcile(source,ar) {
  return source.sales.map(d=>{
    const r=ar.find(x=>x.demand===d.id);
    const problems=[];
    const available=id=>source.feeds.find(f=>f.id===id)?.state==='verified';
    if(!available('shipping')||!Number.isSafeInteger(d.shipped)) problems.push('Shipping evidence unavailable');
    if(!available('purchasing')) problems.push('Purchasing evidence unavailable');
    if(d.note&&(d.fulfilled!==d.qty||d.remaining!==0||d.returned!==0||d.shipped!==d.qty)) problems.push(d.note);
    if(!d.mr.length) problems.push('Check material coverage');
    if(!r) problems.push('Customer invoice unknown');
    if(r&&d.shipped!==r.units) problems.push('Invoice and shipment quantities differ');
    if(d.returned!==0) problems.push('Review returns and credits');
    if(d.fulfilled!==d.qty||d.shipped!==d.qty||d.remaining!==0) problems.push('Delivery reconciliation open');
    const balance=r?r.totalCents-r.payments.reduce((a,p)=>a+p.cents,0):null;
    if(balance>0) problems.push('Customer balance outstanding');
    return {...d,ar:r??null,balance,problems,state:problems.length?'Review':'Matched quantities and payment'};
  });
}

const stateKey='fabric:v1:state';
const read=db=>db.prepare('SELECT value FROM settings WHERE key=?').get(stateKey);
function stateFor(db,site) {
  const row=read(db);
  if(!row) return {site,version:0,ar:[],checkpoint:null,queue:null,paused:false};
  const {checksum,...s}=JSON.parse(row.value);
  requireThat(s.site===site&&checksum===digest(s),'Check the integration checkpoint and workspace.',409);
  return s;
}
export function fabricHistory(db,site) {
  return db.prepare("SELECT value FROM settings WHERE key GLOB 'fabric:v1:receipt:*' ORDER BY key").all().map(row=>{
    const {checksum,...r}=JSON.parse(row.value);
    requireThat(r.site===site&&checksum===digest(r),'Check synchronization receipt.',409);
    return r;
  });
}

// POSTs are wrapped by Board.transaction. A reviewed set is immutable until
// drained or discarded. A changed source requires a fresh preview.
export function fabric(db,snapshot,login,cmd=null) {
  const source=fabricSource(snapshot),{site,feeds,events}=source;
  const s=stateFor(db,site);
  const basis=digest([site,source.currency,feeds,events,source.sales]);
  const seen=new Map(db.prepare("SELECT key,value FROM settings WHERE key GLOB 'fabric:v1:event:*'").all()
    .map(r=>[r.key.slice(16),digest(JSON.parse(r.value))]));
  const pending=events.filter(e=>!seen.has(e.key));
  const blocked=feeds.filter(f=>f.state!=='verified').map(f=>f.id+' · '+f.state);
  const incoming=new Map(events.map(e=>[e.key,e]));
  for(const [k,v] of seen) if(!incoming.has(k)||digest(incoming.get(k))!==v) blocked.push('Missing or divergent revision · '+k);
  if(events.length>cap) blocked.push('Pilot capacity exceeded');
  const stale=!!s.queue&&s.queue.basis!==basis;
  const view=()=>({site,feeds,blocked,stale,version:s.version,pending:pending.length,duplicates:events.length-pending.length,
    canUndo:!!s.lastMapping,paused:s.paused,queue:s.queue?{reviewer:s.queue.reviewer,at:s.queue.at,remaining:s.queue.keys.length,total:s.queue.total}:null,
    checkpoint:s.checkpoint,current:s.checkpoint?.basis===basis&&!s.queue&&!blocked.length,orders:fabricReconcile(source,s.ar),staged:s.queue?.ar??null,findings:source.findings});
  if(!cmd) return view();
  requireThat(cmd.login===login&&cmd.version===s.version,'Review the latest session and checkpoint.',409);
  const at=new Date().toISOString();
  let applied=0;
  if(cmd.action==='undo') {
    requireThat(!s.queue&&s.lastMapping&&typeof cmd.reason==='string'&&cmd.reason.trim()&&cmd.reason.length<=160,
      'Check mapping history, pending work and reason.',409);
    const row=db.prepare('SELECT value FROM settings WHERE key=?').get('fabric:v1:mapping:'+s.lastMapping);
    requireThat(row,'Check mapping history.',409);
    const {checksum,...entry}=JSON.parse(row.value);
    requireThat(entry.site===site&&digest(entry)===checksum&&same(entry.after,s.ar),'Review mapping evidence.',409);
    s.ar=entry.before;s.lastMapping=entry.previous;s.checkpoint=null;
  } else if(['preview','stage'].includes(cmd.action)) {
    requireThat(source.sales.length<=100,'Review capacity exceeded. No import permitted.',409);
    requireThat(!s.queue,'Finish or discard the staged batch.',409);
    const ar=receivables(source,cmd.file,s.ar);
    const token=digest([site,login,s.version,basis,ar]);
    if(cmd.action==='preview') return {...view(),token,orders:fabricReconcile(source,ar),changed:!same(ar,s.ar)};
    requireThat((pending.length||!same(ar,s.ar)||s.checkpoint?.basis!==basis)&&!blocked.length&&cmd.token===token,'Evidence changed or blocked. Review again.',409);
    const keys=pending.map(e=>e.key);
    s.queue={keys,total:keys.length,basis,ar,reviewer:login,at};s.paused=false;
  } else {
    requireThat(s.queue,'No reviewed batch.',409);
    if(cmd.action==='discard'){s.queue=null;s.paused=false;}
    else if(cmd.action==='pause'||cmd.action==='resume') s.paused=cmd.action==='pause';
    else {
      requireThat(cmd.action==='advance'&&!s.paused&&!stale&&!blocked.length,'Paused or changed evidence. Review before continuing.',409);
      const put=db.prepare('INSERT INTO settings VALUES(?,?)');
      const keys=s.queue.keys.splice(0,100);
      for(const k of keys) put.run('fabric:v1:event:'+k,JSON.stringify(incoming.get(k)));
      applied=keys.length;
      if(!s.queue.keys.length) {
        if(!same(s.ar,s.queue.ar)) {
          const entry={site,previous:s.lastMapping??null,before:s.ar,after:s.queue.ar,reviewer:s.queue.reviewer,at};
          s.lastMapping=s.version+1;
          put.run('fabric:v1:mapping:'+s.lastMapping,JSON.stringify({...entry,checksum:digest(entry)}));
        }
        s.ar=s.queue.ar;
        s.checkpoint={at,basis,reviewer:s.queue.reviewer,count:events.length,orders:s.ar.length};
        s.queue=null;
      }
    }
  }
  s.version++;
  const receipt={site,login,at,version:s.version,action:cmd.action,applied,basis,remaining:s.queue?.keys.length??0,
    mapping:digest(s.ar),reason:cmd.action==='undo'?cmd.reason.trim():null,complete:cmd.action==='advance'&&!s.queue};
  db.prepare('INSERT INTO settings VALUES(?,?)').run('fabric:v1:receipt:'+String(s.version).padStart(12,'0'),JSON.stringify({...receipt,checksum:digest(receipt)}));
  db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(stateKey,JSON.stringify({...s,checksum:digest(s)}));
  return {...view(),pending:pending.length-applied,duplicates:events.length-pending.length+applied};
}
