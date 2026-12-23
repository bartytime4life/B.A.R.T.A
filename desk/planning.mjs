// Whole units; a due receipt is available at the start of its weekly bucket.
function assert(ok, message) { if (!ok) throw new Error(message); }
function int(v, max=1000000) { return Number.isSafeInteger(v) && v >= 0 && v <= max; }
function label(v) { return typeof v === 'string' && v.trim().length > 0 && v.length <= 80; }
function unique(rows, kind) {
  assert(Array.isArray(rows) && rows.length > 0 && rows.length <= 100, 'Expected 1–100 '+kind);
  const ids=new Set();
  for(const x of rows) {
    assert(x && typeof x.id==='string' && /^[A-Z0-9_-]{1,20}$/.test(x.id) && label(x.name) && !ids.has(x.id), 'Invalid or duplicate '+kind+' ID/name');
    ids.add(x.id);
  }
  return ids;
}
export function shift(day, days) {
  const d=new Date(day+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
export function validate(plan) {
  assert(plan && label(plan.title) && int(plan.weeks,26) && plan.weeks>0,'Expected a title and 1–26 weeks');
  assert(typeof plan.start==='string' && /^20\d\d-\d\d-\d\d$/.test(plan.start), 'Expected start date (YYYY-MM-DD)');
  const date=new Date(plan.start+'T00:00:00Z');
  assert(!isNaN(date) && shift(plan.start,0)===plan.start && date.getUTCDay()===1,'Start must be a valid Monday');
  const materials=unique(plan.materials,'materials'); unique(plan.products,'products');
  const series=(v) => Array.isArray(v) && v.length===plan.weeks && v.every(n=>int(n));
  for(const m of plan.materials) {
    assert(int(m.stock) && int(m.safety) && int(m.lead,52) && int(m.multiple) && m.multiple>0 && label(m.supplier) && series(m.receipt), 'Invalid material settings for '+m.id);
  }
  for(const p of plan.products) {
    if (p.scheduledBuild !== undefined) assert(series(p.scheduledBuild) && series(p.orders) && p.scheduledBuild.every((v,i)=>v>=p.orders[i]), 'Invalid production schedule');
    assert(series(p.forecast) && series(p.orders) && p.bom && typeof p.bom==='object' && !Array.isArray(p.bom) && Object.keys(p.bom).length>0, 'Invalid forecast, orders or BOM for '+p.id);
    for(const [id,n] of Object.entries(p.bom)) assert(materials.has(id) && int(n,1000) && n>0,'Invalid BOM component on '+p.id);
  }
  return plan;
}
export function calculate(input, options={}) {
  const p=validate(input), uplift=options.uplift??0, delay=options.delay??0;
  assert(int(uplift,100) && int(delay,4),'Invalid scenario');
  const weeks=Array.from({length:p.weeks},(_,i)=>shift(p.start,i*7));
  const products=p.products.map(product=>({...product,build:weeks.map((_,i)=>{
    const demand=Math.max(product.forecast[i],product.orders[i]);
    const scenario=Math.max(Math.ceil(product.forecast[i]*(100+uplift)/100),product.orders[i]);
    // Keep approved timing fixed. Only incremental scenario demand is added.
    return (product.scheduledBuild?.[i]??demand)+(scenario-demand);
  })}));
  const materials=p.materials.map(m=>{
    let baseline=m.stock, scenario=m.stock;
    // Opening stock is already sorted by rotation. Consume it before new supply.
    const layers=(m.layers||[]).map(l=>({...l}));
    const buckets=weeks.map((date,i)=>{
      const demand=products.reduce((s,product)=>s+product.build[i]*(Object.hasOwn(product.bom,m.id)?product.bom[m.id]:0),0);
      const receipt=m.receipt[i-delay]??0;
      let expired=0, consume=demand;
      for(const l of layers){
        if(l.expiry&&l.expiry<date){expired+=l.qty;l.qty=0;}
        const used=Math.min(l.qty,consume);l.qty-=used;consume-=used;
      }
      baseline+=receipt-demand-expired;
      scenario+=receipt-demand-expired;
      const needed=Math.max(0,m.safety-scenario);
      const proposed=Math.ceil(needed/m.multiple)*m.multiple;
      const release=shift(date,-m.lead*7);
      const action=proposed ? release<p.start
        ? (scenario<0?'Expedite or resequence':'Confirm buffer exception')
        : (scenario<0?'Release planned order':'Replenish safety stock') : null;
      const before=scenario;
      scenario+=proposed;
      return {date,demand,receipt,expired,baseline,before,after:scenario,proposed,release,action,short:Math.max(0,-before),pastDue:release<p.start};
    });
    return {...m,buckets};
  });
  const actions=materials.flatMap(m=>m.buckets.filter(b=>b.action).map(b=>({...b,id:m.id,name:m.name,supplier:m.supplier}))).sort((a,b)=>a.release.localeCompare(b.release)||b.short-a.short||a.id.localeCompare(b.id));
  return {weeks,products,materials,actions};
}
export function exportActions(actions) {
  const quote=v=>{let s=String(v); if(/^\s*[=+@-]/.test(s)) s="'"+s; return '"'+s.replaceAll('"','""')+'"';};
  return ['Material,Supplier,Need week,Release by,Short units,Proposed units,Suggested action,Buyer decision',...actions.map(a=>[a.id,a.supplier,a.date,a.release,a.short,a.proposed,a.action,a.decision??'Open'].map(quote).join(','))].join('\r\n')+'\r\n';
}
