import {trial} from './order-trial.mjs';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export async function orderLab() {
  const t=trial();
  const steps=['Deposit received','Balance paid','Delivery recorded','Payment reversed','Replacement received'];
  let history;
  try {
    for(let i=0;i<steps.length;i++) {
      if(i===1) t.settle();
      if(i===2) t.deliver();
      if(i===3) {t.invoice.payments[1].reversal=8;t.file.openAR=100000;}
      if(i===4) {t.invoice.payments.push({id:'P-3-1',cents:100000,reversal:null});t.file.openAR=0;}
      await t.commit();
      const {token}=t.journal();
      history=t.journal('record',token).history;
    }
    assert.deepEqual(history.map(r=>r.balance),[100000,0,0,100000,0]);
    assert.deepEqual(history.map(r=>r.bookedProfit),[null,null,70000,null,70000]);
  } finally {t.db.close();}
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. · Order evidence lab</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#081b24;color:#f3f1e9;font:16px/1.48 system-ui}main{max-width:1060px;margin:auto;padding:5vw 4vw}h1{font-size:clamp(30px,5vw,58px);letter-spacing:-.04em;line-height:1.1;margin:18px 0}h2{font-size:22px}
small,summary,header{color:#82e2cf}header{font-weight:bold;letter-spacing:.12em}p{max-width:75ch}nav,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(156px,100%),1fr));gap:9px;margin:16px 0}
button,article,details,section{border:1px solid #335561;background:#102e3a;color:inherit;border-radius:12px;padding:15px;overflow-wrap:anywhere;min-width:0}button{font:inherit;text-align:left;cursor:pointer}button[aria-pressed=true]{background:#8debd1;color:#092832;font-weight:700}button:hover,button:focus-visible{outline:2px solid #fff}strong{display:block;font-size:1.45rem}summary{cursor:pointer}details{margin-top:9px}pre{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#9fe3ee}section{border-left:5px solid #efbc6d}section.ok{border-color:#82e2cf}
</style><main><header>B.A.R.T.A. / 08A &nbsp; · &nbsp; OFFLINE LAB</header>
<h1>When does a paid order clear review?</h1>
<p>Four fictional bikes · Demand DS-2002 · Run RUN-17. Replay five captured Workflow reviews. Select a step to see how delivery evidence and a reversed payment affect the result.</p>
<nav aria-label="Review stage"></nav>
<div aria-live="polite"><div class="grid" id="numbers"></div><section id="verdict"></section></div>
<h2>Follow the order</h2><div id="links"></div>
<details><summary>Review receipt and source revisions</summary><pre id="proof"></pre><a id="download">Save this review as JSON</a></details>
<details><summary>What was measured?</summary><p>These are recorded results from the Workflow production register, staged JSON upload, mapping approval, job reconciliation and SQLite journal. Publisher inputs, invoice, payments, booked costs and shipment changes are synthetic. Shipping delivery does not independently establish customer acceptance. Booked result excludes unknown expenses and is not certified net profit. No live data or transactions.</p></details>
</main><script>
const rows=${JSON.stringify(history).replaceAll('<','\\u003c')},steps=${JSON.stringify(steps)};
const by=id=>document.getElementById(id),money=n=>n==null?'Held':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
function add(parent,tag,label){const el=document.createElement(tag);el.textContent=label;parent.append(el);return el;}
let url;
const buttons=steps.map((s,i)=>{const b=add(document.querySelector('nav'),'button',(i+1)+' · '+s);b.onclick=()=>show(i);return b;});
function show(i){
 const r=rows[i];buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
 for(const id of ['numbers','links','verdict']) by(id).replaceChildren();
 for(const [label,n] of [['Invoiced',r.face],['Collected',r.paid-r.refunded],['Outstanding',r.balance],['Booked costs',r.job.cost],['Booked result',r.bookedProfit]]){
  const a=add(by('numbers'),'article','');add(a,'small',label);add(a,'strong',money(n));
 }
 by('verdict').className=r.issues.length?'':'ok';
 add(by('verdict'),'strong',r.state);
 add(by('verdict'),'p',r.issues.join(' · ')||'The recorded sale, run, shipment, receipts and job postings agree for this review.');
 for(const [name,keys] of [['Sales and demand',[r.sale,r.demand]],['Materials and purchasing',[...r.materials,...r.purchases,...r.receipts]],['Production',r.production.map(p=>p.id)],['Shipping',r.shipments],['Ledger',r.invoices.map(x=>x.invoice)]]){
  const d=add(by('links'),'details','');add(d,'summary',name+' · '+keys.join(' / '));
  for(const e of r.refs.filter(x=>keys.includes(x.id)))add(d,'p',e.id+' v'+e.rev+' · '+e.status+' · '+e.at);
  if(name==='Production')for(const p of r.production)add(d,'p',p.good+' units · '+p.state+' · job '+p.job);
  if(name==='Ledger')for(const x of r.invoices)for(const p of x.payments)add(d,'p',p.id+' · '+money(p.cents)+(p.reversal?' · reversed by entry '+p.reversal:' · applied'));
 }
 const json=JSON.stringify(r,null,2);by('proof').textContent=json;
 if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([json],{type:'application/json'}));by('download').href=url;by('download').download='DS-2002-review-'+r.sequence+'.json';
}
show(0);
</script></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) writeFileSync(process.argv[2]||'Order-Lab.html',await orderLab(),{flag:'wx'});
