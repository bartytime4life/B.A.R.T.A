// Counts what Shipping & Receiving sends as fulfilled, asks about what customers send back, and lists Ledger's customers for new sales.
// Only the desk that shares its sales takes part, because shipments name its DS- numbers.
// Nothing here writes to the other apps' folders.
const path=require("node:path");
const {readSite}=require("./dataroot.cjs");
const {reader}=require("./purchasing.cjs");
const Ops=require("./core/operations.js");
const left=v=>["shipped","delivered"].includes(v.status);

function startShipping({root,desk,write,every=15000,paused=()=>false,onReviewChange=()=>{}}){
  let site=null,readers={},shipments=[],returns=[],customers=[],problems=[],waiting=[];
  // Keeps the last good records of an app whose files are refused. An app that is not used is no problem.
  function read(name,last,pick){
    try{return pick(readers[name]())}
    catch(e){
      if(!e.absent)problems.push((name==="ledger"?"Ledger":"Shipping & Receiving")+" · "+e.message);
      return last;
    }
  }
  const returning=v=>({type:"return",arrival:{id:v.id,status:v.status,shipment:v.shipment,lines:v.lines}});
  function refresh(){
    if(paused())return;
    const before=problems.join(),prior=JSON.stringify(waiting);
    problems=[];waiting=[];
    try{
      const row=root&&desk(),now=row&&readSite(root);
      if(!now)return;
      if(now.site!==site?.site)readers=Object.fromEntries(["shipping","ledger"].map(n=>[n,reader(path.join(root,"outbox",n),now,n)]));
      site=now;
      customers=read("ledger",customers,r=>r.customer);
      [shipments,returns]=read("shipping",[shipments,returns],r=>[r.shipment,r.arrival.filter(v=>v.kind==="customer_return")]);
      // Whether a return is refunded or still owed is a person's choice. Only a cancelled one is undone here.
      for(const arrival of returns.sort((a,b)=>a.id.localeCompare(b.id))){
        const current=desk(),known=!!current.data.returns?.some(r=>r.id===arrival.id),cancelled=arrival.status==="cancelled";
        if(known!==cancelled)continue;
        const wait=reason=>waiting.push({id:arrival.id,kind:"return",shipment:arrival.shipment,cancelled,date:arrival.arrived_date,reason,
          lines:arrival.lines.map(l=>({signal:l.demand_signal,item:l.item,qty:l.qty,damaged:l.damaged_qty,line:l.po_line}))});
        if(!cancelled){wait("Say whether the customer is refunded or still owed these units.");continue}
        const action=returning(arrival);
        let next;
        try{next=Ops.change(current.data,action)}
        catch(e){wait(e.message);continue}
        if(next!==current.data)write(current,action,next);
      }
      // Cancelled ones first, so their units are free again.
      for(const shipment of shipments.filter(v=>v.kind==="sale").sort((a,b)=>left(a)-left(b)||a.id.localeCompare(b.id))){
        if(!left(shipment)&&shipment.status!=="cancelled")continue;
        const current=desk();
        const known=current.data.shipments?.find(s=>s.id===shipment.id);
        if(left(shipment)?known&&!known.lines.some(Ops.unverifiedShipmentLine):!known)continue;
        const action={type:"shipment",automatic:true,shipment:{id:shipment.id,status:shipment.status,lines:shipment.lines}};
        let next;
        try{next=Ops.change(current.data,action)}
        catch(e){
          const cancelled=shipment.status==="cancelled";
          const pending=cancelled&&current.data.returns?.some(r=>r.shipment===shipment.id&&r.lines.some(l=>l.qty));
          waiting.push({id:shipment.id,date:shipment.shipped_date,reason:e.message,cancelled,review:cancelled&&!pending,
            lines:shipment.lines.map(l=>({signal:l.demand_signal,item:l.item,qty:l.qty}))});
          continue;
        }
        if(next!==current.data)write(current,action,next);
      }
    }catch(e){problems.push(e.message)}
    finally{
      if(problems.length&&problems.join()!==before)console.error("Shipping: "+problems.join(" "));
      // A new review can arrive without changing stock or the desk revision.
      if(problems.join()!==before||JSON.stringify(waiting)!==prior)onReviewChange();
    }
  }
  // What a person settles by hand. Its contents come from the files, never from the page.
  function returned(id,{arrival,refund,location,recorded}){
    const found=returns.find(v=>v.id===arrival);
    if(!found||desk()?.id!==id)throw Error("That return is no longer waiting. Refresh and retry.");
    const source=shipments.find(v=>v.id===found.shipment&&v.kind==="sale");
    if(found.status==="recorded"&&(!source||!left(source)))throw Error("Check the original shipment before counting this return.");
    return {...returning(found),original:source?.lines,refund,location,recorded:recorded===true};
  }
  function action(id,{shipment,location,recorded,cancelled}){
    const correction=cancelled===true&&recorded===true&&waiting.some(v=>v.id===shipment&&v.review);
    const found=shipments.find(v=>v.id===shipment&&v.kind==="sale"&&(correction?v.status==="cancelled":!cancelled&&left(v)));
    if(!found||desk()?.id!==id)throw Error("That shipment is no longer waiting. Refresh and retry.");
    return {type:"shipment",shipment:{id:found.id,status:found.status,lines:found.lines},location,recorded:recorded===true};
  }
  const status=()=>({desk:desk()?.id??null,problems,waiting,
    customers:customers.filter(c=>c.status==="active").map(({id,name,address})=>({id,name,address})).sort((a,b)=>a.name.localeCompare(b.name))});
  refresh();
  const timer=root&&setInterval(refresh,every);
  if(timer)timer.unref();
  return {refresh,action,returned,status,close:()=>{if(timer)clearInterval(timer)}};
}
module.exports={startShipping};
