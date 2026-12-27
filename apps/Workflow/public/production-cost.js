export function productionReview(pack,financial,orders,site) {

  const categories=['material','labor','equipment','energy','maintenance','overhead'];
  const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(x);
  const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
  const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12;
  const exact=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  function check(ok,msg='Review production quantities, resource evidence and rates.') {if(!ok) throw Error(msg);}
  function rated(units,rate,scale) {
    check(count(units)&&units>0&&money(rate)&&rate>0);
    const value=Number((BigInt(units)*BigInt(rate)+BigInt(scale/2))/BigInt(scale));
    check(money(value));
    return value;
  }

  // Read only selected fields from reviewed extracts. No employee identifiers or memos.
  function measure(kind,d,method) {
    if(kind==='material') {
      check(exact(d,['sku','delta','cost','estimated'])&&valid(d.sku)&&Number.isInteger(d.delta)&&d.delta<0&&
        count(-d.delta)&&exact(d.cost,['fifo','average'])&&money(-d.cost.fifo)&&money(-d.cost.average)&&typeof d.estimated==='boolean');
      return {cents:-d.cost[method],quantity:-d.delta,unit:d.sku,estimated:d.estimated};
    }
    if(kind==='labor') {
      const amounts=['gross','employerSs','employerMedicare','futa','suta','benefits'];
      check(exact(d,['hours',...amounts])&&count(d.hours)&&d.hours>0&&amounts.every(k=>money(d[k])));
      const burden=amounts.slice(1).reduce((n,k)=>n+d[k],0);
      return {cents:d.gross+burden,burden,quantity:d.hours/100,unit:'hours'};
    }
    if(kind==='maintenance') {
      check(exact(d,['asset','status','labor','minutes','used'])&&valid(d.asset)&&d.status==='Complete'&&
        money(d.labor)&&count(d.minutes)&&Array.isArray(d.used)&&d.used.length<=100);
      let cents=d.labor;
      for(const part of d.used) {
        check(exact(part,['qty','price'])&&count(part.qty)&&part.qty>0&&money(part.price)&&money(part.qty*part.price));
        cents+=part.price*part.qty;
      }
      return {cents,quantity:d.minutes,unit:d.asset+' downtime min'};
    }
    if(kind==='equipment') {
      check(exact(d,['asset','minutes','hourCents'])&&valid(d.asset));
      return {cents:rated(d.minutes,d.hourCents,60),quantity:d.minutes,unit:d.asset+' min'};
    }
    if(kind==='energy') {
      check(exact(d,['wh','kwhCents']));
      return {cents:rated(d.wh,d.kwhCents,1000),quantity:d.wh/1000,unit:'kWh'};
    }
    check(kind==='overhead'&&exact(d,['cents'])&&money(d.cents));
    return {cents:d.cents,quantity:1,unit:'allocation'};
  }

  check(exact(pack,['version','site','asOf','currency','method','runs'])&&pack.version===1&&pack.site===site&&
    pack.currency==='USD'&&pack.asOf===financial.asOf&&['fifo','average'].includes(pack.method)&&
    Array.isArray(pack.runs)&&pack.runs.length>0&&pack.runs.length<=100,'Check production workspace, cutoff and valuation method.');
  const seen=new Set(),results=[];
  function claim(key) {
    check(!seen.has(key),'Duplicate run, evidence reference or job. Review allocations.');
    seen.add(key);
  }
  for(const r of pack.runs) {
    check(exact(r,['id','job','demand','good','scrap','reworked','rows'])&&valid(r.id)&&count(r.good)&&
      count(r.scrap)&&count(r.reworked)&&r.reworked<=r.good&&Array.isArray(r.rows)&&r.rows.length<=100);
    const j=financial.results.find(x=>x.job===r.job&&x.demand===r.demand);
    check(j,'Production job and demand do not match the reviewed Ledger selection.');
    claim('job:'+r.job);claim('run:'+r.id);
    const order=orders.find(x=>x.id===r.demand);
    check(order,'Demand evidence unavailable.');
    const issues=[],lines=[],ledger=new Map(),byKind=new Map();
    let total=0,scrapCost=0,reworkCost=0,unposted=0;
    for(const p of j.lines) if(p.kind==='Expense') ledger.set(p.entry+'/'+p.code,p.cents);
    for(const row of r.rows) {
      check(exact(row,['ref','kind','activity','posting','data'])&&valid(row.ref)&&categories.includes(row.kind)&&
        ['normal','scrap','rework'].includes(row.activity));
      claim('source:'+row.ref);
      const m=measure(row.kind,row.data,pack.method);
      check(money(m.cents)&&m.cents>0);
      if(m.estimated) issues.push('Estimated inventory value · '+row.ref);
      if(row.posting===null) unposted+=m.cents;
      else {
        check(ledger.has(row.posting),'Unknown job expense posting.');
        ledger.set(row.posting,ledger.get(row.posting)-m.cents);
      }
      total+=m.cents;
      if(row.activity==='scrap') scrapCost+=m.cents;
      if(row.activity==='rework') reworkCost+=m.cents;
      byKind.set(row.kind,(byKind.get(row.kind)??0)+m.cents);
      lines.push({ref:row.ref,kind:row.kind,activity:row.activity,posting:row.posting,...m});
    }
    const missing=categories.filter(k=>!byKind.has(k));
    if(missing.length) issues.push('Missing resource evidence · '+missing.join(', '));
    if(!r.good||r.good!==order.fulfilled||r.good!==order.shipped||r.good!==order.qty||order.returned!==0)
      issues.push('Check good units against demand, fulfillment, shipments and returns');
    if(Boolean(r.scrap)!==Boolean(scrapCost)||Boolean(r.reworked)!==Boolean(reworkCost)) issues.push('Check quality counts and tagged costs');
    for(const [key,n] of ledger) if(n) issues.push('Unreconciled expense · '+key+' · '+n+' cents remaining');
    if(unposted) issues.push('Review costs without journal links');
    issues.push(...j.gaps.filter(g=>g!=='Customer balance outstanding'));
    const matched=issues.length===0;
    results.push({id:r.id,job:r.job,demand:r.demand,good:r.good,scrap:r.scrap,reworked:r.reworked,
      method:pack.method,total,unposted,lines,scrapCost,reworkCost,issues,matched,
      breakdown:Object.fromEntries(byKind),profit:matched?j.revenue-total:null,
      unitCents:matched?Number((BigInt(total)+BigInt(Math.floor(r.good/2)))/BigInt(r.good)):null});
  }
  return results;
}

