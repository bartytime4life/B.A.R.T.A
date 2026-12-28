import { economics } from './order-economics.mjs';
import { siteDate } from './report.mjs';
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
const windowSize=8000, pageSize=100;
const left=q=>q?.cursor!=null?q.total-q.cursor:q?.keys.length??0;
function pageOf(source,ar,start,limit) {
  if(!limit) return fabricReconcile(source,ar);
  return fabricReconcile({...source,sales:source.sales.slice(start,start+pageSize)},ar);
}

// Only source-owned, reader-validated fields enter the local mirror. Supplier
// payments and customer remittances belong to distinct namespaces.
export function materialLinks(dispatch,requirements,orders,receipts) {
  // Preserve source order and line-level identity without rescanning every PO per sale.
  const group=(records,keys)=>{
    const map=new Map();
    for(const r of records) for(const k of new Set(keys(r))) if(k) {
      if(!map.has(k)) map.set(k,[]);
      map.get(k).push(r.id);
    }
    return map;
  };
  const byDemand=group(requirements,r=>r.sources??[]);
  const byRequirement=group(orders,r=>r.lines.map(l=>l.mr));
  const byPO=group(receipts,r=>[r.purchase_order]);
  const ordered=records=>new Map(records.map((r,i)=>[r.id,i]));
  const poOrder=ordered(orders),receiptOrder=ordered(receipts);
  const gather=(ids,map,order)=>[...new Set(ids.flatMap(id=>map.get(id)??[]))].sort((a,b)=>order.get(a)-order.get(b));
  return dispatch.map(d=>{
    const mr=byDemand.get(d.id)??[];
    const po=gather(mr,byRequirement,poOrder);
    const received=gather(po,byPO,receiptOrder);
    return {id:d.id,qty:d.qty,fulfilled:d.fulfilled,shipped:d.shipped,returned:d.returned,remaining:d.remaining,due:d.due,
      note:d.note,mr,po,received,refs:d.refs};
  });
}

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
  const sales=materialLinks(report.dispatch,requirements,orders,receipts);
  const findings=report.findings.map(({code,title,severity,refs,resolver})=>({code,title,severity,refs,resolver}));
  const lines=new Map();
  for(const sh of rows('shipment')) if(sh.kind==='sale'&&['shipped','delivered'].includes(sh.status))
    for(const line of sh.lines) lines.set(sh.id+'/'+line.line,line);
  const payableLines=report.orders.filter(x=>x.status!=='cancelled').map(x=>{
    const missing=x.mismatch||![x.qty,x.receipts,x.billed].every(Number.isSafeInteger);
    const excess=missing?null:Math.max(0,x.billed-x.receipts);
    const status=missing?'Check source coverage':excess?'Billed above receipt':
      x.billed===x.receipts&&x.qty===x.receipts?'Quantities agree':'Review partial or excess quantities';
    return {po:x.po,line:x.line,qty:x.qty,receipts:x.receipts,billed:x.billed,unit:x.unit,
      excess,status,refs:x.ledgerRefs};
  });
  return {saleLinks:report.sales,site,feeds,events,sales,findings,lines,payableLines,currency:snapshot.site.currency};
}

const dateOnly=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const positive=x=>Number.isSafeInteger(x)&&x>0&&x<=1e9;
const journal=x=>Number.isSafeInteger(x)&&x>0;
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
const outstanding=r=>r.void?0:r.totalCents-sum(r.credits,'cents')-sum(r.payments.filter(p=>!p.reversal),'cents')+sum(r.credits,'refund');

// Version 2 derives order identity from verified shipment lines, never from a memo or amount.
function ledgerRows(source,file,prior) {
  if(file?.version===2) return ledgerParts(source,[file],prior);
  requireThat(file?.version===3&&only(file,['version','parts'])&&Array.isArray(file.parts),'Check Ledger parts.',409);
  return ledgerParts(source,file.parts,prior);
}

