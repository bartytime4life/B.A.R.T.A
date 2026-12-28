import {recoveryTrial} from './recovery-trial.mjs';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export async function recoveryLab() {
  const trials=[];
  for(const index of [0,3,11]) trials.push(await recoveryTrial(index));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>B.A.R.T.A. | Recovery desk</title><style>
*{box-sizing:border-box}body{margin:0;background:#071924;color:#f3f7f4;font:16px/1.45 system-ui}
main{max-width:1150px;margin:auto;padding:4vw}header,small,summary,a{color:#89e5d2}header{letter-spacing:.14em;font-weight:700}
h1{font-size:clamp(34px,5vw,64px);letter-spacing:-.05em;margin:.3em 0;line-height:1.1}h2{font-size:22px}
p{max-width:76ch}article,section,details,button,select{min-width:0;overflow-wrap:anywhere;border:1px solid #395460;border-radius:12px;background:#0f2b39;color:inherit;padding:16px}
article,details,section{margin:12px 0}button,select{font:inherit;cursor:pointer;text-align:left;width:100%}
summary{cursor:pointer}button:focus-visible,button:hover,select:focus-visible{outline:2px solid #f4cf75}
button[aria-pressed=true],#repair{background:#8de8cf;color:#062330;font-weight:700}
.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr))}
strong{display:block;font-size:1.35rem}section{border-left:5px solid #f6bb63}section.ok{border-color:#8de8cf}
pre{overflow-wrap:anywhere;white-space:pre-wrap;font-size:13px}label{display:block;margin:16px 0}#repair{width:auto;max-width:100%}
</style><main>
<header>B.A.R.T.A. / 08B &nbsp; · &nbsp; OFFLINE RECOVERY DESK</header>
<h1>Did the order survive?</h1>
<p>Four fictional bikes, one production run and five reviews. Replay recorded SQLite exercises. Changing the controls only navigates this file. No business systems are connected.</p>
<label>Restart Workflow after<select id="point"><option value="0">Reservation approved</option><option value="1" selected>First production count</option><option value="2">Finished goods received</option></select></label>
<div class="grid" id="stock"></div>
<p id="restart"></p>
<h2>Where did delivery stop?</h2>
<nav class="grid" aria-label="Recovery scenario"></nav>
<section aria-live="polite"><strong id="title"></strong><p id="reason"></p><button id="repair"></button></section>
<div class="grid" id="money"></div>
<h2>Follow the evidence</h2>
<p>DS-2002 · RUN-17 · SH-8002 · INV-1. The Operations receipt acknowledges a review. It does not establish customer acceptance or authorize financial activity.</p>
<div id="events"></div>
<details><summary>Restore evidence and timing</summary><p id="restore"></p><pre id="raw"></pre><a id="save">Save this exercise as JSON</a></details>
<details><summary>Evidence limits</summary><p>Each trial closes and reopens the local board after one committed command, then resubmits the identical key. The original run uses synthetic training, lot and publisher records. The receiver is a separate Operations SQLite store in the same process. The outage and lost response are injected in code. The backup comparison covers two quiescent databases, with unchanged input fixtures. Times cover local operations without outage delay. No physical stock, full fleet restore or external payment processing is represented.</p></details>
</main><script type="module">
const data=${JSON.stringify(trials).replaceAll('<','\\u003c')};
const by=id=>document.getElementById(id),cash=n=>n==null?'Held':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
function el(p,tag,text){const n=document.createElement(tag);n.textContent=text;p.append(n);return n}
function tiles(id,values){const p=by(id);p.replaceChildren();for(const [key,value] of values){const a=el(p,'article','');el(a,'small',key);el(a,'strong',value)}}
let step=2,done=false,url;
const names=['Deposit','Receiver offline','Lost reply','Payment reversal','Replacement','Older backup'];
const buttons=names.map((x,i)=>{const b=el(document.querySelector('nav'),'button',x);b.onclick=()=>{step=i;done=false;render()};return b});
function render(){
 const t=data[+by('point').value],r=t.inventory,f=t.frames[Math.min(step,4)],m=f.ack.totals;
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===step)));
 tiles('stock',[['Opening kits',r.opening],['Initial reservation',r.reserved],['Consumed',r.used],['Remaining',r.remaining],['Finished bikes',r.finished],['Scrap units',r.scrap]]);
 by('restart').textContent='Command '+t.recovery.version+' · '+t.recovery.action+' · restart and identical retry '+t.recovery.ms.toFixed(2)+' ms · unchanged production checksum.';
 const stale=step===5,held=(stale||f.interruption)&&!done;
 by('title').textContent=held?(stale?t.stale:f.interruption):(stale?'Matched copies verified':'Review '+(step+1)+' acknowledged');
 by('title').parentElement.className=held?'':'ok';
 by('reason').textContent=held?[
 '', 'Workflow saved the attempt. Operations was unavailable. Only the same evidence may be retried.',
 'Operations committed the review before the response was lost. Read the existing receipt without applying another effect.',
 '','','Workflow and Operations disagree. Stop. Compare both matched backup copies before resuming.'
 ][step]:stale?'Both copied databases passed integrity checks. Restored order history, delivery events and production agree. The older copy remains isolated.':
 'One receiver row for this review. '+(m.issues?m.issues+' business checks still require review.':'Booked amounts reconcile within the supplied job evidence.');
 by('repair').hidden=!stale&&!f.interruption;
 by('repair').textContent=done?'Show interruption':stale?'Compare matched copies':step===2?'Recover existing receipt':'Replay approved retry';
 tiles('money',[['Paid',cash(m.paid)],['Balance',cash(m.balance)],['Booked result',cash(m.booked)],['Receiver evidence',held?'Check required':'Acknowledged']]);
 const events=by('events');events.replaceChildren();
 for(const e of t.events.filter(e=>e.review===f.ack.sequence)){
   if(held&&!stale&&(e.action==='acknowledged'||(step===1&&e.action==='attempt'&&events.children.length>1))) continue;
   const d=el(events,'details','');el(d,'summary',e.sequence+' · '+e.action+' · '+e.actor);el(d,'pre',JSON.stringify(e,null,2));
 }
 by('restore').textContent='Copy '+t.backupMs.toFixed(2)+' ms · reopen and verify '+t.restoreMs.toFixed(2)+' ms · mismatched pair: '+t.stale;
 const raw=JSON.stringify(t,null,2);by('raw').textContent=raw;
 if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));by('save').href=url;by('save').download='DS-2002-'+t.recovery.action+'.json';
}
by('point').onchange=()=>{done=false;render()};by('repair').onclick=()=>{done=!done;render()};render();
</script></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2]||'Recovery-Desk.html',await recoveryLab(),{flag:'wx'});
