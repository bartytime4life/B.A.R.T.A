import {dependencies,inspectValues} from './freshness.mjs';
import {hash} from 'node:crypto';
import {requireThat} from './problem.mjs';
import {reconcile} from './reconcile.mjs';
import {closedContext} from './execution-store.mjs';
import {forecastRegister} from './forecast-register.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const key=n=>'value:v1:'+String(n).padStart(9,'0');
const check=(ok,msg)=>requireThat(ok,msg,409);

export function valueHistory(db,site) {
  let last='';
  const rows=db.prepare("SELECT key,value FROM settings WHERE key GLOB 'value:v1:*' ORDER BY key").all().map((row,i)=>{
    const {checksum,...r}=JSON.parse(row.value);
    check(row.key===key(i+1)&&r.site===site&&r.version===i+1&&r.previous===last&&digest(r)===checksum,'Review financial evidence history.');
    last=checksum;return {...r,checksum};
  });
  check((db.prepare("SELECT value FROM settings WHERE key='valueHead:v1'").get()?.value??'')===last,'Check financial restore boundary.');
  return rows;
}

// Called inside the same transaction as the matching Ledger v2 checkpoint review.
export function recordValue(db,site,login,rows,cmd,now=Date.now()) {
  const r=rows.find(x=>x.order===cmd.order&&x.decision===cmd.decision);
  check(r&&r.token===cmd.token,'Evidence changed. Review the order and approval again.');
  const postings=cmd.postings;
  check(Array.isArray(postings)&&postings.length>0&&new Set(postings).size===postings.length&&
    postings.every(k=>r.expenses.some(p=>p.key===k)),'Select distinct booked expense lines.');
  const recovery=r.expenses.filter(p=>postings.includes(p.key)).reduce((n,p)=>n+BigInt(p.cents),0n);
  check(recovery===BigInt(r.reportedCost),'Selected postings must equal the closed decision cost.');
  check(typeof cmd.reason==='string'&&cmd.reason.trim()&&cmd.reason.length<=200,'Provide a short allocation reference.');
  const history=valueHistory(db,site),last=history.at(-1);
  check(!last||Date.parse(last.at)<=now,'Check the review clock.');
  const request=digest([login,r.token,[...postings].sort(),cmd.reason.trim(),cmd.previous]);
  if(last?.request===request) return history;
  check((last?.checksum??'')===cmd.previous&&history.length<10000,'Refresh evidence before recording another review.');
  for(const old of history) {
    const same=old.order===r.order&&old.decision===r.decision&&old.job===r.job;
    check(same||old.order!==r.order&&old.decision!==r.decision&&old.job!==r.job&&
      !old.postings.some(k=>postings.includes(k)),'Shared allocation requires independent review.');
  }
  const prior=history.findLast(x=>x.order===r.order);
  check(!prior||prior.asOf<=r.asOf,'Use a current Ledger cutoff.');
  check(!prior||prior.token!==r.token||prior.reason!==cmd.reason.trim()||
    JSON.stringify([...prior.postings].sort())!==JSON.stringify([...postings].sort()),'Identical review already recorded.');
  const entry={...r,version:history.length+1,site,login,at:new Date(now).toISOString(),previous:cmd.previous,
    request,reason:cmd.reason.trim(),postings};
  const row={...entry,checksum:digest(entry)};
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(key(entry.version),JSON.stringify(row));
  db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('valueHead:v1',?)").run(row.checksum);
  return [...history,row];
}

export function valueCandidates(history,decisions,outcomes,financial,runs) {
  const forecasts=new Map(history.map(h=>[h.id,h])),delivery=new Map(outcomes.map(o=>[o.id,o]));
  const floor=new Map(runs.filter(r=>r.state==='Complete').map(r=>[r.demand,r]));
  const counts=new Map(),byBasis=new Map(),rows=[];
  for(const j of financial.results) counts.set(j.demand,(counts.get(j.demand)??0)+1);
  for(const d of decisions) {
    if(!byBasis.has(d.basis)) byBasis.set(d.basis,[]);
    byBasis.get(d.basis).push(d);
  }
  for(const j of financial.results) {
    const h=forecasts.get(j.demand),o=delivery.get(j.demand),run=floor.get(j.demand);
    if(!h?.scope||!o||o.actual==null||counts.get(j.demand)!==1||!run||run.job!==j.job||
      run.sale!==j.sale||run.good!==h.qty||run.finished?.units!==h.qty||!run.materials.length||
      j.gaps.some(g=>g!=='Customer balance outstanding')||j.profit==null||financial.asOf<h.scope.day) continue;
    for(const d of byBasis.get(h.basis)??[]) {
      if(!(Date.parse(d.approved)>=Date.parse(h.issued)&&Date.parse(d.approved)<Date.parse(h.due))||
        d.cost==null||d.cost<=0||d.goal>h.qty||d.reported!=null&&(Date.parse(d.closed)<Date.parse(h.due)||d.reported!==h.qty-o.actual)) continue;
      const row={decision:d.id,title:d.title,receipt:d.receipt,approved:d.approved,closed:d.closed,owners:d.owners,
        order:h.id,facility:h.facility,qty:h.qty,issued:h.issued,due:h.due,predicted:h.forecast,stress:h.challenger?.late??null,
        actual:o.actual,reported:d.reported??null,refs:o.refs,goal:d.goal,projected:d.projected,reportedCost:d.cost,
        run:run.id,lot:run.finished.lot,materials:run.materials,inputs:h.inputs??[],job:j.job,sale:j.sale,
        invoices:j.invoices,asOf:financial.asOf,revenue:j.revenue,cost:j.cost,profit:j.profit,balance:j.balance,
        expenses:j.lines.filter(p=>p.kind==='Expense'&&p.cents>0).map(p=>({key:p.entry+'/'+p.code,cents:p.cents}))};
      rows.push({...row,token:digest(row)});
    }
  }
  return rows;
}

export function financialReview(db,snapshot,login,view,cmd,now=Date.now()) {
  const site=snapshot.site.site;
  check(snapshot.site.currency==='USD','USD workspace required.');
  const {history}=forecastRegister(db,site,login,null);
  const decisions=closedContext(db,site,history);
  let outcomes=[];
  if(history.length) {
    try {outcomes=reconcile(history,snapshot,now);}
    catch {check(!cmd,'Review delivery evidence.');}
  }
  const rows=valueCandidates(history,decisions,outcomes,view.economics,view.productionRuns);
  const evidence=dependencies(view,outcomes,view.productionRuns,decisions);
  for(const r of rows) {
    r.dependencies=evidence(r);
    r.token=digest([r.token,r.dependencies]);
  }
  const reviews=cmd?recordValue(db,site,login,rows,cmd,now):valueHistory(db,site);
  return {rows,history:reviews,checks:inspectValues(reviews,view,outcomes,view.productionRuns,decisions,rows)};
}
