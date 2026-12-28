// Read the complete, validated Purchasing journal. Never infer a receipt from an ETA.
const day=86400000;
const validDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function supplierHistory(snapshot,today,now=Date.now()) {
  const feed=snapshot.feeds.purchasing;
  if(feed?.state!=='verified'||feed.stale||!validDay(today)) return null;
  const orders=new Map(),receipts=new Map();
  for(const e of snapshot.events) {
    if(e.module!=='purchasing'||!['purchase_order','receipt'].includes(e.type)) continue;
    if(e.site!==snapshot.site.site||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>now) return null;
    const map=e.type==='purchase_order'?orders:receipts;
    const prior=map.get(e.id);
    if(e.rev!==(prior?.last.rev??0)+1||prior&&Date.parse(e.at)<Date.parse(prior.last.at)) return null;
    const original=prior?.original??(e.record.status==='issued'?e:null);
    map.set(e.id,{original,last:e});
  }
  const lines=new Map();
  for(const {last:{record:r,at}} of receipts.values()) {
    if(r.status==='reversed') continue;
    if(r.status!=='posted'||!validDay(r.received_date)||r.received_date>today||!orders.has(r.purchase_order)) return null;
    const seen=new Set();
    for(const l of r.lines) {
      if(seen.has(l.po_line)||!Number.isSafeInteger(l.qty)||l.qty<=0) return null;
      seen.add(l.po_line);
      const line=orders.get(r.purchase_order).last.record.lines.find(x=>x.line===l.po_line);
      if(!line||line.item!==l.item) return null;
      const key=JSON.stringify([r.purchase_order,l.po_line]);
      if(!lines.has(key)) lines.set(key,[]);
      lines.get(key).push({item:l.item,qty:l.qty,date:r.received_date,at:Date.parse(at)});
    }
  }
  const groups=new Map();
  let excluded=0;
  for(const [po,{original,last}] of orders) {
    const r=last.record;
    if(r.status!=='received') continue;
    for(const l of r.lines) {
      const first=original?.record.lines.find(x=>x.line===l.line);
      const rows=lines.get(JSON.stringify([po,l.line]))??[];
      if(!first||!l.item||!l.unit||l.not_for_production||first.not_for_production||!validDay(r.due_date)||
        original.record.due_date!==r.due_date||original.record.vendor!==r.vendor||first.item!==l.item||
        first.qty!==l.qty||first.unit!==l.unit||l.received_qty!==l.qty||!rows.length||
        rows.some(x=>x.item!==l.item||x.at<Date.parse(original.at))||
        rows.reduce((n,x)=>n+x.qty,0)!==l.qty) {excluded++;continue;}
      const key=JSON.stringify([r.vendor,l.item,l.unit]);
      if(!groups.has(key)) groups.set(key,{vendor:r.vendor,part:l.item,unit:l.unit,cases:new Map()});
      const cases=groups.get(key).cases;
      // Repeated lines on a PO count as one delivery experience.
      const x=cases.get(po)??{po,days:0,known:Date.parse(last.at)};
      for(const row of rows) {
        x.days=Math.max(x.days,(Date.parse(row.date)-Date.parse(r.due_date))/day);
        x.known=Math.max(x.known,row.at);
      }
      cases.set(po,x);
    }
  }
  const profiles=[];
  for(const {vendor,part,unit,cases} of groups.values()) {
    const window=[...cases.values()].sort((a,b)=>b.known-a.known||a.po.localeCompare(b.po)).slice(0,20);
    const delays=window.map(x=>x.days).sort((a,b)=>a-b);
    profiles.push({vendor,part,unit,n:window.length,late:delays.filter(n=>n>0).length,
      days:window.length<5?null:delays[Math.ceil(window.length*.75)-1],latest:window[0].known,
      orders:window.map(x=>x.po)});
  }
  return {profiles,excluded};
}
