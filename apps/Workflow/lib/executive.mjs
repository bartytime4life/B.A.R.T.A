import ownership from '../docs/alignment/ownership.json' with { type:'json' };
import { requireThat } from './problem.mjs';

// Only use the server's own validated snapshot. Never accept a caller-provided
// role, site, record list or relation. References are outgoing, typed edges.
const fields={
  demand_signal:{item:'item',shipments:'shipment'},
  material_requirement:{sources:'demand_signal',item:'item'},
  purchase_order:{vendor:'vendor',requisition:'requisition'},
  requisition:{}, vendor:{}, item:{default_vendor:'vendor'},
  stock_balance:{item:'item'},
  receipt:{purchase_order:'purchase_order',arrival:'arrival'},
  shipment:{vendor:'vendor',customer:'customer'},
  arrival:{purchase_order:'purchase_order',shipment:'shipment'},
  vendor_invoice:{vendor:'vendor'}, customer:{}
};
const lineFields={item:'item',mr:'material_requirement',demand_signal:'demand_signal',purchase_order:'purchase_order'};
const cents=n=>Number.isSafeInteger(n)&&n>=0;

function approvedBalances(snapshot,events) {
  const currency=snapshot.site.currency;
  const unknown={currency,approvedOpenCents:null,approvedOpenCount:null};
  const feed=snapshot.feeds.ledger;
  if(currency!=='USD'||feed?.state!=='verified'||feed.stale||!feed.types?.includes('vendor_invoice')) return unknown;
  const payments=new Map();
  for(const {type,record:p} of events) {
    if(type!=='payment'||!['recorded','reconciled'].includes(p.status)) continue;
    if(!cents(p.amount)||!p.amount||p.currency!==currency) return unknown;
    payments.set(p.vendor_invoice,(payments.get(p.vendor_invoice)??0n)+BigInt(p.amount));
  }
  let total=0n,count=0;
  for(const {type,record:b} of events) {
    if(type!=='vendor_invoice'||!['approved','partially_paid','paid'].includes(b.status)) continue;
    if(b.currency!==currency||![b.total,b.credited,b.paid].every(cents)) return unknown;
    // Ledger already includes allocations in paid. Reconcile, never subtract twice.
    if(feed.types.includes('payment')&&(payments.get(b.id)??0n)!==BigInt(b.paid)) return unknown;
    const balance=BigInt(b.total)-BigInt(b.paid)-BigInt(b.credited);
    if(balance<0n||(balance===0n)!==(b.status==='paid')||
      (balance>0n&&(b.status==='partially_paid')!==(b.paid>0))) return unknown;
    if(balance>0n){total+=balance;count++;}
  }
  return total>BigInt(Number.MAX_SAFE_INTEGER)?unknown:{currency,approvedOpenCents:Number(total),approvedOpenCount:count};
}

export function executiveRecords(snapshot,user,demo=false) {
  requireThat(user?.role==='manager','Manager access required.',403);
  const site=snapshot?.site?.site;
  const check=ok=>requireThat(ok,'Check the executive source snapshot.',409);
  check(typeof site==='string'&&site.length&&(!demo||site==='smoky-hill-demo'));
  const latest=new Map(),versions=new Map();
  for(const e of snapshot.events) {
    const feed=snapshot.feeds[e.module];
    if(feed?.state!=='verified'||feed.stale) continue;
    if(!Object.hasOwn(fields,e.type)&&e.type!=='payment') continue;
    check(ownership.records[e.type].owner===e.module&&e.site===site&&e.record?.id===e.id&&
      typeof e.id==='string'&&e.id.length&&Number.isSafeInteger(e.rev)&&e.rev>0);
    const key=e.type+':'+e.id;
    const old=latest.get(key);
    if(!versions.has(key)) versions.set(key,new Set());
    check(!versions.get(key).has(e.rev));
    versions.get(key).add(e.rev);
    if(!old||e.rev>old.rev) latest.set(key,e);
  }
  for(const [key,revs] of versions) check(latest.get(key).rev===revs.size);
  const events=[...latest.values()];
  const records=[],seen=new Set();
  for(const {module:owner,type,id,record:r,at,rev} of events) {
    if(type==='payment') continue;
    // Bare IDs are the UI lookup keys. Ambiguous cross-type IDs fail closed.
    check(!seen.has(id));
    seen.add(id);
    const refs=new Set();
    const link=(row,keys)=>{
      for(const [key,target] of Object.entries(keys)) {
        const value=row[key];
        for(const ref of Array.isArray(value)?value:[value])
          if(typeof ref==='string'&&latest.has(target+':'+ref)) refs.add(ref);
      }
    };
    link(r,fields[type]);
    if(Array.isArray(r.lines)) for(const line of r.lines) link(line,lineFields);
    const name=['item','vendor','customer'].includes(type)?r.name:null;
    const label=typeof name==='string'&&name.trim()?name.trim().slice(0,120):type.replaceAll('_',' ');
    records.push({id,type,status:r.status,label,refs:[...refs].sort(),owner,rev,at});
  }
  records.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return {records,finance:approvedBalances(snapshot,events)};
}
