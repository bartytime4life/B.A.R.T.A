import {hash} from 'node:crypto';
import {reviewedOrder} from './fabric.mjs';
import {requireThat} from './problem.mjs';
import {registerRuns} from './run-register.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const check=(ok,msg)=>requireThat(ok,msg,409);
const keyFor=(site,demand)=>'order:v1:'+digest([site,demand])+':';
const total=values=>{
  const n=Number(values.reduce((a,x)=>a+BigInt(x),0n));
  check(Number.isSafeInteger(n),'Total exceeds the exact reporting range.');
  return n;
};

export function orderHistory(db,site,demand) {
  const key=keyFor(site,demand);
  const head=db.prepare('SELECT value FROM settings WHERE key=?').get(key+'head')?.value??null;
  let previous=null,seq=0;
  const rows=db.prepare('SELECT key,value FROM settings WHERE key GLOB ? ORDER BY key').all(key+'entry:*');
  const history=rows.map(row=>{
    const {receipt,...entry}=JSON.parse(row.value);
    check(entry.site===site&&entry.demand===demand&&entry.previous===previous&&entry.sequence===++seq&&
      row.key===key+'entry:'+String(seq).padStart(12,'0')&&digest(entry)===receipt,'Review journal integrity.');
    previous=receipt;
    return {...entry,receipt};
  });
  check(previous===head,'Check journal restore boundary.');
  return history;
}

// Called within Board.transaction. A review records a checkpoint, never a
// source write, stock release, financial posting or customer acceptance.
export function orderJournal(db,snapshot,login,cmd) {
  const site=snapshot.site.site,{demand,action}=cmd;
  check(cmd.login===login&&typeof demand==='string'&&/^DS-[0-9]{4,9}$/.test(demand),'Check manager and demand ID.');
  const history=orderHistory(db,site,demand);
  if(action==='history') return {history};
  check(['inspect','record'].includes(action),'Choose a journal action.');
  const {order:d,sale,refs,version,checkpoint,jobs}=reviewedOrder(db,snapshot,login,demand,cmd.file);
  const runs=registerRuns(db,site,login,[]).runs.filter(r=>r.demand===demand&&r.state!=='Cancelled');
  const invoices=d.invoices.filter(i=>!i.void);
  const face=total(invoices.map(i=>i.totalCents));
  const credits=total(invoices.flatMap(i=>i.credits.map(c=>c.cents)));
  const paid=total(invoices.flatMap(i=>i.payments.filter(p=>!p.reversal).map(p=>p.cents)));
  const refunded=total(invoices.flatMap(i=>i.credits.map(c=>c.refund)));
  const balance=total([face,-credits,-paid,refunded]);
  const issues=[...d.problems];
  if(!sale||sale.signals.length!==1) issues.push('Confirm a single Sales order line');
  if(!invoices.length||d.balance!==balance) issues.push('Reconcile invoice allocation');
  if(!d.po.length||!d.received.length) issues.push('Check purchasing and receiving links');
  const shipments=[...new Set(invoices.flatMap(i=>i.links.map(l=>l.shipment)))];
  const latest=new Map(refs.filter(e=>e.type==='shipment').map(e=>[e.id,e]));
  if(!shipments.length||shipments.some(id=>latest.get(id)?.status!=='delivered')) issues.push('Shipping delivery still open');
  const [run]=runs;
  if(runs.length!==1||run.state!=='Complete'||run.sale!==sale?.reference||run.units!==d.qty||run.good!==d.qty)
    issues.push('Verify production completion');
  const results=jobs?.results.filter(x=>x.demand===demand)??[];
  const [job]=results;
  if(results.length!==1||!run||run.job!==job.job||job.sale!==sale?.reference||job.gaps.length||
    job.revenue!==face-credits||job.balance!==balance||job.profit===null) issues.push('Verify matching booked revenue and costs');
  const state=issues.length?'Review required':'Booked amounts reconciled';
  const evidence={site,demand,sale:sale?.reference??null,version,checkpoint,refs,
    production:runs.map(r=>({id:r.id,job:r.job,state:r.state,units:r.units,good:r.good,proof:digest(r)})),
    shipments,invoices:d.invoices,materials:d.mr,purchases:d.po,receipts:d.received,units:d.qty,
    face,credits,paid,refunded,balance:invoices.length?balance:null,
    asOf:jobs?.asOf??null,job:job??null,bookedProfit:issues.length?null:job.profit,issues,state};
  const proof=digest(evidence),last=history.at(-1);
  const token=digest([login,proof,last?.receipt??null]);
  if(action==='inspect') return {evidence,token,history,recorded:last?.proof===proof};
  if(last?.proof===proof&&last.token===cmd.token&&last.actor===login) return {evidence,history,recorded:true};
  check(cmd.token===token&&last?.proof!==proof,'Evidence or journal changed. Inspect again.');
  const entry={...evidence,sequence:history.length+1,previous:last?.receipt??null,from:last?.state??null,
    actor:login,recordedAt:new Date().toISOString(),proof,token};
  const receipt=digest(entry),key=keyFor(site,demand);
  db.prepare('INSERT INTO settings VALUES(?,?)').run(key+'entry:'+String(entry.sequence).padStart(12,'0'),JSON.stringify({...entry,receipt}));
  db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(key+'head',receipt);
  return {evidence,history:[...history,{...entry,receipt}],recorded:true};
}
