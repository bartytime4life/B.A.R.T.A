import { requireThat } from './problem.mjs';

function check(ok) {
  requireThat(ok,'Check job links, journal evidence and dated USD snapshot.',409);
}
const shape=(r,keys)=>r&&typeof r==='object'&&Object.keys(r).length===keys.length&&keys.every(k=>Object.hasOwn(r,k));
const money=n=>Number.isSafeInteger(n)&&Math.abs(n)<=1e14;
const id=n=>Number.isSafeInteger(n)&&n>0;
const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function total(rows) {
  const n=rows.reduce((a,b)=>a+BigInt(b),0n);
  check(money(Number(n)));
  return Number(n);
}

export function economics(file,orders,sales,today) {
  check(shape(file,['version','asOf','ar','opening','bills','batches','postings','unassignedMagnitude','openAR'])&&
    file.version===1&&day(file.asOf)&&file.asOf<=today&&money(file.opening)&&money(file.openAR)&&
    money(file.unassignedMagnitude)&&file.unassignedMagnitude>=0&&[file.bills,file.batches,file.postings].every(Array.isArray));
  const seen=new Set(),jobs=new Map(),entries=new Map(),selected=new Map();
  function unique(key) {check(!seen.has(key));seen.add(key);}
  for(const b of file.bills) {
    check(shape(b,['id','due','cents'])&&typeof b.id==='string'&&/^B-[1-9]\d{0,15}$/.test(b.id)&&day(b.due)&&money(b.cents)&&b.cents>0);
    unique(b.id);
  }
  for(const d of orders) for(const x of d.invoices) {
    check(x.issued<=file.asOf);
    selected.set(x.invoice,{d,x});
  }
  for(const batch of file.batches) {
    check(shape(batch,['job','invoices'])&&id(batch.job)&&Array.isArray(batch.invoices)&&batch.invoices.length);
    unique('job'+batch.job);
    let order;
    for(const ref of batch.invoices) {
      check(selected.has(ref));unique(ref);
      const {d,x}=selected.get(ref);
      check(!order||order===d);
      order=d;
      for(const n of [Number(ref.slice(4)),x.void,...x.credits.map(c=>Number(c.id.slice(2)))].filter(n=>n!==null)) {
        check(id(n)&&!entries.has(n));entries.set(n,batch.job);
      }
    }
    jobs.set(batch.job,{...batch,order,lines:[]});
  }
  check([...selected.keys()].every(k=>seen.has(k)));
  const owners=new Map();
  for(const p of file.postings) {
    check(shape(p,['job','entry','code','kind','cents'])&&jobs.has(p.job)&&id(p.entry)&&
      typeof p.code==='string'&&/^[\w.-]{1,8}$/.test(p.code)&&['Revenue','Expense'].includes(p.kind)&&money(p.cents)&&p.cents!==0);
    unique(p.entry+'/'+p.code);
    check(!owners.has(p.entry)||owners.get(p.entry)===p.job);
    owners.set(p.entry,p.job);
    if(p.kind==='Revenue'||entries.has(p.entry)) check(entries.get(p.entry)===p.job);
    jobs.get(p.job).lines.push(p);
  }
  const results=[];
  for(const {job,order,lines,invoices} of jobs.values()) {
    const sale=sales.find(s=>s.signals.includes(order.id));
    const costs=lines.filter(p=>p.kind==='Expense');
    const revenue=total(lines.filter(p=>p.kind==='Revenue').map(p=>-p.cents));
    const cost=total(costs.map(p=>p.cents));
    const gaps=[...order.problems];
    if(!sale) gaps.push('Missing Sales reference');
    if(sale?.signals.length>1) gaps.push('Part of a multi-line sale');
    if(!costs.length||cost<=0) gaps.push('Review missing or offset expenses');
    if(file.unassignedMagnitude) gaps.push('Unassigned expense activity in books');
    const docs=invoices.map(k=>selected.get(k).x);
    const gross=total(docs.filter(x=>!x.void).map(x=>x.totalCents-x.credits.reduce((a,c)=>a+c.cents,0)));
    if(revenue!==gross) gaps.push('Reconcile revenue to invoiced amount including tax and credits');
    const balance=total(docs.map(x=>x.balance));
    const profit=costs.length&&cost>0?total([revenue,-cost]):null;
    results.push({job,sale:sale?.reference??null,demand:order.id,invoices,lines,cost,revenue,profit,balance,gaps});
  }
  const receipts=[...selected.values()].filter(({x})=>x.balance>0).map(({x})=>({id:x.invoice,cents:x.balance,due:x.due}));
  const omitted=total([file.openAR,...receipts.map(x=>-x.cents)]);
  check(omitted>=0);
  total([Math.abs(file.opening),file.openAR,...file.bills.map(x=>x.cents)]);
  return {asOf:file.asOf,opening:file.opening,bills:file.bills,receipts,omitted,results,unassigned:file.unassignedMagnitude};
}
