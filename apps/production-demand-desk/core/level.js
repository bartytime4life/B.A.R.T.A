// Finite weekly scheduling. The unconstrained MRP supplies the original
// finished-product requirements, never the dates of component orders.
function levelPlan(context,retry){
  const {baseline,sorted,active,roots,index,capacity,horizon,policy,currentWeek}=context;
  const {rule="due",supply="planned"}=policy;
  const zeros=()=>Array(horizon+1).fill(0);
  const calendar=context.calendar(),locks=context.locks,conflicts=[];
  // Opening stock is on hand now. Nothing new can start or be ordered in
  // a week that has already passed.
  const open=week=>week>=currentWeek;
  function room(item,week){
    return calendar.get(item.center,week).blocks.reduce((n,b)=>n+Math.max(0,b.limit-b.used),0);
  }
  // Fixed runs consume their original shift even when it is over capacity.
  for(const l of calendar.ordered(locks)){
    calendar.place(index.get(l.item),l.start,l.qty,null,l);
    const b=calendar.get(l.center,l.start).blocks.find(b=>b.name===l.shift);
    const blocked=b.runs.find(r=>r.lock===l.id).blocked;
    if(blocked)conflicts.push({id:l.id,reason:l.center+" / "+l.shift+" exceeds available time by "+blocked+" min"});
  }
  const ledgers=new Map(),jobs=[],allocations=[];
  function job(item,qty,due,kind,priority,week=due){
    if(qty)jobs.push({item,remaining:qty,due,kind,priority,reason:"",demand:JSON.stringify([item.name,week,kind])});
  }
  for(const item of sorted){
    if(!active.has(item.name))continue;
    const lots=Object.entries(item.receipts??{}).map(([date,qty])=>({date:+date,qty})).filter(l=>l.qty);
    for(const {week,qty,at} of item.arrivals??[]){
      const weekly=lots.find(l=>l.date===week&&l.at===undefined);
      if(!weekly||!Number.isSafeInteger(qty)||qty<1||qty>weekly.qty||!Number.isInteger(at)||at<0||
          at>=calendar.clock.base(week+1)-calendar.clock.base(week))throw Error("Check timed receipts for "+item.name);
      weekly.qty-=qty;
      lots.push({date:week,qty,at});
    }
    if(item.stock)lots.unshift({date:1,qty:item.stock});
    const ledger={lots,gross:zeros(),planned:zeros(),causes:{}};
    ledgers.set(item.name,ledger);
    for(const l of locks.filter(l=>l.item===item.name)){
      ledger.planned[l.finish]+=l.qty;
      if(!roots.has(item.name))lots.push({date:l.finish,qty:l.qty});
    }
    lots.sort((a,b)=>a.date-b.date||(a.at??0)-(b.at??0));
    if(roots.has(item.name))continue;
    // Withhold the buffer once per component, even when many parents share it.
    let buffer=item.safety??0;
    for(const lot of lots){
      if(lot.date>currentWeek)break;
      const taken=Math.min(buffer,lot.qty);
      lot.qty-=taken;buffer-=taken;
    }
    job(item,buffer,currentWeek,"Safety",0);
  }
  for(const row of baseline.rows){
    const p=roots.get(row.name);
    if(!p)continue;
    const item=index.get(p.name),rank=p.priority??50;
    ledgerFor(item).gross[row.week]=row.qty;
    const confirmed=Math.min(row.flexible,p.orders[row.week-1]);
    job(item,confirmed,row.week,"Order",rank);
    job(item,row.flexible-confirmed,row.week,"Plan",rank);
    if(row.partsOnly&&Object.keys(item.parts??{}).length)
      job(item,row.partsOnly,row.release,"Parts",rank,row.week);
  }
  function ledgerFor(item){return ledgers.get(item.name)}
  function compare(a,b){
    const due=a.due-b.due, priority=a.priority-b.priority;
    const order=Number(b.kind==="Order")-Number(a.kind==="Order");
    return (rule==="priority"?priority||due:rule==="orders"?order||due||priority:due||priority)
      ||order||a.item.name.localeCompare(b.item.name);
  }
  const key=j=>JSON.stringify([j.name??j.item.name,j.due,j.kind]);
  jobs.sort((a,b)=>retry?.has(key(a))!==retry?.has(key(b))?(retry.has(key(a))?-1:1):compare(a,b));

  // A failed parent reservation must release every tentative child lot,
  // purchase and machine slot. Journal only touched cells for large plans.
  const undo=[];
  function adjust(target,key,delta){
    const before=target[key];
    if(!Number.isSafeInteger(before+delta))throw Error("Scheduling quantity exceeds safe range");
    undo.push([target,key,before]);
    target[key]+=delta;
  }
  function rollback(mark){
    while(undo.length>mark){
      const [target,key,before]=undo.pop();
      target[key]=before;
    }
  }
  let blocker="",working=null; // The product demand being scheduled.
  function fail(reason){blocker=reason;return false}
  // Optimistic upper bound for deep recipes. Avoid retrying every possible
  // subassembly date when a required leaf or machine is unavailable.
  function possible(item,by,memo){
    if(by<1)return 0;
    if(!memo.has(item))memo.set(item,new Map());
    const days=memo.get(item);
    if(days.has(by))return days.get(by);
    let available=0;
    for(const lot of ledgerFor(item).lots)if(lot.date<=by)available+=lot.qty;
    if(open(by-item.lead)){
      if(item.center){
        const cutoff=by-item.lead;
        let units=0;
        for(let w=currentWeek;w<=cutoff;w++)units+=Math.floor(room(item,w)/item.minutes);
        for(const [name,n] of Object.entries(item.parts??{}))
          units=Math.min(units,Math.floor(possible(index.get(name),cutoff,memo)/n));
        available+=units;
      }else if(supply==="planned")available=Infinity;
    }
    days.set(by,available);
    return available;
  }
  function parts(item,qty,start,gate){
    for(const [name,units] of Object.entries(item.parts??{})){
      const need=qty*units, child=index.get(name);
      adjust(ledgerFor(child).gross,start,need);
      if(working&&!child.center){
        const from=ledgerFor(child).causes[start]??={};
        from[working]??=0;
        adjust(from,working,need);
      }
      if(!provide(child,need,start,gate))return false;
    }
    return true;
  }
  function readyAt(item,week){
    let ready=0;
    for(const name of Object.keys(item.parts??{})){
      const child=index.get(name);
      if(!child.center||child.lead)continue;
      for(const b of calendar.get(child.center,week).blocks)
        for(const r of b.runs)if(r.name===name)ready=Math.max(ready,r.end);
    }
    return ready;
  }
  function provide(item,qty,by,gate){
    // Purchases within lead time can cover any residual shortage. Leave
    // existing supply available for earlier, more constrained releases.
    const canBuy=!item.center&&!item.tracked&&supply==="planned"&&open(by-item.lead);
    if(canBuy&&!item.arrivals?.length)return true;
    const {lots}=ledgerFor(item);
    // Use the latest eligible receipt first to preserve earlier availability.
    for(let i=0;i<lots.length&&qty;i++){
      const lot=lots[item.arrivals?.length?i:lots.length-1-i];
      if(!lot.qty||lot.date>by)continue;
      const take=Math.min(qty,lot.qty);
      if(take&&gate&&lot.date===by&&lot.at)gate.ready=Math.max(gate.ready,lot.at);
      adjust(lot,"qty",-take);
      qty-=take;
    }
    if(!qty||canBuy)return true;
    if(!item.center)return fail(item.name+(item.tracked||supply==="firm"?" awaiting supply":" supplier lead time"));
    if(possible(item,by,new Map())<qty)return fail(item.name+" supply or production capacity");
    for(let finish=by;open(finish-item.lead)&&qty;finish--){
      const take=fit(item,qty,finish,"Build");
      qty-=take;
    }
    if(qty&&!open(by-item.lead))return fail(item.name+" production lead time");
    return !qty;
  }
  function reserve(item,qty,finish,kind){
    if(kind==="Parts")return parts(item,qty,finish);
    if(kind==="Safety")return provide(item,qty,finish);
    const start=finish-item.lead;
    // A product bought to sell again needs no parts and no machine, only its supplier's lead time.
    if(!item.center){
      if(item.tracked||supply==="firm")return fail(item.name+" awaiting supply");
      if(!open(start))return fail(item.name+" supplier lead time");
      const from=ledgerFor(item).causes[finish]??={};
      from[working]??=0;
      adjust(from,working,qty);
      adjust(ledgerFor(item).planned,finish,qty);
      return true;
    }
    if(!open(start))return fail(item.name+" production lead time");
    const gate={ready:0};
    if(!parts(item,qty,start,gate))return false;
    if(calendar.place(item,start,qty,undo,null,false,Math.max(gate.ready,readyAt(item,start)))!==qty)
      return fail(gate.ready?"Supplier arrival / "+item.center+" capacity":item.center+" shift capacity");
    adjust(ledgerFor(item).planned,finish,qty);
    return true;
  }
  function fit(item,qty,finish,kind){
    let limit=qty;
    if(kind!=="Parts"&&kind!=="Safety"){
      if(!open(finish-item.lead)){fail(item.name+(item.center?" production lead time":" supplier lead time"));return 0}
      if(item.center){
        limit=Math.min(qty,Math.floor(room(item,finish-item.lead)/item.minutes));
        if(limit<qty)blocker=item.center+" capacity";
      }
    }
    if(!limit)return 0;
    const mark=undo.length;
    if(reserve(item,limit,finish,kind))return limit;
    rollback(mark);
    // Split large batches without iterating once per unit.
    let low=0,high=limit;
    while(high-low>1){
      const mid=Math.floor((low+high)/2);
      if(reserve(item,mid,finish,kind))low=mid;
      else high=mid;
      rollback(mark);
    }
    if(low&&!reserve(item,low,finish,kind))throw Error("Inconsistent production reservation");
    return low;
  }
  function assign(j,finish){
    const {item,due,kind,priority}=j;
    blocker="";
    working=kind==="Safety"?null:j.demand;
    // Split at timed delivery boundaries so opening stock can run before
    // the truck arrives. Later tranches must reserve their own inputs.
    let qty=0;
    const start=kind==="Parts"?finish:finish-item.lead;
    while(qty<j.remaining){
      let batch=j.remaining-qty;
      for(const [name,units] of Object.entries(item.parts??{})){
        if(!index.get(name).arrivals?.length)continue;
        let available=0;
        for(const lot of ledgerFor(index.get(name)).lots){
          if(lot.date>start||!lot.qty)continue;
          if(lot.date===start&&lot.at&&available>=units){
            batch=Math.min(batch,Math.floor(available/units));
            break;
          }
          available+=lot.qty;
        }
      }
      const taken=fit(item,batch,finish,kind);
      qty+=taken;
      if(taken<batch)break;
    }
    if(qty){
      allocations.push({name:item.name,due,finish,qty,kind,priority,
        reason:finish===due?"":j.reason,status:finish<due?"Early":finish>due?"Late":"On time"});
      j.remaining-=qty;
      undo.length=0;
    }
    if(j.remaining&&blocker&&!j.reason)j.reason=blocker;
  }
  // Fixed orders have first claim on parts. Flag missing inputs without
  // releasing their capacity or moving their completion dates.
  for(const l of [...locks].sort((a,b)=>a.start-b.start)){
    if(!open(l.start))continue; // Started runs have already drawn their parts.
    const fixed=calendar.get(l.center,l.start).blocks.find(b=>b.name===l.shift).runs.find(r=>r.lock===l.id);
    for(const [name,units] of Object.entries(index.get(l.item).parts??{})){
      const child=index.get(name),requested=units*l.qty;
      adjust(ledgerFor(child).gross,l.start,requested);
      const gate={ready:0};
      let reserved;
      if(child.arrivals?.length){
        reserved=!child.tracked&&supply==="planned"&&open(l.start-child.lead)?requested:Math.min(requested,
          ledgerFor(child).lots.reduce((n,lot)=>n+(lot.date<=l.start?lot.qty:0),0));
        provide(child,reserved,l.start,gate);
      }else reserved=fit(child,requested,l.start,"Safety");
      if(gate.ready>fixed.start)conflicts.push({id:l.id,reason:name+" arrives after locked start"});
      if(reserved<requested)conflicts.push({id:l.id,reason:"Short "+(requested-reserved)+" × "+name+" in W"+l.start});
      undo.length=0;
    }
    if(readyAt(index.get(l.item),l.start)>fixed.start)
      conflicts.push({id:l.id,reason:"Subassembly finishes after locked start"});
  }
  // Prefer the latest on-time completion. Only after protecting on-time
  // slots try late work, in the same business order.
  for(const j of jobs){
    for(let w=j.due;open(w)&&j.remaining;w--){
      assign(j,w);
      if(j.kind!=="Parts"&&j.kind!=="Safety"&&!open(w-j.item.lead))break;
    }
    if(!open(j.due))j.reason=currentWeek===1?"Before planning horizon":"Due before current week";
  }
  for(const j of jobs){
    for(let w=Math.max(currentWeek,j.due+1);w<=horizon&&j.remaining;w++)assign(j,w);
    if(j.remaining)allocations.push({name:j.item.name,due:j.due,finish:null,qty:j.remaining,
      kind:j.kind,priority:j.priority,reason:j.reason||"Outside horizon",status:"Unscheduled"});
  }

  // One bounded retry gives less flexible work first access to the bottleneck.
  // Keep the alternative only if no job loses timely or scheduled units.
  if(!retry){
    const missed=new Set(allocations.filter(a=>!a.finish||a.finish>a.due).map(key));
    if(missed.size&&missed.size<jobs.length){
      const alternate=levelPlan(context,missed);
      const delta=new Map();
      for(const [batches,sign] of [[allocations,-1],[alternate.allocations,1]]){
        for(const batch of batches){
          const id=key(batch);
          if(!delta.has(id))delta.set(id,[0,0,0]);
          const diff=delta.get(id);
          if(batch.finish!==null){
            if(batch.finish<=batch.due)diff[0]+=sign*batch.qty;
            diff[1]+=sign*batch.qty;
            diff[2]-=sign*batch.qty*Math.max(0,batch.finish-batch.due);
          }
        }
      }
      const changes=[...delta.values()];
      if(changes.every(([onTime,total,delay])=>onTime>=0&&total>=0&&(total>0||delay>=0))&&
         changes.some(row=>row.some(n=>n>0)))return alternate;
    }
  }
  const rows=[], loads=calendar.loads();
  for(const item of sorted){
    if(!active.has(item.name))continue;
    const {gross,planned,causes}=ledgerFor(item);
    let stock=item.stock??0;
    for(let week=1;week<=horizon;week++){
      const qty=gross[week],inbound=item.receipts?.[week]??0;
      const net=!item.center&&!item.tracked&&supply==="planned"&&open(week-item.lead)
        ?Math.max(0,qty+(item.safety??0)-stock-inbound):planned[week];
      const end=stock+inbound+net-qty,release=week-item.lead;
      if(qty||net||inbound||roots.has(item.name))
        rows.push({name:item.name,make:!!item.center,week,qty,stock,inbound,net,end,release,
          ...!item.center&&{demand:Object.entries(causes[week]??{}).filter(([,n])=>n).map(([v])=>JSON.parse(v))}});
      stock=end;

    }
  }
  return {...baseline,rows,loads,allocations,conflicts,
    originalOverloads:baseline.loads.filter(l=>l.overload||l.minutes>l.limit).length};
}
if(typeof module!=="undefined")module.exports=levelPlan;
