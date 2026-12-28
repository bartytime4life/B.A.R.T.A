import {hash} from 'node:crypto';
const digest=x=>hash('sha256',JSON.stringify(x));

// Scope keys to the verified workspace. Compare new evidence with a frozen
// review, never mutate the review or infer current postings from old totals.
export function dependencies(view,outcomes,runs,decisions) {
  const index=(xs,key)=>new Map((xs??[]).map(x=>[x[key],x]));
  const orders=index(view.orders,'id'),delivery=index(outcomes,'id'),floor=index(runs,'id'),closed=index(decisions,'id');
  return r=>{
    const d=orders.get(r.order),o=delivery.get(r.order),f=floor.get(r.run),a=closed.get(r.decision);
    if(!d||!o||!f||!a) return null;
    return {checkpoint:view.checkpoint?.basis??null,
      shipping:digest([o.actual,o.reason,o.refs,d.qty,d.returned,d.shipped,d.fulfilled]),
      purchasing:digest([d.mr,d.po,d.received]),accounting:digest([d.balance,d.invoices]),
      production:digest([f.state,f.id,f.job,f.sale,f.demand,f.good,f.finished,f.materials,f.logs]),
      approval:a.receipt};
  };
}

export function inspectValues(history,view,outcomes,runs,decisions,candidates=null) {
  const latest=new Map(history.map(r=>[r.order,r.version]));
  const current=dependencies(view,outcomes,runs,decisions);
  const byOrder=new Map(outcomes.map(o=>[o.id,o]));
  const jobs=new Map((candidates??[]).map(r=>[JSON.stringify([r.order,r.decision,r.job]),r]));
  return history.map(r=>{
    const result=(state,reason,owner='Accounting')=>({version:r.version,order:r.order,state,reason,owner});
    if(r.version!==latest.get(r.order)) return result('SUPERSEDED','Later review exists');
    const o=byOrder.get(r.order);
    if(r.site!==view.site||view.blocked?.length) return result('CONFLICTED','Check publisher coverage and revision integrity','Operations');
    if(!o) return result('INCOMPLETE','Missing forecast or delivery stream','Shipping');
    if(o.actual==null||o.actual!==r.actual) return result('STALE',o.actual==null?o.reason:'Delivery quantity changed','Shipping');
    const now=current(r);
    if(!now) return result('INCOMPLETE','Missing order, floor run or closed decision','Operations');
    if(!r.dependencies) return result('REVIEW REQUIRED','Legacy review needs a new checkpoint');
    const changes=Object.keys(now).filter(k=>k!=='checkpoint'&&r.dependencies[k]!==now[k]);
    if(changes.length) return result('STALE','Changed evidence · '+changes.join(', '),
      changes.includes('shipping')?'Shipping':changes.includes('purchasing')?'Purchasing':changes.includes('production')?'Production':'Accounting');
    if(!view.current||!now.checkpoint||now.checkpoint!==r.dependencies.checkpoint)
      return result('STALE','Workspace checkpoint changed. Refresh the matched Ledger export.','Operations');
    if(!candidates) return result('REVIEW REQUIRED','Attach the current Ledger job file to verify amounts');
    const job=jobs.get(JSON.stringify([r.order,r.decision,r.job]));
    if(!job||job.token!==r.token) return result('STALE','Job, invoice, posting or allocation changed');
    return result('VERIFIED','Matches supplied job file and checkpoint as of '+r.asOf);
  });
}
