const el=id=>document.getElementById(id);
el("model").value=`{
  "capacity": {"Assembly": 12000},
  "items": [
    {"name":"Bicycle", "lead":1, "center":"Assembly", "minutes":12,
     "parts":{"Wheel":2,"Frame":1,"Pedal":2,"Chain":1}},
    {"name":"Wheel", "lead":2, "stock":0, "safety":0, "receipts":{"2":0}},
    {"name":"Frame", "lead":1},
    {"name":"Pedal", "lead":1},
    {"name":"Chain", "lead":1}
  ]
}`;
function add(parent,tag,value=""){
  const child=document.createElement(tag);
  child.textContent=typeof value==="number"?value.toLocaleString("en-US"):value;
  parent.append(child);
  return child;
}
function table(parent,headers,rows){
  const t=add(add(parent,"div"),"table");
  t.parentNode.className="scroll";
  const head=add(add(t,"thead"),"tr");
  headers.forEach(h=>add(head,"th",h));
  const body=add(t,"tbody");
  for(const row of rows){
    const tr=add(body,"tr");
    for(const value of row){
      const cell=add(tr,"td");
      if(typeof value==="object") cell.append(value);
      else {
        cell.textContent=typeof value==="number"?value.toLocaleString("en-US"):value;
        if(String(value).includes("before W1")||String(value).includes("over")) cell.className="late";
      }
    }
  }
}
let products=[],current=0,weeks,series;
function setupInputs(length){
  weeks=Array.from({length},(_,i)=>"W"+(i+1));
  el("inputs").replaceChildren();
  el("horizon").value=length;
  series=["Forecast","Confirmed orders"].map(label=>[label,...weeks.map(w=>{
  const input=document.createElement("input");
  input.type="number";input.min=0;input.setAttribute("aria-label",label+" "+w);
  return input;
})]);
table(el("inputs"),["Units",...weeks],series);
}
function readInputs(){
  const [forecast,orders]=series.map(row=>row.slice(1).map(i=>i.valueAsNumber));
  return {forecast,orders,strategy:el("strategy").value,approved:el("approved").checked,priority:el("priority").valueAsNumber};
}
function display(p){
  el("priority").value=p.priority??50;
  el("strategy").value=p.strategy;
  el("approved").checked=p.approved;
  series.forEach((row,i)=>row.slice(1).forEach((box,j)=>box.value=[p.forecast,p.orders][i][j]??0));
  render();
}
const date=w=>w>0?"W"+w:(1-w)+" wk before W1";
function section(title,description){
  const card=add(el("output"),"article");
  add(card,"h2",title);add(card,"p",description);
  return card;
}
function render(){
  const out=el("output"), status=el("status"), strategy=el("strategy").value;
  el("gate").hidden=strategy!=="ETO";
  el("policy").textContent={
    MTS:"Each week uses the greater of forecast and confirmed orders to avoid double counting.",
    MTO:"Only confirmed orders drive finished demand.",
    ATO:"Only confirmed orders drive assembly. Parts cover the greater of forecast and planned assembly.",
    ETO:"Confirmed orders stay on hold until engineering approves the design."
  }[strategy];
  out.replaceChildren();
  status.className="warn";
  try{
    const model=JSON.parse(el("model").value);
    const edits=readInputs();
    if(products.length)Object.assign(products[current],edits);
    const policy={rule:el("rule").value,supply:el("supply").value};
    const {hold,schedules,rows,loads,allocations,originalOverloads,conflicts=[]}=plan({...model,policy,horizon:weeks.length,products:products.length?products:[{...edits,name:model.items[0].name}]});
    if(hold){status.textContent="Engineering approval pending. Work and purchasing proposals are on hold.";return}
    const {name,demand}=schedules[current];
    const root=model.items.find(i=>i.name===name), builds=rows.filter(r=>r.name===name);
    const actions=rows.filter(r=>r.net).sort((a,b)=>a.release-b.release);
    const now=model.currentWeek??1;
    const late=actions.filter(r=>r.release<now).length, over=loads.filter(l=>l.overload||l.minutes>l.limit).length;
    status.textContent=late||over?late+" releases before Week "+now+" · "+over+" overloaded work-center weeks. Review supply and capacity before committing.":"No early releases or capacity overloads in this scenario.";
    if(!late&&!over) status.className="";
    if(allocations){
      const count=status=>allocations.filter(a=>a.status===status).length;
      status.textContent=originalOverloads+" overloaded center-weeks before scheduling · "+
        count("Early")+" batches moved earlier · "+count("Late")+" late · "+count("Unscheduled")+" unscheduled";
      if(count("Late")||count("Unscheduled"))status.className="warn";
    }
    const held=schedules.filter(p=>p.hold);
    for(const issue of conflicts){
      status.className="warn";status.textContent+=" · Locked "+issue.id+" — "+issue.reason;
    }
    if(held.length){status.className="warn";status.textContent+=" On hold · "+held.map(p=>p.name).join(", ")}
    const total=builds.reduce((n,r)=>n+r.net,0);
    const summary=section("02   Sales & operations planning · "+root.name,
      "Demand of "+demand.reduce((a,b)=>a+b,0).toLocaleString()+" units · "+total.toLocaleString()+" planned completions at "+root.center+". Check shift loads below.");
    table(summary,["Finished units",...weeks],[["Demand",...demand],["Planned completions",...weeks.map((_,i)=>builds[i]?.net??0)]]);
    const mps=section("03   Master production schedule","Demand stays in the requested week. Negative closing balances show backlog. Start dates include production lead time.");
    if(builds.length) table(mps,["Week","Demand","Opening","Inbound","Build","Start","Closing"],builds.map(r=>[date(r.week),r.qty,r.stock,r.inbound,r.net,r.net?date(r.release):"—",r.end]));
    else add(mps,"p",schedules[current].hold?"Awaiting engineering approval.":"No confirmed demand.");
    if(model.locks?.length){
      add(mps,"h3","Locked orders included in builds");
      table(mps,["Order","Item","Units","Center","Start","Shift","Finish"],model.locks.map(l=>[l.id,l.item,l.qty,l.center,date(l.start),l.shift,date(l.finish)]));
    }
    if(allocations?.length){
      add(mps,"h3","Batch timing across products");
      table(mps,["Item","Type","Units","Due","Completion","Status","Constraint"],allocations.map(a=>[
        a.name,a.kind,a.qty,date(a.due),a.finish?date(a.finish):"—",a.status,a.reason||"—"]));
    }
    const mrp=section("04   Material requirements & releases","Combined proposals for all products. Components are needed when their parent starts. Unscheduled quantities have no releases. Proposed purchases still require approval.");
    if(actions.length) table(mrp,["Release","Action","Item","Quantity","Needed"],actions.map(r=>[date(r.release),r.make?"Work order":"Purchase order",r.name,r.net,date(r.week)]));
    else add(mrp,"p","No releases required.");
    const detail=add(mrp,"details");
    add(detail,"summary","Inventory calculations by component");
    table(detail,["Item","Needed","Gross","Opening","Inbound","Safety","Net","Closing"],rows.filter(r=>!schedules.some(p=>p.name===r.name)).map(r=>[r.name,date(r.week),r.qty,r.stock,r.inbound,model.items.find(i=>i.name===r.name).safety??0,r.net,r.end]));
    const crp=section("05   Capacity requirements","All processing minutes are charged to the start week. Capacity is shared by all products at each center.");
    if(loads.length){
      table(crp,["Work center","Start","Item minutes","Setup + switch","OT used","Required min","Available min","Balance"],loads.map(l=>{
        const excess=l.overload??Math.max(0,l.minutes-l.limit);
        return [l.center,date(l.week),l.contributions.map(v=>v.name+" · "+v.minutes).join(", "),(l.setup??0)+(l.change??0),l.overtime??0,l.minutes,l.limit,excess?excess+" over":(l.limit-l.minutes)+" free"];
      }));
      const breakdown=add(crp,"details");
      add(breakdown,"summary","Shift utilization");
      table(breakdown,["Week","Center","Shift","Item","Units","Start","Processing start","End","Order"],loads.flatMap(l=>
        (l.shifts??[]).flatMap(s=>s.runs.map(r=>[l.week,l.center,s.name,r.name,r.qty,...(r.times??[r.start,r.processingStart,r.end].map(clockLabel)),r.lock??"—"]))));
      table(breakdown,["Center","Week","Shift","Regular","Downtime","OT used","Load","Limit"],loads.flatMap(l=>
        (l.shifts??[]).map(s=>[l.center,date(l.week),s.name,s.regular,s.downtime,s.overtimeUsed,s.used,s.limit])));
    }
    else add(crp,"p","No work-center load.");
  }catch(e){out.replaceChildren();status.textContent="Check planning inputs. "+e.message}
}
function preset(values){
  series.forEach(row=>row.slice(1).forEach((input,i)=>input.value=values[i]));
  render();
}
el("priority").value=50;
setupInputs(4);
document.oninput=e=>{if(e?.target!==el("product")&&e?.target!==el("horizon"))render()};
el("resize").onclick=()=>{
  const length=el("horizon").valueAsNumber;
  if(!Number.isInteger(length)||length<1||length>520){el("status").textContent="Choose 1–520 weeks.";return}
  const edits=readInputs();
  setupInputs(length);display(edits);
  el("steady").hidden=el("single").hidden=length!==4;
};
el("steady").onclick=()=>preset([1000,1000,1000,1000]);
el("single").onclick=()=>preset([0,0,0,1000]);
el("steady").onclick();
if(typeof location!=="undefined" && location.hash==="#desk"){
  const saved=sessionStorage.getItem("deskPlan");
  if(!saved && globalThis.suiteDrafts){
    const id=localStorage.getItem("deskId");
    if(id)fetch("/api/desks").then(r=>r.ok?r.json():[]).then(list=>{
      const record=list.find(r=>r.id===id);
      if(record){
        sessionStorage.setItem("deskPlan",JSON.stringify({...Ops.analyze(record.data).input,
          name:record.data.config.name,deskId:id,version:record.version}));
        location.reload();
      }
    }).catch(()=>{});
  }
  if(saved){
    const initial=JSON.parse(saved);
    function showDesk(snapshot){
    const {name,items,capacity}=snapshot;
    products=snapshot.products??[{...snapshot,name:items[0].name}];
    el("rule").value=snapshot.policy?.rule??"due";
    el("supply").value=snapshot.policy?.supply??"planned";
    current=Math.max(0,products.findIndex(p=>p.name===snapshot.selected));
    setupInputs(products[0].forecast.length);
    el("scenario").textContent=name+" · Snapshot of "+weeks.length+" weeks, planned from Week "+(snapshot.currentWeek??1)+". Demand and builds follow the selected product. Materials and capacity include all products.";
    el("model").value=JSON.stringify({items,capacity,calendars:snapshot.calendars,locks:snapshot.locks,timeZone:snapshot.timeZone,weekStart:snapshot.weekStart,currentWeek:snapshot.currentWeek},null,2);
    el("steady").hidden=el("single").hidden=el("range").hidden=el("resize").hidden=true;
    el("product").replaceChildren();
    products.forEach((p,i)=>el("product").add(new Option(p.name,String(i))));
    el("product").hidden=false;
    el("product").value=String(current);
    el("product").onchange=()=>{current=Number(el("product").value);display(products[current])};
    display(products[current]);
    }
    showDesk(initial);
    if(globalThis.suiteDrafts) fetch("/api/session").then(r=>r.json()).then(s=>{
      if(!s.required||s.user)planDrafts(s.user?.id??"local",initial.deskId,initial.version);
    }).catch(()=>{});
    if(initial.deskId&&location.protocol==="http:"){
      let edited=false,version=initial.version;
      document.addEventListener("input",e=>{if(e.target!==el("product"))edited=true});
      const stream=new EventSource("/api/events");
      stream.onmessage=async()=>{
        try{
          const response=await fetch("/api/desks");
          if(!response.ok)throw Error();
          const latest=(await response.json()).find(r=>r.id===initial.deskId);
          if(!latest||latest.version<=version)return;
          const next={...Ops.analyze(latest.data).input,name:latest.data.config.name,deskId:latest.id,version:latest.version,selected:products[current].name};
          version=latest.version;
          sessionStorage.setItem("deskPlan",JSON.stringify(next));
          if(edited)el("scenario").textContent="New operational data available. Your simulation is unchanged. Reload to use the latest schedule.";
          else showDesk(next);
        }catch{el("scenario").textContent="Could not refresh the plan. Reopen from Operations to retry."}
      };
    }
  }else el("scenario").textContent="Snapshot unavailable. Showing example data. Reopen from Operations.";
}

function planDrafts(owner,id,version){
  globalThis.suiteDrafts?.start(["Planner",owner,id],{
    active:()=>true, root:()=>document.body,
    context:()=>({length:weeks.length,current,version}),
    open(d){
      if(version!==d.version||!Number.isInteger(d.length)||d.length<1||d.length>520)return false;
      if(weeks.length!==d.length)setupInputs(d.length);
      current=d.current;return true;
    },
    after:render
  });
}
if(globalThis.suiteDrafts&&location.hash!=="#desk")planDrafts("local","example",0);
