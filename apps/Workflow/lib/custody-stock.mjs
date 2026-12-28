import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {siteDate} from './report.mjs';
import {requireThat} from './problem.mjs';

function valid(x) {if(!x) throw Error();}
function one(rows) {valid(rows.length===1);return rows[0];}

// Purchasing records the paired movement at destination acceptance. In-transit
// events live only in Workflow. Use a dedicated donor lot for this pilot.
export function stockProof(path,site,row,event,runs) {
  try {
    valid(isAbsolute(path));
    const policy=JSON.parse(readFileSync(path,'utf8'));
    const {purchasing,revision,reviewedAt}=policy.resources;
    const review=Date.parse(reviewedAt);
    valid(policy.version===1&&policy.site===site&&isAbsolute(purchasing)&&Number.isSafeInteger(revision)&&
      revision>0&&typeof policy.zone==='string'&&reviewedAt.endsWith('Z')&&review<=event.at&&event.at-review<=900000);
    const db=new DatabaseSync(purchasing,{readOnly:true});
    let source;
    try {source=db.prepare('SELECT revision,data FROM workspace WHERE id=1 AND length(data)<=33554432').get();}
    finally {db.close();}
    valid(source.revision===revision);
    const data=JSON.parse(source.data);
    const item=one(data.inventory.filter(x=>x.id===row.sku));
    valid(item.tracking==='Lot'&&!item.nonProduction&&!item.site&&item.unit===row.unit);
    const batch=one(item.lots.filter(x=>x.lot===row.lot));
    const old=row.history?.findLast(e=>e.stock)?.stock;
    valid(/^TRC-\d+$/.test(batch.id)&&(!old||old.trace===batch.id&&old.revision<=revision&&old.review<=review));
    const {action,qty,ref}=event;
    const bin=['reserve','dispatch'].includes(action)?row.from:row.to;
    const [warehouse,code]=bin.split('/');
    const place=one(one(data.warehouses.filter(w=>w.code===warehouse)).bins.filter(b=>b.code===code));
    const balance=batch.bins[bin]??0;
    valid(place.available===true&&!place.quality&&Number.isSafeInteger(balance)&&balance>=0&&
      Number.isSafeInteger(item.balances[bin])&&item.balances[bin]>=balance&&batch.hold===false&&
      (!batch.expiry||new Date(batch.expiry).toISOString().slice(0,10)===batch.expiry&&batch.expiry>=siteDate(policy.zone,new Date(event.at))));
    const match=m=>m.sku===row.sku&&m.trace===batch.id&&m.lot===row.lot&&Date.parse(m.time)<=review;
    if(action==='reserve'||action==='dispatch') {
      valid((batch.bins[row.to]??0)===0&&balance===row.opening&&!runs.some(r=>r.state!=='Cancelled'&&r.crew?.stock.trace===batch.id&&r.crew.stock.sku===row.sku&&r.crew.stock.bin===bin));
    } else if(action==='release') {
      const pair=data.movements.filter(m=>m.reference===ref);
      const accepted=row.history.findLast(e=>['accept','recover'].includes(e.action));
      valid(!row.pending&&!row.transit&&!row.packed&&!row.picked&&!row.reserved&&!row.held&&!row.accepted&&/^TR-\d+$/.test(ref)&&balance===qty&&pair.length===2&&
        pair.every(m=>m.transfer===true&&match(m)&&Date.parse(m.time)>=accepted.at)&&
        pair.some(m=>m.bin===row.from&&m.delta===-qty)&&pair.some(m=>m.bin===row.to&&m.delta===qty));
    } else {
      const issue=one(data.movements.filter(m=>m.job===ref));
      valid(issue.issued===true&&match(issue)&&issue.bin===bin&&issue.delta===-qty&&
        Date.parse(issue.time)>=row.history.findLast(e=>e.action==='release').at);
      one(runs.filter(r=>r.state==='Complete'&&r.facility===warehouse&&r.crew?.stock.bin===bin&&
        r.crew.stock.trace===batch.id&&r.crew.stock.sku===row.sku&&r.crew.stock.unit===row.unit&&
        r.materials.some(m=>m.ref===ref&&m.units===qty&&m.lot===row.lot)&&
        r.logs.some(l=>l.action==='inspect'&&l.resources?.issues?.some(x=>x.ref===ref&&x.time===issue.time))));
    }
    return {revision,review,trace:batch.id,balance};
  } catch {requireThat(false,'Review Purchasing revision, bin, lot, release pair or completed production issue.',409);}
}
