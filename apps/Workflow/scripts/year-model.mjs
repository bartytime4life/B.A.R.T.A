import {reconcile} from '../lib/reconcile.mjs';

// Synthetic normalized publisher revisions. Throughput and price assumptions
// are deliberately separate from the real Desk and Shipping reconciliation.
export function yearModel({seed=73,orders=10000,sites=3,delay=12,outage=4,returns=3,energy=10,closure=0}={}) {
  if(![seed,orders,sites,delay,outage,returns,energy,closure].every(Number.isSafeInteger)||
    orders<1||orders>10000||sites<3||sites>10||[delay,outage,returns,energy].some(x=>x<0||x>100)||
    closure<0||closure>sites) throw Error('Review scenario limits.');
  let state=seed>>>0;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const history=[],events=[],records=[],site='LAB',start=Date.UTC(2026,0,1,12);
  const stamp=(day,hour=0)=>new Date(start+day*86400000+hour*3600000).toISOString();
  const feeds={desk:{state:'verified',types:['demand_signal']},shipping:{state:'verified',types:['shipment','arrival']}};
  const add=(type,id,record,at,rev=1)=>events.push({module:type==='demand_signal'?'desk':'shipping',type,id,site,record:{id,...record},at,rev});
  for(let i=0;i<orders;i++) {
    const day=Math.floor(i*365/orders),id='DS-'+(10001+i),ship='SH-'+(10001+i),item='SKU-'+(i%1000);
    const facility=1+Math.floor(random()*sites),qty=5+Math.floor(random()*36),vendor=1+i%100;
    const risk=random(),down=random(),back=random(),payment=random();
    const closed=facility===closure&&day>=180&&day<210;
    const supplier=risk<delay/100,broken=down<outage/100;
    const late=closed?qty:broken?Math.ceil(qty/2):supplier?Math.ceil(qty/4):0;
    const due=stamp(day),date=due.slice(0,10),on=qty-late;
    // A fixed warning for a predefined supplier group is independent of realized events.
    const warning=vendor<=15?Math.ceil(qty/4):0;
    history.push({id,site,issued:stamp(day-2),due,qty,facility,scope:{item,from:stamp(day-2).slice(0,10),day:date,zone:'UTC'},
      forecast:0,challenger:{model:'fictional-watch-v1',late:warning}});
    const shipments=[];
    function send(key,n,d,h) {
      if(!n) return;
      shipments.push(key);
      const row={kind:'sale',shipped_date:stamp(d).slice(0,10),lines:[{line:1,item,stock_module:'desk',qty:n,demand_signal:id}]};
      add('shipment',key,{...row,status:'shipped'},stamp(d,h-1));
      add('shipment',key,{...row,status:'delivered'},stamp(d,h),2);
    }
    send(ship,on,day,-1);send('SH-'+(30001+i),late,day+1,1);
    const sale={kind:'sale',status:'fulfilled',item,qty,fulfilled_qty:qty,shipments,returns:[],due_date:date};
    add('demand_signal',id,sale,stamp(day+1,2));
    if(back<returns/100) {
      const arrival='AV-'+(10001+i);
      add('arrival',arrival,{kind:'customer_return',status:'recorded',shipment:shipments[0],arrived_date:stamp(day+2).slice(0,10),
        lines:[{line:1,po_line:1,item,qty:1,demand_signal:id,damaged_qty:0}]},stamp(day+2));
      add('demand_signal',id,{...sale,returns:[arrival],status:'confirmed',fulfilled_qty:qty-1},stamp(day+2,1),2);
    }
    const revenue=qty*12500,cost=qty*(8500+energy*10)+late*1400+(broken?25000:0);
    records.push({day,id,facility,qty,vendor,revenue,cost,paid:payment<.9?revenue:0,reason:closed?'Facility closure':broken?'Machine outage':supplier?'Supplier delay':'Routine'});
  }
  const results=reconcile(history,{site:{site,time_zone:'UTC'},feeds,events},Date.parse(stamp(367,4)));
  for(const [i,x] of results.entries()) Object.assign(records[i],{actual:x.actual,hold:x.reason,refs:x.refs,warning:x.challenger.late});
  const scored=records.filter(x=>x.actual!=null);
  const mean=f=>scored.length?scored.reduce((a,r)=>a+f(r),0)/scored.length:null;
  return {journal:events,records,events:events.length,score:{n:scored.length,base:mean(r=>r.actual),stress:mean(r=>Math.abs(r.warning-r.actual))}};
}
