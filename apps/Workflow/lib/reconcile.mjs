import {planDispatch} from '../src/dispatch.mjs';
import {reviewReturns} from '../src/returns.mjs';

// Rebuild only from verified site journals. A delivered revision provides an
// upper bound on delivery time. A late update alone cannot prove lateness.
export function reconcile(history,snapshot,now) {
  const has=(module,type)=>{
    const f=snapshot.feeds[module];
    return f?.state==='verified'&&!f.stale&&f.types?.includes(type);
  };
  const site=snapshot.site.site, docs=new Map(), first=new Map();
  if(!has('desk','demand_signal')||!has('shipping','shipment')) throw Error('Verify Desk and Shipping coverage.');
  for(const e of snapshot.events) {
    if(!['shipment','arrival','demand_signal'].includes(e.type)) continue;
    const key=e.type+'/'+e.id,prior=docs.get(key);
    if(e.site!==site||e.module!==(e.type==='demand_signal'?'desk':'shipping')||e.record.id!==e.id||
      e.rev!==(prior?.rev??0)+1||!(Date.parse(e.at)<=now)||prior&&Date.parse(e.at)<Date.parse(prior.at))
      throw Error('Check journal site, revisions and dates.');
    docs.set(key,e);
    if(e.type==='shipment') {
      if(e.record.status!=='delivered'||prior&&JSON.stringify(prior.record.lines)!==JSON.stringify(e.record.lines)) first.delete(e.id);
      if(e.record.status==='delivered'&&!first.has(e.id)) first.set(e.id,Date.parse(e.at));
    }
  }
  const data={shipment:[],arrival:[],demand_signal:[]},links=new Map(),sales=new Map();
  for(const {record:r,type} of docs.values()) {
    data[type].push(r);
    if(type==='demand_signal') sales.set(r.id,r);
    if(type==='shipment'&&r.kind==='sale') for(const l of r.lines) {
      if(!links.has(l.demand_signal)) links.set(l.demand_signal,[]);
      links.get(l.demand_signal).push({r,l});
    }
  }
  const reversals=new Map();
  for(const a of data.arrival) if(a.kind==='customer_return'&&a.status==='cancelled') {
    for(const l of a.lines) {
      const id=l.demand_signal??docs.get('shipment/'+a.shipment)?.record.lines.find(r=>r.line===l.po_line)?.demand_signal;
      if(!reversals.has(id)) reversals.set(id,[]);
      reversals.get(id).push(a.id);
    }
  }
  const returns=reviewReturns(data,has);
  const rows=new Map(planDispatch(data,has,[],returns).rows.map(x=>[x.id,x]));
  const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:snapshot.site.time_zone});
  return history.map(h=>{
    const sale=sales.get(h.id),row=rows.get(h.id),due=Date.parse(h.due),issued=Date.parse(h.issued);
    const x={id:h.id,due:h.due,issued:h.issued,qty:h.qty,forecast:h.forecast,challenger:h.challenger,
      facility:h.facility,item:h.scope?.item,manual:h.actual,actual:null,observed:null,
      shipped:row?.shipped??null,returned:row?.returned??null,delivered:null,refs:[]};
    const stop=reason=>({...x,reason});
    if(h.site!==site||!h.scope||h.scope.zone!==snapshot.site.time_zone||!(issued<due)) return stop('Verify original forecast scope');
    if(!sale||!row||sale.item!==x.item||sale.due_date!==h.scope.day||sale.qty!==h.qty)
      return stop('Changed, cancelled or partial order');
    x.delivered=0;
    const refs=new Set([...row.refs,...(sale.returns??[]),...(reversals.get(h.id)??[])]);
    let timely=0,late=0,changed=false;
    for(const {r,l} of links.get(h.id)??[]) {
      refs.add(r.id);
      if(r.status!=='delivered') continue;
      const recorded=first.get(r.id);
      x.delivered+=l.qty;
      const postedDay=calendar.format(recorded);
      if(recorded<=issued||!r.shipped_date||r.shipped_date>postedDay||r.shipped_date<h.scope.from||r.shipped_date>h.scope.day&&recorded<=due) changed=true;
      else if(recorded<=due) timely+=l.qty;
      else if(r.shipped_date>h.scope.day) late+=l.qty;
    }
    x.refs=[...refs].sort().map(id=>{
      const e=docs.get('shipment/'+id)??docs.get('arrival/'+id)??docs.get('demand_signal/'+id);
      return e?id+' r'+e.rev+' '+e.record.status+' '+e.at:id+' missing';
    });
    if(now<due) return stop('Await deadline');
    if(!has('shipping','arrival')) return stop('Return coverage unknown');
    const back=returns.bySale.get(h.id);
    if(back?.blocked||back?.pending||row.returned!==0||sale.returns?.length) return stop('Review return or replacement');
    if(changed||row.remaining===null||row.packed||row.shipped!==h.qty||row.fulfilled!==row.shipped||
      x.delivered!==h.qty||new Set(sale.shipments).size!==sale.shipments.length||
      (links.get(h.id)??[]).some(({r})=>r.status==='delivered'&&!sale.shipments.includes(r.id)))
      return stop('Reconcile quantities, timing or delivery confirmation');
    if(timely+late!==h.qty) return stop('Late posting · delivery time uncertain');
    if(h.actual!=null&&h.actual!==late) return stop('Manager report conflicts with Shipping');
    return {...x,reason:'Reconciled',actual:late,observed:new Date(now).toISOString()};
  });
}
