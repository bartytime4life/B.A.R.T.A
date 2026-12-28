// Only one reviewed version per order is counted at a replay boundary.
export function valueMetrics(history,version) {
  const latest=new Map();
  for(const r of history) if(r.version<=version) latest.set(r.order,r);
  const rows=[...latest.values()].sort((a,b)=>a.issued.localeCompare(b.issued)||a.order.localeCompare(b.order));
  const pairs=rows.filter(r=>Number.isSafeInteger(r.stress));
  const errors=pairs.map(r=>Math.abs(r.predicted-r.actual)-Math.abs(r.stress-r.actual));
  const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
  return {rows,pairs:pairs.length,base:mean(pairs.map(r=>Math.abs(r.predicted-r.actual))),
    stress:mean(pairs.map(r=>Math.abs(r.stress-r.actual))),
    recent:errors.length>=20?mean(errors.slice(-10)):null,
    previous:errors.length>=20?mean(errors.slice(-20,-10)):null};
}

export function valuePanel(parent,history,checks=null) {
  if(!history?.length) return;
  function el(p,t,text='',cls='') {
    const n=document.createElement(t);n.textContent=text;n.className=cls;p.append(n);return n;
  }
  const usd=c=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  const root=el(parent,'section','','card');
  root.style.overflowWrap='anywhere';
  el(root,'small','DECISION EFFECTIVENESS / USD');
  el(root,'h3','Order financial replay');
  el(root,'p','Historical manager allocations. Later returns or ledger revisions require fresh review. Recovery is already included in expenses.');
  const status=new Map((checks??[]).map(x=>[x.version,x]));
  let archive;
  if(checks) {
    const latest=new Map(history.map(r=>[r.order,r]));
    const issues=[...latest.values()].map(r=>status.get(r.version)??{order:r.order,state:'INCOMPLETE',owner:'Operations',reason:'Verification unavailable'}).filter(x=>x.state!=='VERIFIED');
    el(root,'h3','Evidence readiness');
    el(root,'p',issues.length+' of '+latest.size+' orders held from current results · checked on load. Refresh after source changes.');
    const question=el(el(root,'label','Ask BARTA · review queue '),'select');
    for(const name of ['All holds','Shipping','Operations','Production','Purchasing','Accounting']) el(question,'option',name);
    const queue=el(root,'div');queue.setAttribute('aria-live','polite');
    function refresh(start=0) {
      queue.replaceChildren();
      const found=issues.filter(x=>!question.selectedIndex||x.owner===question.value);
      for(const x of found.slice(start,start+10)) el(queue,'p',x.state+' · '+x.order+' · '+x.owner+' · '+x.reason);
      if(start) el(queue,'button','Previous holds').onclick=()=>refresh(start-10);
      if(start+10<found.length) el(queue,'button','More holds').onclick=()=>refresh(start+10);
    }
    question.onchange=()=>refresh();refresh();
    archive=el(el(root,'label','Include historical results for replay only '),'input');archive.type='checkbox';
  }
  const controls=el(root,'div','','row');
  const rev=el(el(controls,'label','Through review '),'input');
  rev.type='number';rev.min=1;rev.max=history.length;rev.value=history.length;
  const ask=el(el(controls,'label','Ask BARTA '),'select');
  for(const q of ['Show reviewed orders','Which recoveries exceeded estimates?','Which jobs booked a loss?','Which targets were missed?','Where did overruns repeat?']) el(ask,'option',q);
  const margin=el(el(controls,'label','Scenario margin · USD per unit '),'input');
  margin.type='number';margin.min=0;margin.max=100000;margin.placeholder='Unknown';
  const out=el(root,'div');out.setAttribute('aria-live','polite');
  function draw(page=0) {
    out.replaceChildren();
    if(!rev.value||!rev.validity.valid) return el(out,'p','Choose an available review number.');
    const live=checks&&!archive.checked;
    rev.disabled=Boolean(live);
    const source=live?history.filter(r=>status.get(r.version)?.state==='VERIFIED'):history;
    if(checks) el(out,'strong',live?'Verified against supplied snapshot only':'HISTORICAL REPLAY · excluded from current decisions');
    if(!source.length) {el(out,'p','ABSTAIN · no verified orders. Open Integration to review Ledger evidence.');return;}
    const m=valueMetrics(source,live?history.length:+rev.value),counts=new Map();
    for(const r of m.rows) if(r.reportedCost>r.projected) counts.set(r.facility,(counts.get(r.facility)??0)+1);
    const rows=m.rows.filter(r=>[true,r.reportedCost>r.projected,r.profit<0,r.qty-r.actual<r.goal,
      r.reportedCost>r.projected&&counts.get(r.facility)>1][ask.selectedIndex]).reverse();
    el(out,'p',rows.length+' matching orders of '+m.rows.length+' reviewed · one version per order');
    el(out,'p',m.pairs?'All paired orders · '+m.pairs+' · mean absolute late-unit error · schedule '+m.base.toFixed(2)+' / supplier stress '+m.stress.toFixed(2):'No paired forecasts.');
    el(out,'p',m.recent==null?'Fewer than 20 pairs. No trend comparison.':'Schedule error minus stress error · prior ten '+m.previous.toFixed(2)+' · latest ten '+m.recent.toFixed(2)+' units by issue time.');
    for(const r of rows.slice(page,page+10)) {
      const card=el(out,'div','','card');
      if(checks) el(card,'small',status.get(r.version)?.state??'INCOMPLETE');
      el(card,'strong',r.order+' · '+r.facility+' · '+r.decision+' · review '+r.version);
      el(card,'h3',usd(r.profit)+' booked job result');
      el(card,'p',usd(r.revenue)+' revenue − '+usd(r.cost)+' expenses · '+usd(r.balance)+' outstanding');
      el(card,'p','Recovery · projected '+usd(r.projected)+' → allocated '+usd(r.reportedCost)+' · variance '+usd(r.reportedCost-r.projected));
      el(card,'p','Late units · forecast '+r.predicted+' → observed '+r.actual+' · on time '+(r.qty-r.actual)+' / target '+r.goal);
      if(r.stress!=null&&margin.value&&margin.validity.valid)
        el(card,'p','Hypothetical supplier exposure · '+usd(Math.max(0,r.stress-r.predicted)*100*margin.valueAsNumber)+' · verified avoided loss unknown');
      const details=el(card,'details');el(details,'summary','Trace approval, shipments and journal lines');
      for(const text of [r.title+' · '+r.owners.join(', '),'Approved '+r.approved+' · closed '+r.closed,
        'Job '+r.job+' · '+r.sale+' · '+r.invoices.join(', ')+' · cutoff '+r.asOf,
        'Run '+r.run+' → '+r.lot+' · consumed '+r.materials.map(x=>x.sku+' × '+x.units+' / '+x.lot).join(', '),
        'Planned supply · '+(r.inputs.map(x=>x.po+' / '+x.vendor).join(', ')||'Unknown'),
        ...r.refs,...r.expenses.map(p=>p.key+' · '+usd(p.cents)+(r.postings.includes(p.key)?' · recovery':'')),
        r.login+' · '+r.at+' · '+r.reason,'Review SHA-256 · '+r.checksum]) el(details,'p',text);
    }
    if(page) el(out,'button','Previous results').onclick=()=>draw(page-10);
    if(rows.length>page+10) el(out,'button','More results').onclick=()=>draw(page+10);
  }
  if(archive) archive.onchange=()=>draw();
  controls.oninput=()=>draw();draw();
}
