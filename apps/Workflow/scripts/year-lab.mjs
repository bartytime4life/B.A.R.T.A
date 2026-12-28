import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function yearLab(){
  const code=['src/returns.mjs','src/dispatch.mjs','lib/reconcile.mjs','scripts/year-model.mjs','scripts/year-ui.js']
    .map(p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>B.A.R.T.A. | Manufacturing year</title><style>
*{box-sizing:border-box}body{background:#091b27;color:#eff6ff;font:16px/1.5 system-ui;margin:0 auto;padding:4vw;max-width:1260px}
small,summary,output{color:#8ce5d1}h1{font-size:clamp(30px,5vw,60px);letter-spacing:-.045em;margin:8px 0}h2{margin:8px 0}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr))}
section,details,.tile{background:#112c3c;padding:16px;border:1px solid #2a4857;border-radius:12px;margin:12px 0;overflow-wrap:anywhere}
.tile{background:#17394b;margin:0}b{display:block;font-size:1.35rem}
input,button,select{font:inherit;padding:9px;width:100%;min-width:0;border:0;color:#0c2838;background:#e2eff4;border-radius:6px}
button{background:#8ce5d1;font-weight:650}button,summary,select{cursor:pointer}label{min-width:0}input[type=range]{accent-color:#8ce5d1}
#chart{height:112px;display:flex;gap:2px;align-items:end}#chart i{background:#f5ac73;flex:1;border-radius:3px 3px 0 0}
</style><main><small>B.A.R.T.A. / MANUFACTURING · FICTIONAL · OFFLINE</small><h1>A year on the factory floor</h1>
<p>Explore final outcomes for orders due in 2026. Compare your scenario with the same orders under standard conditions. No real business data or live connections.</p>
<section><form id="params" class="grid"></form></section>
<label>Include deadlines through day <output id="day">365</output><input type="range" min="1" max="365" value="365" id="cut"></label>
<div class="grid"><button id="play">Replay year</button><button id="reset">Reset</button><select id="filter" aria-label="Review filter"><option>Review holds</option><option>Late orders</option><option>All orders</option></select></div>
<section id="stats" class="grid"></section><section><h2>Late units by week</h2><div id="chart"></div><p id="comparison"></p></section>
<section><h2>Ask BARTA · What needs review?</h2><div id="answer"></div></section>
<details><summary>Model assumptions and evidence limits</summary>
<p>The Workflow reconciler processes generated Desk orders, shipment revisions, delivery confirmations and returns. Each order has 5–40 units. Supplier delays affect a quarter of units, outages half, and the selected facility closes for days 181–210. Returns hold the whole order. The time slider groups final outcomes by due date, including later corrections.</p>
<p>Illustrative USD per unit · 125 revenue, 85 cost including 10 energy before increase, 14 per late unit and 250 per outage per order. About 90% pay. Held orders are excluded from financial totals. The comparison uses the same seed with 12% delays, 4% outages, 3% returns, 10% energy increase and no closure. The fictional warning forecasts a quarter late for suppliers 1–15. No ledger postings, stock consumption, staffing simulation or causal savings are inferred.</p></details>
</main><script type="module">${code}</script></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2]||'BARTA-Year-Lab.html',yearLab());
