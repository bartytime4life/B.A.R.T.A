const Ops = (() => {
  const supplierDrive=(data,name)=>data?.supplierAccess?.find(e=>e.name===name)?.drive??"OneDrive";
  const schedule = typeof require === "function" ? require("./plan.js") : plan;
  const clockFor = typeof require === "function" ? require("./time.js") : deskClock;
  function instant(value){
    check(typeof value==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value)&&
      Number.isFinite(Date.parse(value)),"Supply an ISO timestamp with UTC offset.");
    return Date.parse(value);
  }
  function applyDelivery(po,event,c){
    const {source,reference,eventId,status}=event;
    check(["carrier","supplier"].includes(source)&&po.tracking?.[source]===label(reference),"Shipment reference does not match PO");
    check((po.connectors?.[source]?.provider??"feed")===(event.provider??"feed"),"Shipment connector changed");
    if(event.provider==="sheets")check(po.connectors[source].sheet===event.sheet,"Sheet changed");
    label(eventId);
    check(["scheduled","in_transit","out_for_delivery","delayed","exception","delivered"].includes(status),"Unknown delivery status");
    const at=instant(event.observedAt);
    const history=po.updates??=[];
    if(history.some(u=>u.source===source&&u.eventId===eventId)||at<=(po.lastUpdate??-Infinity)||
       po.cancelled||po.received===po.qty||po.shippingStatus==="delivered")return false;
    const before=po.arrivalMinute??clockFor(c).base(po.due);
    const eta=status==="delivered"?at:event.eta?instant(event.eta):null;
    if(eta!==null){
      const minute=Math.ceil(eta/60000);
      const {week}=clockFor(c).locate(minute);
      check(week>=po.placed,"Delivery precedes order placement");
      po.arrivalMinute=minute;
      po.arrivalZone="UTC";
      po.due=week;
      po.pendingETA=false;
    }else if(["delayed","exception"].includes(status))po.pendingETA=true;
    po.lastUpdate=at;
    po.shippingStatus=status;
    history.push({source,reference,eventId,status,at,provider:event.provider??"feed",before,after:po.pendingETA?null:po.arrivalMinute??before});
    if(history.length>100)history.shift();
    return true;
  }
  function setArrival(po,a,c){
    if(!a.arrival)return;
    const zone=a.arrivalZone||c.timeZone||"UTC";
    const t=clockFor({weekStart:c.weekStart,timeZone:zone}).arrival(a.arrival,a.fold);
    po.arrivalMinute=t;
    po.arrivalZone=zone;
    po.due=clockFor(c).locate(t).week;
    check(po.due>=po.placed&&po.due<=c.horizon,"Arrival must be within the desk horizon and no earlier than placement week.");
  }
  // Legacy records are upgraded on read and persisted on the next successful write.
  function normalize(config){
    if(config.products)return config;
    const {unit,stocked,strategy,approved,forecast,...desk}=config;
    return {...desk,horizon:forecast.length,products:[{name:desk.items[0].name,unit,stocked,strategy,approved,forecast}]};
  }
  function resize(c,horizon){
    num(horizon,1,520);
    return {...structuredClone(c),horizon,observed:Math.min(c.observed,horizon),products:c.products.map(p=>{
      check(!p.forecast.slice(horizon).some(Boolean),"Clear later forecasts before shortening the horizon.");
      return {...p,forecast:Array.from({length:horizon},(_,i)=>p.forecast[i]??0)};
    })};
  }
  function uses(c,name,target){
    const pending=[name], seen=new Set();
    while(pending.length){
      const next=pending.pop();
      if(next===target)return true;
      if(seen.has(next))continue;
      seen.add(next);
      pending.push(...Object.keys(c.items.find(i=>i.name===next).parts??{}));
    }
    return false;
  }
  const sum = xs => xs.reduce((a,b)=>a+b,0);
  function check(ok,msg){ if(!ok) throw Error(msg); }
  function num(n,min=0,max=1e9){
    check(Number.isSafeInteger(n)&&n>=min&&n<=max,"Expected an integer from "+min+" to "+max);
    return n;
  }
  function label(s){
    check(typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=120,"Enter a name or ID without surrounding spaces.");
    return s;
  }
  function create(config){
    const d={config:normalize(config),locations:["Main"],moves:[],suppliers:[],purchases:[],sales:[]};
    analyze(d);
    return d;
  }
  // The ordered quantity is kept for receipt matching. Every total uses this.
  const saleUnits=s=>s.qty-(s.cancelled??0);
  function balance(d,item,location){
    return sum(d.moves.filter(m=>m.item===item&&(!location||m.location===location)).map(m=>m.qty));
  }
  function change(original,a){
    const d=structuredClone(original), c=d.config=normalize(d.config);
    const item=c.items.find(i=>i.name===a.item);
    const week=n=>num(n,1,c.horizon);
    function move(name,qty,location,reason){
      check(d.locations.includes(location),"Unknown location");
      check(balance(d,name,location)+qty>=0,"Insufficient stock here");
      d.moves.push({item:name,qty,location,reason,time:new Date().toISOString()});
    }
    switch(a.type){
      case "lock":{
        check(item?.center,"Choose a made item");
        const shift=c.calendars?.find(v=>v.center===item.center)?.shifts?.find(v=>v.name===a.shift);
        (d.locks??=[]).push({id:label(a.id),item:item.name,center:item.center,shift:label(a.shift),
          start:week(a.start),finish:a.start+item.lead,qty:num(a.qty,1),at:a.at||undefined,
          pinnedDay:a.at&&shift?.start?shift.day+Number(a.at<shift.start):undefined});
        break;
      }
      case "unlock":{
        check(d.locks?.some(l=>l.id===a.id),"Unknown production order");
        d.locks=d.locks.filter(l=>l.id!==a.id);
        break;
      }
      case "config":{
        const next=normalize(a.config);
        if(d.sales.length||d.moves.length||d.purchases.length){
          check(c.currency===next.currency&&
            c.items.every(i=>next.items.some(j=>i.name===j.name&&!!i.center===!!j.center))&&
            c.products.every(p=>next.products.some(q=>p.name===q.name&&p.unit===q.unit&&p.stocked===q.stocked)),
            "Preserve recorded products, items, units, fulfillment type and currency.");
        }
        if(next.horizon<c.horizon)resize(c,next.horizon);
        for(const po of d.purchases)if(po.arrivalMinute!=null){
          po.due=clockFor(next).locate(po.arrivalMinute).week;
          check(po.due>=po.placed,"The new calendar puts a delivery before its placement week.");
        }
        d.config=next;
        break;
      }
      case "week":
        c.currentWeek=week(a.week);
        break;
      case "location":
        check(!d.locations.includes(label(a.name)),"Location already exists");
        d.locations.push(a.name); break;
      case "adjust": case "transfer":{
        check(item,"Unknown item");
        const qty=num(a.qty,1);
        if(a.type==="transfer"){
          check(a.location!==a.to,"Choose different locations");
          move(a.item,-qty,a.location,"To "+a.to);
          move(a.item,qty,a.to,"From "+a.location);
        }else{
          check(["in","out"].includes(a.direction),"Select in or out");
          move(a.item,a.direction==="in"?qty:-qty,a.location,label(a.reason));
        }
        break;
      }
      case "supplier": case "supplierAccess":{
        const name=label(a.name);
        if(a.type==="supplier"){
          check(!d.suppliers.includes(name),"Supplier already exists");
          d.suppliers.push(name);
        }else check(d.suppliers.includes(name),"Unknown supplier");
        const drive=a.drive===undefined?supplierDrive(d,name):a.drive;
        check(["OneDrive","Google Drive"].includes(drive),"Choose OneDrive or Google Drive");
        const roster=a.editors===undefined&&a.type==="supplier"?[]:a.editors;
        if(a.type==="supplier"&&!a.editors&&drive==="OneDrive")break;
        check(Array.isArray(roster)&&roster.length<=50,"Use up to 50 editor addresses");
        const editors=roster.map(value=>{
          const email=typeof value==="string"?value.trim().toLowerCase():"";
          check(email.length<=254&&/^[a-z0-9_+'%-]+(?:\.[a-z0-9_+'%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(email),"Enter valid email addresses separated by commas");
          return email;
        });
        check(new Set(editors).size===editors.length,"Remove duplicate email addresses");
        d.supplierAccess=(d.supplierAccess??[]).filter(e=>e.name!==name);
        d.supplierAccess.push({name,editors,drive});
        break;
      }
      case "tracking":{
        const po=d.purchases.find(p=>p.id===a.id);
        check(po&&!po.cancelled&&po.received<po.qty,"Choose an open purchase order.");
        check(c.weekStart,"Set a planning Monday and time zone in Settings first.");
        const source=a.source;
        check(["supplier","carrier"].includes(source),"Choose a feed type.");
        if(!po.tracking)po.tracking={};
        po.connectors??={};
        if(a.remove){
          delete po.tracking[source];
          delete po.connectors[source];
        }
        else {
          const ref=label(a.reference);
          const provider=a.provider??"feed";
          check((source==="carrier"?["feed","dhl"]:["feed","sheets","csv"]).includes(provider),"Unknown tracking connector");
          const connection={provider};
          if(provider==="sheets"){
            const id=String(a.sheet??"").trim();
            connection.sheet=id.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/)?.[1]??id;
            check(/^[\w-]{10,160}$/.test(connection.sheet),"Enter a Google Sheets spreadsheet URL or ID.");
          }
          po.connectors[source]=connection;
          if(po.tracking[source]!==ref&&po.shippingStatus==="delivered"){
            po.shippingStatus="scheduled";
            po.pendingETA=true;
          }
          po.tracking[source]=ref;
        }
        break;
      }
      case "delivery":{
        const po=d.purchases.find(p=>p.id===a.id);
        check(po,"Unknown purchase order");
        if(!applyDelivery(po,a,c))return original;
        break;
      }
      case "arrival":{
        const po=d.purchases.find(p=>p.id===a.id);
        check(po&&!po.cancelled&&po.received<po.qty&&a.arrival,"Choose an open order and delivery time.");
        setArrival(po,a,c);
        po.pendingETA=false;
        if(po.tracking)po.lastUpdate=Date.now();
        break;
      }
      case "purchase":
        check(item&&!item.center&&d.suppliers.includes(a.supplier),"Choose a purchased item and supplier");
        week(a.placed);
        if(!a.arrival)check(a.placed<=week(a.due),"Delivery cannot precede placement");
        check(c.products.some(p=>(p.strategy!=="ETO"||p.approved)&&uses(c,p.name,item.name)),"Engineering approval pending");
        d.purchases.push({id:d.purchases.length+1,item:a.item,supplier:a.supplier,placed:a.placed,due:a.due,
          qty:num(a.qty,1),price:num(a.price),received:0,cancelled:false});
        setArrival(d.purchases.at(-1),a,c);
        if(a.supplierReference){
          check(c.weekStart,"Set a planning Monday and time zone in Settings first.");
          const ref=label(a.supplierReference);
          Object.assign(d.purchases.at(-1),{tracking:{supplier:ref},connectors:{supplier:{provider:"csv"}}});
        }
        break;
      case "cancel": case "receive":{
        const po=d.purchases.find(p=>p.id===a.id);
        check(po&&!po.cancelled&&po.received<po.qty,"No open order");
        if(a.type==="cancel") po.cancelled=true;
        else{
          po.received+=num(a.qty,1,po.qty-po.received);
          move(po.item,a.qty,a.location,"PO "+po.id);
        }
        break;
      }
      case "sale":{
        const sale={source:label(a.source),id:label(a.id),item:label(a.item),week:num(a.week,1),qty:num(a.qty,1),price:num(a.price)};
        const old=d.sales.find(s=>s.source===sale.source&&s.id===sale.id);
        if(old){
          // A register may resend a receipt after it was corrected here.
          const booked={...old,...old.booked};
          check(Object.keys(sale).every(k=>booked[k]===sale[k]),"Conflicting sale ID");
          return original;
        }
        // Only new sales must fit today's horizon and catalog.
        week(sale.week);
        check(c.products.some(p=>p.name===sale.item),"Sale must match a finished product");
        d.sales.push({...sale,filled:0});
        break;
      }
      case "fill":{
        const s=d.sales.find(s=>s.id===a.id&&s.source===a.source);
        check(s,"Unknown sale");
        check(saleUnits(s)>s.filled,"No open units on this sale");
        s.filled+=num(a.qty,1,saleUnits(s)-s.filled);
        if(c.products.find(p=>p.name===s.item).stocked) move(s.item,-a.qty,a.location,s.source+" "+s.id);
        break;
      }
      case "cancelSale": case "returnSale": case "correctSale":{
        const s=d.sales.find(s=>s.id===a.id&&s.source===a.source);
        check(s,"Unknown sale");
        const entry={type:a.type,time:new Date().toISOString(),reason:label(a.reason)};
        if(a.type==="cancelSale"){
          check(saleUnits(s)>s.filled,"No open units to cancel. Record a return for fulfilled units.");
          entry.qty=num(a.qty,1,saleUnits(s)-s.filled);
          s.cancelled=(s.cancelled??0)+entry.qty;
        }else if(a.type==="returnSale"){
          check(s.filled>0,"No fulfilled units to return");
          check(typeof a.refund==="boolean","Choose whether the units are refunded or still owed");
          entry.qty=num(a.qty,1,s.filled);
          entry.refund=a.refund;
          s.filled-=entry.qty;
          if(a.refund)s.cancelled=(s.cancelled??0)+entry.qty;
          if(c.products.find(p=>p.name===s.item).stocked)move(s.item,entry.qty,a.location,"Return "+s.source+" "+s.id);
        }else{
          const before={item:s.item,week:s.week,qty:saleUnits(s),price:s.price};
          const after={item:label(a.item),week:week(a.week),qty:num(a.qty,before.qty?Math.max(1,s.filled):0),price:num(a.price)};
          check(c.products.some(p=>p.name===after.item),"Sale must match a finished product");
          check(after.item===s.item||!s.filled,"Return the fulfilled units before changing the product.");
          check(Object.keys(after).some(k=>after[k]!==before[k]),"Change at least one value");
          s.booked??={item:s.item,week:s.week,qty:s.qty,price:s.price};
          Object.assign(s,after,{qty:num(after.qty+(s.cancelled??0))});
          Object.assign(entry,{before,after});
        }
        (s.changes??=[]).push(entry);
        break;
      }
      default: throw Error("Unknown operation");
    }
    analyze(d);
    return d;
  }
  function analyze(d){
    const c=normalize(d.config);
    const horizon=num(c.horizon,1,520);
    const weeks=Array.from({length:horizon},(_,i)=>i+1);
    const current=num(c.currentWeek??1,1,horizon);
    for(const field of ["name","profile"]) label(c[field]);
    check(/^[A-Z]{3}$/.test(c.currency),"Check currency");
    num(c.budget);num(c.rate);num(c.observed,1,horizon);
    check(Number.isFinite(c.threshold)&&c.threshold>0,"Threshold must be positive");
    check(d.sales.every(s=>s.week<=horizon)&&d.purchases.every(p=>p.due<=horizon||p.updates?.length),
      "The horizon must include every recorded sale and purchase order.");
    const stats=c.products.map(p=>{
      label(p.unit);
      check(typeof p.stocked==="boolean"&&typeof p.approved==="boolean","Check product fulfillment and approval");
      check(p.forecast.length===horizon,"Forecast length must match the horizon");
      p.forecast.forEach(n=>num(n));
      const sales=d.sales.filter(s=>s.item===p.name);
      const sold=weeks.map(()=>0),filled=weeks.map(()=>0);
      for(const s of sales){sold[s.week-1]+=saleUnits(s);filled[s.week-1]+=s.filled}
      const orders=sold.map((v,i)=>v-filled[i]);
      // Unsold forecast lapses once its week has passed. Booked orders stay due.
      const forecast=p.forecast.map((v,i)=>i+1<current?0:Math.max(0,v-filled[i]));
      return {name:p.name,sold,filled,revenue:sum(sales.map(s=>saleUnits(s)*s.price)),input:{...p,orders,forecast}};
    });
    const open=p=>p.cancelled?0:p.qty-p.received;
    const clock=clockFor(c);
    const items=c.items.map(i=>{
      label(i.name);
      check(!("stock" in i||"receipts" in i),"Use inventory movements and purchase orders for supply");
      if(!i.center) num(i.cost);
      const receipts={},arrivals=[];
      let tracked=false;
      for(const p of d.purchases){
        if(p.item===i.name&&open(p)){
          if(Object.keys(p.tracking??{}).length||p.pendingETA)tracked=true;
          if(p.pendingETA||p.due>horizon)continue;
          // An overdue delivery cannot arrive before the current week.
          const due=Math.max(p.due,current);
          receipts[due]=(receipts[due]??0)+open(p);
          if(p.arrivalMinute!=null&&p.due>=current)arrivals.push({...clock.locate(p.arrivalMinute),qty:open(p)});
        }
      }
      return {...i,stock:balance(d,i.name),receipts,arrivals,tracked};
    });
    const input={items,capacity:c.capacity,horizon,policy:c.policy??{},products:stats.map(s=>s.input),
      calendars:c.calendars??[],locks:d.locks??[],timeZone:c.timeZone,weekStart:c.weekStart,currentWeek:current};
    if(stats.length===1) Object.assign(input,{orders:stats[0].input.orders,forecast:stats[0].input.forecast,
      strategy:stats[0].input.strategy,approved:stats[0].input.approved});
    const result=schedule(input);
    const costs=new Map();
    function cost(i){
      if(!costs.has(i.name)) costs.set(i.name,!i.center?i.cost:
        i.minutes*c.rate/60+sum(Object.entries(i.parts??{}).map(([key,n])=>n*cost(items.find(j=>j.name===key)))));
      return costs.get(i.name);
    }
    for(const product of stats){
      product.standard=cost(items.find(i=>i.name===product.name));
      product.margin=product.revenue-product.standard*sum(product.sold);
    }
    const revenue=sum(d.sales.map(s=>s.price*saleUnits(s)));
    const committed=sum(d.purchases.map(p=>(open(p)+p.received)*p.price));
    const outstanding=sum(d.purchases.map(p=>open(p)*p.price));
    const proposals=sum(result.rows.filter(r=>!r.make).map(r=>r.net*costs.get(r.name)));
    const overtimeMinutes=sum(result.loads.map(l=>l.overtime??0));
    const overtimeRate=num(c.overtimeRate??c.rate);
    const labor=((sum(result.loads.map(l=>l.minutes))-overtimeMinutes)*c.rate+overtimeMinutes*overtimeRate)/60;
    const inventory=sum(items.map(i=>i.stock*costs.get(i.name)));
    const margin=sum(stats.map(p=>p.margin));
    for(const value of [...costs.values(),revenue,committed,outstanding,proposals,labor,inventory,margin,committed+proposals])
      check(Number.isSafeInteger(Math.round(value)),"Totals exceed supported precision");
    const variance=xs=>{
      const sample=xs.slice(0,c.observed), mean=sum(sample)/sample.length;
      return sum(sample.map(x=>(x-mean)**2))/sample.length;
    };
    const signals=items.filter(i=>!i.center).map(i=>{
      // Scale sales into component units through every path in the BOM.
      const memo=new Map();
      function usage(node){
        if(!memo.has(node.name)) memo.set(node.name,node===i?1:
          sum(Object.entries(node.parts??{}).map(([k,n])=>n*usage(items.find(j=>j.name===k)))));
        return memo.get(node.name);
      }
      const factors=stats.map(p=>usage(items.find(j=>j.name===p.name)));
      const downstream=weeks.map((_,w)=>sum(stats.map((p,j)=>p.sold[w]*factors[j])));
      const upstream=weeks.map(()=>0);
      for(const p of d.purchases)if(p.item===i.name)upstream[p.placed-1]+=p.received+open(p);
      const base=variance(downstream), actual=variance(upstream);
      const ratio=base?actual/base:null;
      return {name:i.name,downstream,upstream,ratio,alert:ratio===null?actual>0:ratio>=c.threshold};
    });
    return {input,result,stats,signals,revenue,margin,inventory,committed,outstanding,proposals,labor,overtimeMinutes,
      budgetLeft:c.budget-committed-proposals};
  }
  return {create,change,analyze,balance,normalize,resize,supplierDrive,saleUnits};
})();
if(typeof module!=="undefined") module.exports=Ops;
