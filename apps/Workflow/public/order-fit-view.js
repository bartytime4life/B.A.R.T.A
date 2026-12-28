import {compareFit,fitFields,fitDefaults,replayFit,fitReceipt,stressFit} from './order-fit.js';
import {twinAt} from './twin.js';

const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const usd=n=>n==null?'—':dollar.format(n/100);
const when=m=>m==null?'—':'D'+(1+Math.floor((m+480)/1440))+' '+new Date((m+480)*60000).toISOString().slice(11,16);
function capacityChart(s,plan,deadline) {
  const tracks=s.machines.map((m,i)=>{
    const y=i*36+10;
    const block=(from,to,color,label)=>
      `<rect x="${88+from/5}" y="${y}" width="${(to-from)/5}" height="22" fill="${color}"><title>${label} · ${when(from)} to ${when(to)}</title></rect>`;
    const steps=plan.jobs.flatMap(j=>j.steps.filter(t=>t.machine===m.id)
      .map(t=>block(t.start,t.end,j.order==='Offer'?'#0c7968':'#3655a0',j.order+' / '+t.employee)));
    return `<text x="3" y="${y+17}" font-size="17">${m.id}</text>
      ${block(0,s.horizon,'#dce4ea','Planning horizon')}
      ${m.down.map(([a,b])=>block(a,b,'#ad3b26','Repair')).join('')}
      ${m.reserved.map(([a,b])=>block(a,b,'#3655a0','Reserved')).join('')}
      ${steps.join('')}`;
  });
  return `<svg viewBox="0 0 766 158" width="100%" role="img" aria-label="Machine schedule. See batch evidence for times and assignments.">
    ${tracks.join('')}
    <path d="M${88+deadline/5} 0v154" stroke="#122331" stroke-dasharray="5 4" stroke-width="3"/>
    <path class="fit-cursor" d="M0 0v154" stroke="#e68a05" stroke-width="4"/>
    </svg>`;
}
function saveFit(data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='BARTA-quote-review.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function orderFit(root) {
  root.innerHTML=`<section class="fit">
    <header><small>B.A.R.T.A.　/　STRATEGY LAB　　 08C</small>
    <h2>Can we promise this order?</h2>Fictional • Salina &amp; Hutchinson • 29 Dec 2026 at 08:00 CST • minutes from start<br>
    Planning only. No capacity held or money moved.</header>
    <form><div class="fit-grid">${Object.entries(fitFields).map(([id,[label,v,min,max]])=>
      `<label>${label}<input type="number" name="${id}" value="${v}" min="${min}" max="${max}" required></label>`).join('')}</div>
    <label>Rank profitable offers by <select name="priority"><option value="margin">Highest contribution</option>
      <option value="service">Most units by original deadline</option><option value="cash">Least cash required</option></select></label>
    <button type="reset">Reset assumptions</button></form>
    <div class="fit-result"></div></section>`;
  const el=q=>root.querySelector(q),form=el('form'),out=el('.fit-result');
  let report,minute=0;
  function refresh() {
    report=null;
    out.replaceChildren();
    try {
      const x=Object.fromEntries(Object.keys(fitDefaults()).map(k=>[k,form.elements.namedItem(k).valueAsNumber]));
      report=compareFit(x,form.elements.namedItem('priority').value);
    } catch(e) {out.textContent='ABSTAIN · '+e.message;return;}
    const {rows,ranking,pick,input}=report;
    const best=rows.find(r=>r.name===pick);
    const score=best?replayFit(input,pick).score:null;
    const choices=[...new Set([...ranking,...rows.map(r=>r.name)])];
    out.innerHTML=`<article aria-live="polite"><small>${usd(input.units*input.price*100)} REQUEST　/　${when(input.due)}　/　${ranking.length} QUALIFYING OFFERS</small>
    <h3>${pick??'ABSTAIN · resolve booked work first'}</h3>
    ${best?.units?`${best.original} of ${input.units} by original deadline · ${usd(best.finance.margin)} contribution · ${best.due>input.due?'Revised date required':best.units<input.units?'Reduced scope required':'Original terms modeled'}`:'No qualifying offer under these rules.'}
    </article>
    ${score?`<details><summary>How reliable is the top choice? · 24 fictional weeks</summary>
      For ${pick}, mean absolute error in units short by the original deadline was ${score.matchedMae.toFixed(2)} vs ${score.baselineMae.toFixed(2)} using last week's outcome across ${score.matched} matched weeks.
      Synthetic replays vary quantity, repairs, lane closures and PO timing. This exercise cannot establish real probabilities. See exported cases.</details>`:''}
    <p>Choose a row to inspect it. Bars show units by the original deadline. Red rows fail review. Margins assume completion and payment even when late. Ties favor contribution, then earlier terms.</p>
    <div class="fit-options">${choices.map(name=>{
      const r=rows.find(o=>o.name===name);
      return `<button type="button" aria-pressed="false" class="${r.reasons.length?'fit-stop':''}"><strong>${name}</strong>
        <span>${r.original} / ${r.units} units <progress max="${input.units}" value="${r.original}"></progress></span>
        <span>${usd(r.finance?.margin)} · ${r.reasons.length?'Hold':r.units?'Review':'Baseline'}</span></button>`;
    }).join('')}</div><div class="fit-detail"></div><button type="button" class="fit-export">Export comparison &amp; evidence JSON</button>`;
    const buttons=[...out.querySelectorAll('.fit-options button')];
    buttons.forEach((b,i)=>b.onclick=()=>{
      buttons.forEach(o=>o.setAttribute('aria-pressed',String(o===b)));
      inspect(rows.find(o=>o.name===choices[i]));
    });
    buttons[0].click();
    el('.fit-export').onclick=()=>saveFit(fitReceipt(input,report.objective));
  }
  function inspect(r) {
    const {finance:f,plan,snapshot:s}=r;
    const stress=stressFit(report.input,r.name);
    const baseline=report.rows[0];
    const lines=r.orders.map(o=>{
      const prior=baseline.orders.find(v=>v.id===o.id);
      const delta=o.finish!=null&&prior?.finish!=null?o.finish-prior.finish:null;
      return `<li>${o.id} · ${o.onTime}/${o.qty} on time · dock ${when(o.finish)} / due ${when(o.due)}
        ${delta==null?'':' · '+(delta>0?'+':'')+delta+' min vs decline'} ${o.failures.join(' · ')}</li>`;
    }).join('');
    el('.fit-detail').innerHTML=`<h3>${r.name}</h3>
      <b>${r.reasons.join(' • ')||'Schedule passes modeled constraints'}</b><ul>${lines}</ul>
      <p>Review required · ${r.approvals.join(' / ')}. Confirm stock, prices, attendance, lane and delivery terms. Dock arrival excludes last mile.</p>
      <div class="fit-grid">${[['Sales',f?.revenue],['Upfront cost',f?.total],['Contribution',f?.margin],['Break-even / unit',f?.breakEven]]
        .map(([k,v])=>`<div>${k}<br><b>${usd(v)}</b></div>`).join('')}</div>
      <p>${r.units} frames · ${r.units*2} wheels · ${r.minutes} scheduled offer labor min · all orders incur ${r.extra} OT min · ${r.rush} express frames across both sites</p>
      <details><summary>Cash timing and assumptions</summary>
      <p>${f?Object.entries(f.costs).map(([k,v])=>k+' '+usd(v)).join(' • '):'Incomplete allocation. Price and cash results withheld.'}</p>
      <p>${f?.cash.map(c=>when(c.minute)+' '+usd(c.cents)).join(' → ')??''}</p>
      Incremental quote only. Frame stock valued at replacement. Wheels $150 each, labor $1.25 and energy $0.40 per minute, OT premium $0.65 per minute, transfer $350 per unit, express premium $400 per frame, training $1,800 and setup $2,500. All costs funded at start, paid by buyer 30 days after last arrival. No penalties, tax or overhead.</details>
      <h4>Shift replay · all orders</h4><label>Timeline minute<input type="range" min="0" max="${s.horizon}" value="${minute}"></label>
      ${capacityChart(s,plan,report.input.due)}
      <p>Green · offer　Blue · booked　Red · repair　Gold · replay　Dashed · original deadline. Gray time may lack staff or materials.</p>
      <div class="fit-live"></div>
      <details><summary>Batch evidence · ${plan.jobs.length} trips to dock</summary>
      ${plan.jobs.map(j=>`<p>${j.order} × ${j.qty} · ${j.draws.map(d=>d.lot+' × '+d.qty).join(', ')}<br>${j.steps.map(t=>t.machine+' / '+t.employee+' '+when(t.start)+'–'+when(t.end)).join(' → ')} → ${when(j.arrival)}</p>`).join('')}</details>
      <details><summary>Stress tests · hypothetical, no probabilities</summary>
      ${stress.map(t=>`<p>${t.shock} · ${usd(t.margin)} · ${t.reasons.join(' / ')||'Pass'}</p>`).join('')}</details>
      <label>Ask BARTA · selected scenario<select class="fit-ask"><option>Can we meet the original request?</option><option>What is the deadline buffer?</option><option>Which shocks block this option?</option><option>How likely is success?</option></select></label>
      <p class="fit-answer" aria-live="polite"></p>`;
    const slider=el('input[type=range]');
    slider.oninput=()=>{
      minute=slider.valueAsNumber;
      el(".fit-cursor").setAttribute("transform","translate("+(88+minute/5)+" 0)");
      const v=twinAt(s,plan,minute);
      el('.fit-live').innerHTML=`<b>${when(minute)} · ${minute} min</b>　${v.waiting} waiting / ${v.work} in process / ${v.transit} en route / ${v.arrived} arrived
        <p>${v.machines.map(m=>m.id+' '+(m.job?.order??m.state)).join(' • ')}</p>`;
    };
    slider.oninput();
    const ask=el('.fit-ask');
    ask.onchange=()=>{
      el('.fit-answer').textContent=r.name+' / '+[
        r.original===report.input.units&&!r.reasons.length?'Yes in this simulation. Verify approvals first.':'No qualifying full on-time promise here. '+r.original+' units by the requested date.',
        r.finish==null?'ABSTAIN · no complete offer schedule':(r.due-r.finish)+' min against modeled due date.',
        stress.filter(t=>t.reasons.length).map(t=>t.shock).join(', ')||'None of the five tested shocks.',
        'ABSTAIN · no calibrated history for this fictional quote.'
      ][ask.selectedIndex];
    };
    ask.onchange();
  }
  form.onsubmit=e=>{e.preventDefault();e.stopPropagation();};
  form.addEventListener("input",e=>e.stopPropagation());
  form.oninput=refresh;
  form.onreset=e=>{
    e.preventDefault();
    for(const [key,v] of Object.entries(fitDefaults())) form.elements.namedItem(key).value=v;
    form.elements.namedItem("priority").value="margin";
    minute=0;
    refresh();
  };
  refresh();
}