// All parts share the same uniqueness and quantity indexes. Only a complete,
// validated set can be staged. Each part retains the v2 contract.
export function ledgerParts(source,parts,prior=[]) {
  const ids=new Set(),used=new Map(),rows=[],demands=new Set(source.sales.map(d=>d.id));
  const check=(ok,msg='Check Ledger allocation or journal evidence.')=>requireThat(ok,msg,409);
  const unique=id=>!ids.has(id)&&ids.add(id);
  check(parts.length>0);
  for(const file of parts) {
    check(file?.version===2&&only(file,['version','site','currency','rows'])&&file.site===source.site&&file.currency==='USD'&&
      source.currency==='USD'&&Array.isArray(file.rows)&&file.rows.length>0&&file.rows.length<=500);
    for(const r of file.rows) {
      check(only(r,['invoice','issued','due','totalCents','void','links','payments','credits'])&&validId(r.invoice)&&
        /^INV-[1-9]\d*$/.test(r.invoice)&&unique(r.invoice)&&dateOnly(r.issued)&&dateOnly(r.due)&&r.due>=r.issued&&
        cents(r.totalCents)&&(r.void===null||journal(r.void))&&
        [r.links,r.payments,r.credits].every(a=>Array.isArray(a)&&a.length<=100)&&r.links.length);
      let demand;
      for(const l of r.links) {
        check(only(l,['shipment','line','units'])&&validId(l.shipment)&&positive(l.line)&&positive(l.units));
        const key=l.shipment+'/'+l.line,line=source.lines.get(key);
        check(line&&demands.has(line.demand_signal)&&(!demand||demand===line.demand_signal),
          'Check shipment, cancellation or multiple orders on one invoice.');
        demand=line.demand_signal;
        if(!r.void) used.set(key,(used.get(key)||0)+l.units);
        check((used.get(key)||0)<=line.qty,'Invoiced units exceed shipment.');
      }
      for(const p of r.payments) check(only(p,['id','cents','reversal'])&&validId(p.id)&&
        /^P-[1-9]\d*-[1-9]\d*$/.test(p.id)&&p.id.split('-')[2]===r.invoice.slice(4)&&unique(p.id)&&
        cents(p.cents)&&(p.reversal===null||journal(p.reversal)));
      for(const c of r.credits) check(only(c,['id','cents','refund','refundEntry'])&&validId(c.id)&&
        /^C-[1-9]\d*$/.test(c.id)&&unique(c.id)&&cents(c.cents)&&Number.isSafeInteger(c.refund)&&
        c.refund>=0&&c.refund<=c.cents&&(c.refund?journal(c.refundEntry):c.refundEntry===null));
      check(r.void?!r.payments.length&&!r.credits.length:
        sum(r.credits,'cents')<=r.totalCents&&outstanding(r)>=0&&outstanding(r)<=r.totalCents-sum(r.credits,'cents'));
      rows.push({...r,demand,units:sum(r.links,'units')});
    }
  }
  const byInvoice=new Map(rows.map(r=>[r.invoice,r]));
  for(const old of prior) {
    const r=byInvoice.get(old.invoice);
    check(old.links&&r&&same({...r,void:old.void,payments:old.payments,credits:old.credits},old)&&
      (!old.void||old.void===r.void)&&old.credits.every(c=>r.credits.some(x=>same(x,c)))&&
      old.payments.every(p=>r.payments.some(x=>x.id===p.id&&x.cents===p.cents&&(!p.reversal||x.reversal===p.reversal))),
      'Earlier evidence missing or changed. Review versions and journal history.');
  }
  return rows.sort((a,b)=>a.invoice.localeCompare(b.invoice));
}

