// Synthetic normalized events, never written to an outbox.
export const scenarios=['Supplier delay predicted','False alarm','Machine outage missed','Partial shipment','Customer return','Recovery on time','Cost overrun','Missing evidence','Duplicate revision','Forecast drift','Cross-site conflict','Return reversed','Late confirmation','Cancelled dispatch','Desk disagreement'];
export function exercise(mode,qty=4) {
  const day=d=>'2026-11-'+String(d).padStart(2,'0'), stamp=d=>day(d)+'T12:00:00.000Z';
  const history=[],events=[],site='KS',now=Date.parse(stamp(30));
  const snapshot={site:{site,time_zone:'UTC'},events,feeds:{desk:{state:'verified',types:['demand_signal']},
    shipping:{state:'verified',types:['arrival','shipment']}}};
  for(let i=0;i<(mode===9?20:1);i++) {
    const d=i+3,id='DS-'+(1000+i),item='Frame',due=stamp(d),a='SH-'+(2000+i),b='SH-'+(3000+i);
    const late=[0,2,10].includes(mode)||mode===9&&i>=10;
    const forecast=[0,1,5,6].includes(mode)?qty:0;
    history.push({id,site,qty:10,facility:mode===10?'Network':'HUT',scope:{day:day(d),from:day(d-2),item,zone:'UTC'},
      issued:stamp(d-2),due,forecast,actual:null,challenger:{model:'supplier-p75-v1',late:qty}});
    function push(type,id,record,at,rev=1) {
      events.push({site,module:type==='demand_signal'?'desk':'shipping',type,id,record:{id,...record},at:stamp(at),rev});
    }
    function ship(key,n,date,status='delivered',rev=1) {
      push('shipment',key,{status,kind:'sale',shipped_date:day(date),lines:[{line:1,demand_signal:id,item,qty:n,stock_module:'desk'}]},
        mode===12&&key===b?d+1:date,rev);
    }
    ship(a,10-qty,d-1);
    if(mode!==3) ship(b,qty,late?d+1:d,mode===13?'shipped':'delivered');
    if(mode===13) ship(b,qty,d+1,'cancelled',2);
    const partial=mode===3||mode===13;
    const sale={kind:'sale',status:partial?'confirmed':'fulfilled',item,due_date:day(d),qty:10,
      shipments:partial?[a]:[a,b],returns:[],fulfilled_qty:partial?10-qty:mode===14?9:10};
    push('demand_signal',id,sale,d+1);
    if(mode===4||mode===11) {
      const r={kind:'customer_return',status:'recorded',shipment:a,arrived_date:day(d+2),
        lines:[{line:1,po_line:1,item,demand_signal:id,qty:1,damaged_qty:0}]};
      push('arrival','AV-5001',r,d+2);
      push('demand_signal',id,{...sale,returns:['AV-5001'],fulfilled_qty:9,status:'confirmed'},d+2,2);
      if(mode===11) {
        push('arrival','AV-5001',{...r,status:'cancelled'},d+3,2);
        push('demand_signal',id,sale,d+3,3);
      }
    }
  }
  if(mode===7) snapshot.feeds.shipping.types=['shipment'];
  if(mode===8) events.push(events[0]);
  return {history,snapshot,now};
}
