import {calculate,validate,exportActions} from './planning.mjs';
const $=id=>document.getElementById(id);
const number=new Intl.NumberFormat('en-US');
const demo=async()=>{const r=await fetch('/demo.json');if(!r.ok)throw Error('Demo unavailable');return validate(await r.json());};
let plan,result;
const decisions=new Map();
const decisionKey=a=>JSON.stringify([$('uplift').value,$('delay').value,a.id,a.date,a.proposed]);
function buyerDecision(a){
  const key=decisionKey(a), s=node('select');
  s.setAttribute('aria-label','Decision for '+a.name+' due '+a.date);
  for(const value of ['Open','Expedite','Resequence','Confirm inbound','Plan PO','Accept buffer risk']){
    const option=node('option',value);option.value=value;s.append(option);
  }
  s.value=decisions.get(key)??'Open';
  s.addEventListener('change',()=>decisions.set(key,s.value));
  return s;
}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function table(target,heads,rows,label){
  let wrap=node('div',undefined,'scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',label);
  const t=node('table'),hr=t.createTHead().insertRow();
  for(const h of heads){let th=node('th',h);th.scope='col';hr.append(th);}
  const body=t.createTBody();
  for(const row of rows){const tr=body.insertRow();row.forEach((v,i)=>{const td=node(i?'td':'th');if(!i)td.scope='row';td.append(v instanceof Node?v:document.createTextNode(String(v)));tr.append(td);});}
  wrap.append(t);$(target).replaceChildren(wrap);
}
function render(){
  result=calculate(plan,{uplift:+$('uplift').value,delay:+$('delay').value});
  const {weeks,actions,materials,products}=result;
  const atRisk=materials.filter(m=>m.buckets.some(b=>b.baseline<0)).length;
  const first=weeks.find((_,i)=>materials.some(m=>m.buckets[i].baseline<0))??'None';
  $('metrics').replaceChildren(...[[atRisk,'Materials with projected stockouts'],[first,'First projected shortage week'],[actions.filter(a=>a.pastDue).length,'Actions inside supplier lead time']].map(([v,k])=>{const d=node('div',undefined,'metric');d.append(node('strong',v),node('span',k));return d;}));
  if(actions.length)table('actions',['Material','Need week','Release by','Short','Proposed','Suggested action','Buyer decision'],actions.map(a=>{
    const m=node('span',a.name);m.append(node('small',a.supplier,'dim'));
    return [m,a.date,node('span',a.release,a.pastDue?'risk':''),number.format(a.short),number.format(a.proposed),a.action,buyerDecision(a)];
  }),'Buyer action queue');else $('actions').replaceChildren(node('p','No shortages or safety-stock replenishments in this scenario.'));
  table('outlook',['Material',...weeks],materials.map(m=>[m.name,...m.buckets.map(b=>{
    const s=node('span',number.format(b.baseline),b.baseline<0?'risk':'');
    s.append(node('small','Need '+number.format(b.demand)+' · Due '+number.format(b.receipt),'dim'));return s;
  })]),'Material outlook by week');
  table('drivers',['Product',...weeks],products.map(p=>[p.name,...p.build.map((b,i)=>{
    const s=node('span',number.format(b));s.append(node('small','Forecast '+p.forecast[i]+' · Firm '+p.orders[i],'dim'));return s;
  })]),'Production demand by week');
}
async function reset(){try{plan=await demo();decisions.clear();$('uplift').value='0';$('delay').value='0';$('file').value='';$('badge').textContent='SYNTHETIC TRAINING DATA';render();$('status').textContent=plan.title;}catch(e){$('status').textContent=e.message;}}
$('reset').addEventListener('click',reset);
for(const id of ['uplift','delay'])$(id).addEventListener('change',()=>{if(plan)render();});
$('file').addEventListener('change',async()=>{const f=$('file').files[0];if(!f)return;
  try{
    if(f.size>256*1024)throw Error('Choose a JSON file under 256 KiB');
    const next=validate(JSON.parse(await f.text()));plan=next;decisions.clear();$('badge').textContent='LOCAL IMPORT';$('status').textContent=plan.title;render();
  }catch(e){$('status').textContent='Plan not loaded: '+e.message;}
});
$('download').addEventListener('click',()=>{if(!result)return;const url=URL.createObjectURL(new Blob([exportActions(result.actions.map(a=>({...a,decision:decisions.get(decisionKey(a))??'Open'})))],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download='buyer-actions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
await reset();