function receivables(source,file,prior) {
  const rows=[],invoices=new Set(),orders=new Set(),payments=new Set(),sales=new Set();
  if(!file) return prior;
  if([2,3].includes(file.version)) return ledgerRows(source,file,prior);
  requireThat(!prior.some(r=>r.links),'Continue with the full Ledger export.',409);
  requireThat(only(file,['site','version','currency','rows'])&&file.version===1&&file.site===source.site&&source.currency==='USD'&&file.currency==='USD'&&
    Array.isArray(file.rows)&&file.rows.length<=500,'Check receivables version, workspace, currency or size.');
  const index=new Map(source.sales.map(d=>[d.id,d]));
  for(const r of file.rows) {
    const d=index.get(r?.demand);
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
  const indexed=new Map();
  for(const x of ar) {
    if(!indexed.has(x.demand)) indexed.set(x.demand,[]);
    indexed.get(x.demand).push(x);
  }
  return source.sales.map(d=>{
    const linked=indexed.get(d.id)??[];
    const invoices=linked.filter(x=>x.links);
    const active=invoices.filter(x=>!x.void);
    const r=invoices.length?(active.length?{units:sum(active,'units')}:null):linked[0];
    const problems=[];
    const available=id=>source.feeds.find(f=>f.id===id)?.state==='verified';
    if(!available('shipping')||!Number.isSafeInteger(d.shipped)) problems.push('Shipping evidence unavailable');
    if(!available('purchasing')) problems.push('Purchasing evidence unavailable');
    if(d.note&&(d.fulfilled!==d.qty||d.remaining!==0||d.returned!==0||d.shipped!==d.qty)) problems.push(d.note);
    if(!d.mr.length) problems.push('Check material coverage');
    const used=new Map();
    for(const row of active) for(const l of row.links) {
      const key=l.shipment+'/'+l.line,line=source.lines.get(key);
      used.set(key,(used.get(key)||0)+l.units);
      if(!line||line.demand_signal!==d.id||line.qty<used.get(key)) problems.push('Shipment link changed · recheck Ledger');
    }
    if(!r) problems.push('Customer invoice unknown');
    if(r&&d.shipped!==r.units) problems.push('Invoice and shipment quantities differ');
    if(d.returned!==0) problems.push('Review returns and credits');
    if(d.fulfilled!==d.qty||d.shipped!==d.qty||d.remaining!==0) problems.push('Delivery reconciliation open');
    const balance=active.length?active.reduce((n,x)=>n+outstanding(x),0):r?r.totalCents-r.payments.reduce((a,p)=>a+p.cents,0):null;
    if(balance>0) problems.push('Customer balance outstanding');
    return {...d,invoices:invoices.map(x=>({...x,balance:outstanding(x)})),ar:invoices.length?null:r??null,balance,problems,state:problems.length?'Review':'Matched quantities and payment'};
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
export function fabric(db,snapshot,login,cmd=null,paged=false) {
  const {source,basis}=prepare(snapshot);
  return applyPrepared(db,source,basis,snapshot.site.time_zone,login,cmd,paged);
}

function prepare(snapshot) {
  const source=fabricSource(snapshot),{site,feeds,events}=source;

  // Stock IDs may contain warehouse separators. Keep these records out of the
  // path-keyed event mirror but bind all their revisions to the checkpoint.
  const supplemental=snapshot.events.filter(e=>['stock_balance','arrival'].includes(e.type));
  const basis=digest([site,source.currency,feeds,events,source.sales,digest(supplemental)]);
  return {source,basis};
}

// A fresh publisher read is required on every live request. The offline runner
// may pin a normalized snapshot when it exclusively owns the fixture.
export function pinnedFabric(snapshot) {
  const {source,basis}=prepare(snapshot);
  const zone=snapshot.site.time_zone;
  return (db,login,cmd=null)=>applyPrepared(db,source,basis,zone,login,cmd,true);
}

function applyPrepared(db,source,basis,zone,login,cmd,paged) {
  const {site,feeds,events}=source,s=stateFor(db,site);
  const large=events.length>windowSize||source.sales.length>pageSize;
  const blocked=feeds.filter(f=>f.state!=='verified').map(f=>f.id+' · '+f.state);
  const q=s.queue;
  const middle=cmd?.action==='advance'&&q?.cursor!=null&&q.basis===basis&&left(q)>pageSize;
  let pendingCount=0,first=events.length;
  const incoming=new Map();
  if(middle) pendingCount=q.pending;
  else {
    const ids=s.ar.length?new Set(source.sales.map(x=>x.id)):null;
    for(const r of s.ar) if(!ids.has(r.demand)) blocked.push('Missing demand for reviewed invoice · '+r.invoice);
    // Limit the transient key index to one window. The ordered mirror count
    // also catches a publisher that dropped a previously accepted revision.
    const find=db.prepare('SELECT value FROM settings WHERE key=?');
    const count=db.prepare("SELECT count(*) n FROM settings WHERE key GLOB 'fabric:v1:event:*'").get().n;
    let matched=0;
    if(!count&&large&&!q?.keys) {pendingCount=events.length;first=0;}
    else for(let i=0;i<events.length;i+=windowSize) {
      const batch=events.slice(i,i+windowSize);
      for(const [offset,e] of batch.entries()) {
        const row=find.get('fabric:v1:event:'+e.key);
        if(!row) {
          pendingCount++;first=Math.min(first,i+offset);
          if(!large||q?.keys) incoming.set(e.key,e);
        } else {
          matched++;
          if(!same(JSON.parse(row.value),e)) blocked.push('Missing or divergent revision · '+e.key);
        }
      }
    }
    if(count!==matched)
      blocked.push('Missing or divergent revision · review source history');
  }
  let applied=0;
  const stale=!!s.queue&&s.queue.basis!==basis;
  const view=()=>({site,feeds,payableLines:source.payableLines,blocked,stale,version:s.version,pending:pendingCount,duplicates:events.length-pendingCount,
    canUndo:!!s.lastMapping,paused:s.paused,queue:s.queue?{reviewer:s.queue.reviewer,at:s.queue.at,remaining:left(s.queue),total:s.queue.total}:null,
    checkpoint:s.checkpoint,current:s.checkpoint?.basis===basis&&!s.queue&&!blocked.length&&pendingCount===applied,orderCount:source.sales.length,page:0,orders:pageOf(source,s.ar,0,paged&&cmd?.action!=='economics'),staged:s.queue?.ar??null,findings:source.findings});
  if(!cmd) return view();
  requireThat(cmd.login===login&&cmd.version===s.version,'Review the latest session and checkpoint.',409);
  const at=new Date().toISOString();
  if(cmd.action==='economics') {
    const v=view();
    requireThat(v.current&&[2,3].includes(cmd.file?.ar?.version)&&same(ledgerRows(source,cmd.file.ar,s.ar),s.ar),
      'Complete the matching Ledger v2 checkpoint before reviewing costs.',409);
    return {...v,economics:economics(cmd.file,v.orders,source.saleLinks,siteDate(zone))};
  }
  if(cmd.action==='undo') {
    requireThat(!s.queue&&s.lastMapping&&typeof cmd.reason==='string'&&cmd.reason.trim()&&cmd.reason.length<=160,
      'Check mapping history, pending work and reason.',409);
    const row=db.prepare('SELECT value FROM settings WHERE key=?').get('fabric:v1:mapping:'+s.lastMapping);
    requireThat(row,'Check mapping history.',409);
    const {checksum,...entry}=JSON.parse(row.value);
    requireThat(entry.site===site&&digest(entry)===checksum&&same(entry.after,s.ar),'Review mapping evidence.',409);
    s.ar=entry.before;s.lastMapping=entry.previous;s.checkpoint=null;
  } else if(['preview','stage'].includes(cmd.action)) {

    requireThat(!s.queue,'Finish or discard the staged batch.',409);
    const ar=receivables(source,cmd.file,s.ar);
    const pages=Math.max(1,Math.ceil(source.sales.length/pageSize));
    const page=cmd.page??0;
    const tokenFor=n=>digest([site,login,s.version,basis,ar,n]);
    requireThat(Number.isSafeInteger(page)&&page>=0&&page<pages,'Check review page.',409);
    if(cmd.action==='preview') {
      requireThat(page===0||cmd.token===tokenFor(page-1),'Evidence changed. Restart preview.',409);
      return {...view(),page,pages,token:tokenFor(page),orders:pageOf(source,ar,page*pageSize,true),changed:!same(ar,s.ar)};
    }
    const token=tokenFor(pages-1);
    requireThat((pendingCount||!same(ar,s.ar)||s.checkpoint?.basis!==basis)&&!blocked.length&&cmd.token===token,'Evidence changed or blocked. Review again.',409);
    s.queue=large?{cursor:first,total:events.length,pending:pendingCount,basis,ar,reviewer:login,at}:
      {keys:[...incoming.keys()],total:pendingCount,basis,ar,reviewer:login,at};
    s.paused=false;
  } else {
    requireThat(s.queue,'No reviewed batch.',409);
    if(cmd.action==='discard'){s.queue=null;s.paused=false;}
    else if(cmd.action==='pause'||cmd.action==='resume') s.paused=cmd.action==='pause';
    else {
      requireThat(cmd.action==='advance'&&!s.paused&&!stale&&!blocked.length,'Paused or changed evidence. Review before continuing.',409);
      const put=db.prepare('INSERT INTO settings VALUES(?,?)');
      if(q.cursor!=null) {
        const find=db.prepare('SELECT value FROM settings WHERE key=?');
        const end=Math.min(q.total,q.cursor+pageSize);
        for(;q.cursor<end;q.cursor++) {
          const e=events[q.cursor],key='fabric:v1:event:'+e.key;
          const old=find.get(key);
          if(old) requireThat(same(JSON.parse(old.value),e),'Divergent accepted revision.',409);
          else {put.run(key,JSON.stringify(e));applied++;}
        }
        q.pending-=applied;
        requireThat(q.pending>=0&&(left(q)>0||q.pending===0&&pendingCount===applied),'Restore boundary mismatch.',409);
      } else {
        const keys=q.keys.splice(0,pageSize);
        for(const k of keys) {
          requireThat(incoming.has(k),'Missing queued evidence.',409);
          put.run('fabric:v1:event:'+k,JSON.stringify(incoming.get(k)));
        }
        applied=keys.length;
      }
      if(!left(s.queue)) {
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
  const receipt={site,login,at,version:s.version,action:cmd.action,applied,basis,remaining:left(s.queue),
    progress:digest([site,basis,s.version,cmd.action,applied,left(s.queue),digest(s.ar)]),
    mapping:digest(s.ar),reason:cmd.action==='undo'?cmd.reason.trim():null,complete:cmd.action==='advance'&&!s.queue};
  db.prepare('INSERT INTO settings VALUES(?,?)').run('fabric:v1:receipt:'+String(s.version).padStart(12,'0'),JSON.stringify({...receipt,checksum:digest(receipt)}));
  db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(stateKey,JSON.stringify({...s,checksum:digest(s)}));
  return {...view(),pending:pendingCount-applied,duplicates:events.length-pendingCount+applied};
}

// Never expose raw upload data through the transport endpoint.
export function fabricVersion(db,site) {return stateFor(db,site).version;}
export function reviewedOrder(db,snapshot,login,demand,file) {
  const {source,basis}=prepare(snapshot);
  const view=applyPrepared(db,source,basis,snapshot.site.time_zone,login,null,true);
  const s=stateFor(db,source.site);
  const sales=source.sales.filter(d=>d.id===demand);
  requireThat(view.current&&sales.length===1,'Complete a fresh checkpoint for this demand.',409);
  const [order]=fabricReconcile({...source,sales},s.ar.filter(x=>x.demand===demand));
  const sale=source.saleLinks.find(x=>x.signals.includes(demand));
  const ids=new Set([demand,...order.mr,...order.po,...order.received,...order.invoices.flatMap(i=>i.links.map(l=>l.shipment))]);
  const refs=source.events.filter(e=>ids.has(e.id));
  const jobs=file?applyPrepared(db,source,basis,snapshot.site.time_zone,login,
    {action:'economics',file,version:view.version,login},true).economics:null;
  return {order,sale,refs,version:view.version,checkpoint:view.checkpoint,jobs};
}
