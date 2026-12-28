import {DatabaseSync} from 'node:sqlite';
import {isAbsolute} from 'node:path';
import {siteDate} from './report.mjs';
import {requireThat} from './problem.mjs';

const check=(v,msg='Reconcile Purchasing lot, bin and issue quantities.')=>requireThat(v,msg,409);
const one=rows=>{check(rows.length===1);return rows[0];};
const count=n=>Number.isSafeInteger(n)&&n>=0;

// The manager reviews a pair of source versions. Read both again for each decision.
// No connection is held between requests and no physical stock is reserved here.
export function resourceCheck(policy,slot,pulse,event,run,runs) {
  const {purchasing,revision,through,reviewedAt}=policy.resources;
  const now=event.at,review=Date.parse(reviewedAt);
  check(isAbsolute(purchasing)&&count(revision)&&revision>0&&count(through)&&
    reviewedAt.endsWith('Z')&&review<=now&&now-review<=900000,'Refresh the 15-minute resource review.');
  const feed=pulse(now);
  check(feed.workspace===policy.site&&feed.through===through,'Maintenance changed. Review outage and release history.');
  const prior=run.logs?.findLast(e=>e.resources)?.resources;
  check(!prior||through>=prior.through&&revision>=prior.revision&&review>=prior.review,'Resource version regressed.');
  for(const {asset} of slot.stations) {
    const events=feed.events.filter(e=>feed.assets[e.asset]===asset);
    const last=events.at(-1);
    check(last&&!last.down&&last.at<=review,'Missing reviewed return to service for '+asset+'.');
    if(event.action==='start') check(last.seq<=run.logs.findLast(l=>l.action==='clear')?.resources?.through,
      'Equipment changed after clearance. Renew clearance.');
    if(run?.state==='Running') check(!events.some(e=>e.down&&e.seq>run.logs.findLast(l=>l.action==='start').resources.through),
      'Outage during production. Pause and review before resuming.');
  }
  const {sku,id,trace,bin,unit,opening}=slot.lot;
  check(typeof bin==='string'&&bin.split('/').length===2&&typeof unit==='string'&&unit.trim()&&/^TRC-\d+$/.test(trace));
  const db=new DatabaseSync(purchasing,{readOnly:true});
  try {
    const row=db.prepare('SELECT revision,data FROM workspace WHERE id=1 AND length(data)<=33554432').get();
    check(row?.revision===revision,'Purchasing changed. Review the current stock revision.');
    const data=JSON.parse(row.data);
    const [warehouse,location]=bin.split('/');
    const place=one(one(data.warehouses.filter(w=>w.code===warehouse)).bins.filter(b=>b.code===location));
    const item=one(data.inventory.filter(x=>x.id===sku));
    check(warehouse===slot.facility&&place.available===true&&!place.quality&&(!item.site||item.site===warehouse)&&
      item.tracking==='Lot'&&!item.nonProduction&&item.unit===unit);
    const batch=one(item.lots.filter(x=>x.id===trace));
    check(batch.lot===id&&batch.hold===false&&(!batch.expiry||(/^\d{4}-\d\d-\d\d$/.test(batch.expiry)&&
      new Date(batch.expiry).toISOString().slice(0,10)===batch.expiry&&
      batch.expiry>=siteDate(policy.zone,new Date(Date.parse(slot.end)-1)))),'Lot held, expired or mismatched.');
    const qty=batch.bins[bin];
    check(count(qty)&&count(item.balances[bin])&&count(item.onHand)&&item.onHand>=item.balances[bin]&&
      item.lots.reduce((n,l)=>{const q=l.bins[bin]??0;check(count(q));return n+q;},0)<=item.balances[bin]);
    let matched=0;
    const issues=[];
    for(const r of runs) {
      const stock=r.crew?.stock;
      if(r.state==='Cancelled'||r.facility!==slot.facility||stock?.sku!==sku||stock.lot!==id) continue;
      check(stock.trace===trace&&stock.bin===bin&&stock.unit===unit&&stock.opening===opening);
      for(const m of r.materials) {
        const rows=data.movements.filter(x=>x.job===m.ref);
        if(!rows.length&&!(['inspect','previewHandoff','handoff'].includes(event.action)&&r.id===run.id)) continue;
        const issue=one(rows);
        check(issue.issued===true&&issue.sku===sku&&issue.trace===trace&&issue.bin===bin&&issue.lot===id&&
          issue.delta===-m.units&&Date.parse(issue.time)>=r.logs.find(l=>'USE-'+l.seq===m.ref).at&&Date.parse(issue.time)<=review);
        if(r.id===run.id&&event.action==='inspect') {
          check(Number.isSafeInteger(issue.cost?.fifo)&&issue.cost.fifo<=0&&Number.isSafeInteger(issue.cost.average)&&issue.cost.average<=0);
          issues.push({ref:m.ref,time:issue.time,fifo:issue.cost.fifo,average:issue.cost.average});
        }
        matched+=m.units;
      }
    }
    check(qty+matched===opening);
    return {revision,through,review,qty,matched,...(issues.length?{issues}:{})};
  } finally {db.close();}
}
