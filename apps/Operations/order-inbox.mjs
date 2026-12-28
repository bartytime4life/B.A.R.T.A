// Local review receipts only. No stock, accounting, or shipment writes.
import {hash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {buildReport} from './src/report.mjs';
import {readSnapshot} from './src/reader.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
function need(ok) {if(!ok) throw Error('Operations evidence mismatch.');}
function total(values) {
  let result=0n;
  for(const n of values) {need(Number.isSafeInteger(n));result+=BigInt(n);}
  need(Number.isSafeInteger(Number(result)));
  return Number(result);
}

export function verifyReview(snapshot,review,runs=[]) {
  const {receipt,...entry}=review;
  need(digest(entry)===receipt&&snapshot.site.site===entry.site&&snapshot.site.currency==='USD');
  for(const id of ['desk','shipping','ledger','purchasing']) {
    const feed=snapshot.feeds[id];
    need(feed?.state==='verified'&&!feed.stale);
  }
  const report=buildReport(snapshot);
  const row=report.dispatch.find(x=>x.id===entry.demand);
  need(row&&row.qty===entry.units);
  const events=new Map(snapshot.events.map(e=>[[e.module,e.type,e.id,e.rev].join('/'),e]));
  for(const ref of entry.refs) {
    const e=events.get([ref.owner,ref.type,ref.id,ref.rev].join('/'));
    need(e&&e.site===entry.site&&digest(e.record)===ref.fingerprint&&e.record.status===ref.status);
  }
  const sourceKeys=new Set(entry.refs.map(r=>[r.owner,r.type,r.id].join('/')));
  need(snapshot.events.filter(e=>sourceKeys.has([e.module,e.type,e.id].join('/'))).length===entry.refs.length);
  const shipments=new Map();
  for(const e of snapshot.events) if(e.module==='shipping'&&e.type==='shipment') shipments.set(e.id,e.record);
  const units=new Map(),seen=new Set();
  const unique=id=>{need(!seen.has(id));seen.add(id);};
  const active=entry.invoices.filter(x=>!x.void);
  let delivered=true;
  for(const inv of active) {
    unique(inv.invoice);
    for(const p of [...inv.payments,...inv.credits]) unique(p.id);
    for(const l of inv.links) {
      const s=shipments.get(l.shipment),line=s?.lines.find(x=>x.line===l.line);
      need(s?.kind==='sale'&&line?.demand_signal===row.id&&['shipped','delivered'].includes(s.status));
      if(s.status!=='delivered') delivered=false;
      const k=l.shipment+'/'+l.line,n=total([units.get(k)??0,l.units]);
      need(l.units>0&&n<=line.qty);units.set(k,n);
    }
  }
  const face=total(active.map(i=>i.totalCents));
  const paid=total(active.flatMap(i=>i.payments.filter(p=>p.reversal===null).map(p=>p.cents)));
  const credits=total(active.flatMap(i=>i.credits.map(c=>c.cents)));
  const refunds=total(active.flatMap(i=>i.credits.map(c=>c.refund)));
  const balance=active.length?total([face,-credits,-paid,refunds]):null;
  need(face===entry.face&&paid===entry.paid&&credits===entry.credits&&refunds===entry.refunded&&balance===entry.balance);
  const allocated=total(units.values());
  if(entry.bookedProfit!==null) {
    const job=entry.job;
    need(!entry.issues.length&&delivered&&balance===0&&allocated===row.qty&&row.shipped===row.qty&&
      row.fulfilled===row.qty&&row.remaining===0&&row.returned===0&&entry.production.length===1&&
      entry.production[0].state==='Complete'&&entry.production[0].good===row.qty);
    const revenue=total(job.lines.filter(p=>p.kind==='Revenue').map(p=>-p.cents));
    const cost=total(job.lines.filter(p=>p.kind==='Expense').map(p=>p.cents));
    need(revenue===face-credits&&cost>0&&cost===job.cost&&total([revenue,-cost])===entry.bookedProfit);
  }
  need(runs.length===entry.production.length);
  const inventory=[];
  for(const run of runs) {
    need(run.demand===row.id&&entry.production.some(p=>p.id===run.id&&p.proof===digest(run)));
    if(!run.crew) continue;
    const {opening,reserve,perUnit,lot,sku}=run.crew.stock;
    const outputs=run.logs.filter(e=>e.action==='output').map(e=>e.fields);
    const made=total(outputs.map(e=>e.good)),scrap=total(outputs.map(e=>e.scrap));
    const used=total(run.materials.map(m=>m.units));
    need(new Set(run.materials.map(m=>m.ref)).size===run.materials.length&&
      run.materials.every(m=>m.sku===sku&&m.lot===lot)&&used===run.consumed&&
      made===run.good&&scrap===run.scrap&&BigInt(used)===(BigInt(made)+BigInt(scrap))*BigInt(perUnit)&&
      used<=reserve&&reserve<=opening&&(run.state!=='Complete'||run.finished?.units===made));
    inventory.push({run:run.id,opening,reserve,used,made,scrap,received:run.finished?.units??0});
  }
  return {inventory,allocated,paid,credits,refunds,balance,booked:entry.bookedProfit,issues:entry.issues.length};
}

// The receiver owns a dedicated receipt database. Open it only on explicit
// review in an already validated Workflow home or with an isolated test DB.
export function openInbox(home,root) {
  const file=join(home,'operations-reviews.sqlite'),info=lstatSync(file,{throwIfNoEntry:false});
  need(!info||(info.isFile()&&info.nlink===1));
  const db=new DatabaseSync(file);
  try {return inbox(db,()=>readSnapshot(root));} catch(e){db.close();throw e;}
}

export function inbox(db,read) {
  db.exec('PRAGMA busy_timeout=1500; CREATE TABLE IF NOT EXISTS reviews(site TEXT,demand TEXT,seq INTEGER,id TEXT UNIQUE,body TEXT NOT NULL,PRIMARY KEY(site,demand,seq))');
  function latest(site,demand) {
    let last=null;
    const rows=db.prepare('SELECT * FROM reviews WHERE site=? AND demand=? ORDER BY seq').iterate(site,demand);
    for(const row of rows) {
      const {ack,...body}=JSON.parse(row.body);
      need(ack===digest(body)&&body.site===site&&body.demand===demand&&body.id===row.id&&body.sequence===row.seq&&
        body.previous===(last?.ack??null));
      last={...body,ack};
    }
    return last;
  }
  function accept(review,previous,runs) {
    const {site,demand,receipt:id,sequence}=review;
    const {receipt,...entry}=review;
    need(digest(entry)===receipt);
    db.exec('BEGIN IMMEDIATE');
    try {
      const last=latest(site,demand);
      if(last?.id===id) {
        need(last.previous===previous&&last.sequence===sequence);
        db.exec('COMMIT');return last;
      }
      need((last?.ack??null)===previous&&sequence>(last?.sequence??0));
      const totals=verifyReview(read(),review,runs);
      const body={site,demand,id,sequence,previous,totals};
      const result={...body,ack:digest(body)};
      db.prepare('INSERT INTO reviews VALUES(?,?,?,?,?)').run(site,demand,sequence,id,JSON.stringify(result));
      db.exec('COMMIT');return result;
    } catch(error) {db.exec('ROLLBACK');throw error;}
  }
  return {latest,accept,close:()=>db.close()};
}
