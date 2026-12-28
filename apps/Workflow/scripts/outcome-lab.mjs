import {readFileSync,writeFileSync} from 'node:fs';
const bundle=['src/returns.mjs','src/dispatch.mjs','lib/reconcile.mjs','public/backtest.js','public/shortage.js',
  'public/learning.js','scripts/outcome-cases.mjs'].map(path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
writeFileSync(process.argv[2]||'BARTA-Outcome-Lab.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>B.A.R.T.A. | Delivery evidence lab</title><style>
*{box-sizing:border-box}body{margin:auto;background:#0a1724;color:#e7f4ff;font:17px/1.5 system-ui;max-width:1100px;padding:4vw}
small{color:#72e3cb;letter-spacing:.08em}h1{font-size:clamp(29px,5vw,60px);line-height:1.05;margin:20px 0}
h3{margin:6px 0;font-size:24px}.card,header{background:#102639;border:1px solid #26465a;padding:18px;border-radius:14px;margin:8px 0}
.row,.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}
select,input,button{display:block;max-width:100%;width:100%;font:inherit;background:#d6f8ef;color:#132d37;padding:9px;border:0;border-radius:6px}
summary,select,button{cursor:pointer}label,details,.card{min-width:0;overflow-wrap:anywhere}section{margin-top:30px}summary{color:#89efdc}
</style><main><small>B.A.R.T.A. / OFFLINE · FICTIONAL RECORDS ONLY</small><h1>Did the order arrive on time?</h1>
<header><div class="row"><label>Replay scenario<select id="mode"></select></label>
<label>Second batch · units<input type="number" id="qty" min="1" max="9" value="4"></label>
<label>Recovery budget · USD<input type="number" id="budget" min="0" max="1000000" value="250"></label></div>
<p id="note"></p><p>Scenario causes are supplied assumptions. Change the batch size or switch from Customer return to Return reversed. Expand each result to inspect revisions.</p></header>
<section id="report"></section></main><script type="module">${bundle}
const get=id=>document.getElementById(id);
for(const [i,name] of scenarios.entries()) get('mode').add(new Option(name,i));
function update(){
  const mode=+get('mode').value,qty=get('qty'),budget=get('budget'),out=get('report');
  out.replaceChildren();get('note').textContent='';
  if(!qty.value||!budget.value||!qty.checkValidity()||!budget.checkValidity()){out.textContent='Check batch and budget limits.';return;}
  const {history,snapshot,now}=exercise(mode,+qty.value);
  const cost=mode===6?400:180;
  get('note').textContent=[5,6].includes(mode)?'Fictional recovery cost $'+cost+' · budget variance $'+(cost-budget.value)+' · avoided loss unknown.':'No verified cost or causal attribution.';
  try{
    const rows=reconcile(history,snapshot,now);
    learningPanel(out,{rows,checked:new Date(now).toISOString()});
    const q=out.querySelectorAll('select')[3];q.selectedIndex=4;q.onchange();
  }catch(error){out.textContent='ABSTAIN · '+error.message;}
}
document.querySelector('header').oninput=update;update();
</script></html>`);
