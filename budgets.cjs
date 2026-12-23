// Keeps a desk's purchasing budget the same as the one someone chose from Ledger's shared budgets.
// Nothing here writes to Ledger's folder. If its files can't be used, the desk keeps the last amount.
const path=require("node:path");
const {readSite}=require("./dataroot.cjs");
const {reader}=require("./purchasing.cjs");
const Ops=require("./core/operations.js");
const most=1e9; // The largest amount a desk holds, in hundredths. See num in core/operations.js.
const pick=b=>({id:b.id,account:b.account,name:b.name??"",start:b.period_start,end:b.period_end,amount:b.amount,active:b.status==="active"});

function startBudgets({root,desks,write,every=15000,paused=()=>false}){
  let site=null,read=null,problems={};
  function shared(){
    if(!root)throw Error("Set DESK_DATA_ROOT to the folder Ledger uses first.");
    const now=readSite(root);
    if(!now)throw Error("Add site.json to the shared data folder first.");
    if(now.site!==site?.site)read=reader(path.join(root,"outbox","ledger"),now,"ledger",["budget"]);
    site=now;
    return read().budget;
  }
  function find(budgets,id,data){
    const found=budgets.find(b=>b.id===id),{currency}=Ops.normalize(data.config);
    if(!found)throw Error("Ledger's files do not list "+id+".");
    if(found.currency!==currency)throw Error(id+" is in "+found.currency+", and this desk uses "+currency+".");
    if(found.amount>most)throw Error(id+" is more than a desk can hold.");
    return pick(found);
  }
  const users=()=>desks().filter(r=>r.data.ledgerBudget);
  function refresh(){
    if(paused())return;
    const before=problems;
    problems={};
    for(const row of users())try{
      const next=Ops.change(row.data,{type:"budget",budget:find(shared(),row.data.ledgerBudget.id,row.data)});
      if(next!==row.data)write(row,next);
    }catch(e){
      problems[row.id]=e.message;
      if(before[row.id]!==e.message)console.error("Ledger budget: "+e.message);
    }
  }
  // The action the desk applies. The amount comes from the files, never from the page.
  function action(id,data,budget){
    if(budget==null)return {type:"budget",budget:null};
    const other=users().find(r=>r.id!==id&&r.data.ledgerBudget.id===budget);
    if(other)throw Error("Desk "+other.id+" already uses "+budget+". Two desks would each spend it in full.");
    const found=find(shared(),budget,data);
    if(!found.active)throw Error("Ledger no longer shares "+budget+".");
    return {type:"budget",budget:found};
  }
  function status(){
    const used=users().map(r=>r.data.ledgerBudget.id);
    try{return {budgets:shared().filter(b=>b.status==="active"&&b.amount<=most&&!used.includes(b.id)).map(pick)
      .sort((a,b)=>b.end.localeCompare(a.end)||a.id.localeCompare(b.id)),problems}}
    catch(e){return {budgets:[],problems,error:e.message}}
  }
  refresh();
  const timer=root&&setInterval(refresh,every);
  if(timer)timer.unref();
  return {refresh,action,status,close:()=>{if(timer)clearInterval(timer)}};
}
module.exports={startBudgets};