export function sampleRun() {
  const rows=[];
  function push(ref,kind,data,activity='normal',posting='74/5000') {
    rows.push({ref,kind,data,activity,posting});
  }
  push('ISSUE-9','material',{sku:'STEEL',delta:-9,cost:{fifo:-45000,average:-43800},estimated:false});
  push('ISSUE-10','material',{sku:'STEEL',delta:-1,cost:{fifo:-5000,average:-4900},estimated:false},'scrap');
  push('PAY-5','labor',{hours:1000,gross:25000,employerSs:1550,employerMedicare:363,futa:87,suta:500,benefits:2500});
  push('PRESS-7','equipment',{asset:'M-1',minutes:100,hourCents:6000});
  push('PRESS-8','equipment',{asset:'M-1',minutes:20,hourCents:6000},'rework');
  push('METER-1','energy',{wh:2000000,kwhCents:15},'normal','75/6200');
  push('WO-42','maintenance',{asset:'M-1',status:'Complete',labor:3000,minutes:30,used:[{qty:2,price:1000}]});
  push('OH-2','overhead',{cents:15000});
  return {version:1,site:'sample',asOf:'2026-12-22',currency:'USD',method:'fifo',
    runs:[{id:'RUN-17',job:17,demand:'DS-7073',good:10,scrap:1,reworked:1,rows}]};
}
