import { backtest } from './backtest.js';

// The historical projection supplies visible versions only. Score against
// its latest outcome, but advance the comparison clock by issue time. Each
// correction replaces an outcome in its original slot, never a second order.
export function reliabilityScore(rows,window=5) {
  if(![3,5,10].includes(window)) throw Error('Select a supported rolling window.');
  backtest(rows);
  const byId=new Map(),events=[];
  const latest=rows.map(r=>{
    if(!Number.isSafeInteger(r.qty)||r.qty<=0||r.forecast>r.qty||!r.facility)
      throw Error('Check facility and order quantities.');
    byId.set(r.id,r);
    let last=r;
    if(r.actual!=null) {
      if(r.actual>r.qty) throw Error('Reported delay exceeds the order quantity.');
      events.push({r,at:Date.parse(r.observed)});
    }
    for(const correction of r.corrections??[]) {
      const at=Date.parse(correction.observed);
      if(!last.observed||!Number.isFinite(at)||at<Date.parse(last.observed)||
        new Date(at).toISOString()!==correction.observed.replace(/:\d\dZ$/,v=>v.slice(0,-1)+'.000Z')||
        !Number.isSafeInteger(correction.actual)||correction.actual<0||correction.actual>r.qty)
        throw Error('Check observation revision order and quantity.');
      last={...r,actual:correction.actual,observed:correction.observed};
      events.push({r:last,at,revision:true});
    }
    return last;
  });
  const score=backtest(latest);
  events.sort((a,b)=>a.at-b.at||a.r.id.localeCompare(b.r.id,'en'));
  const books=new Map();
  let pos=0;
  for(const s of score.scored) {
    const row=byId.get(s.id);
    while(pos<events.length&&events[pos].at<Date.parse(row.issued)) {
      const {r,revision}=events[pos++];
      if(!books.has(r.facility)) books.set(r.facility,new Map());
      const book=books.get(r.facility);
      if(revision&&!book.has(r.id)) continue;
      book.set(r.id,r);
      if(book.size>20) {
        // Revisions to older records do not create new recent observations.
        book.delete(book.keys().next().value);
      }
    }
    const known=[...(books.get(row.facility)?.values()??[])];
    const recent=known.slice(-window);
    s.facility=row.facility;
    s.baseline=known.length?Math.min(row.qty,known.at(-1).actual):null;
    s.rolling=recent.length===window?Math.min(row.qty,recent.reduce((n,r)=>n+r.actual,0)/window):null;
    s.radius=known.length===20?known.map(r=>Math.abs(r.forecast-r.actual)).sort((a,b)=>a-b)[17]:null;
  }
  const matched=score.scored.filter(s=>s.rolling!==null);
  const bands=score.scored.filter(s=>s.radius!==null);
  const mean=(list,fn)=>list.length?list.reduce((n,s)=>n+fn(s),0)/list.length:null;
  const mae=k=>mean(matched,s=>Math.abs(s[k]-s.actual));
  return {...score,matched:matched.length,eligible:matched.length>=20,
    matchedMae:mae('forecast'),baselineMae:mae('baseline'),rollingMae:mae('rolling'),
    intervals:bands.length,coverage:mean(bands,s=>Number(s.error<=s.radius)),
    bias:mean(score.scored,s=>s.forecast-s.actual)};
}

export function reliabilityPanel(parent,forecasts) {
  function add(p,tag,text='',cls='') {
    const node=document.createElement(tag);
    node.className=cls;node.textContent=text;p.append(node);return node;
  }
  const panel=add(parent,'section','','card');
  add(panel,'small','ORDER HISTORY / DELAYED UNITS');
  add(panel,'h3','Forecast reliability');
  const control=add(panel,'label','Rolling window ');
  const window=add(control,'select');window.setAttribute('aria-label','Rolling window');
  for(const size of [3,5,10]) add(window,'option',size+' outcomes').value=size;
  window.value='5';
  const results=add(panel,'div');
  const n=v=>v==null?'Unknown':v.toFixed(2);
  const pct=v=>v==null?'Unknown':(v*100).toFixed(1)+'%';
  function draw() {
    results.replaceChildren();
    let r;
    try {r=reliabilityScore(forecasts,Number(window.value));}
    catch(e) {add(results,'p',e.message).role='alert';return;}
    add(results,'p',r.scored.length+' scored · '+r.pending+' awaiting evidence · '+r.matched+' comparable').role='status';
    if(!r.eligible) add(results,'strong','Insufficient evidence · 20 matched cases required for method review.');
    if(!r.scored.length) return;
    const tiles=add(results,'div','','metrics');
    for(const [name,value,hint] of [
      ['Mean absolute error',n(r.mae),'Units per scored order'],
      ['Precision',pct(r.precision),r.tp+' hits · '+r.fp+' false alarms'],
      ['Recall',pct(r.recall),r.fn+' missed warnings'],
      ['Mean lead',n(r.leadMinutes),'Minutes before due on hits']
    ]) {
      const tile=add(tiles,'div','','card');
      add(tile,'small',name);add(tile,'b',value);add(tile,'span',hint);
    }
    add(results,'h4','Same orders · lower error is better');
    add(results,'p','A warning means at least one late unit. Each comparison uses outcomes known before issue at the same facility. Review differences in product mix, horizon and interventions.');
    const grid=add(results,'div','','grid');
    const methods=[['Frozen forecast',r.matchedMae],['Last report',r.baselineMae],[window.value+'-report mean',r.rollingMae]];
    for(const [method,value] of methods) {
      const card=add(grid,'div','','card');add(card,'strong',method);add(card,'p',n(value)+' · mean absolute error');
      if(value!=null) {
        const bar=add(card,'progress');bar.max=Math.max(1,...methods.map(m=>m[1]));bar.value=value;
        bar.setAttribute('aria-label',method+' error');
      }
    }
    if(r.eligible) add(results,'p','Lowest observed error · '+methods.filter(m=>m[1]===Math.min(...methods.map(x=>x[1]))).map(m=>m[0]).join(' and ')+'. Check a separate period before any change. No method is promoted.');
    add(results,'p','Bias '+n(r.bias)+' units (positive means overprediction). Error change '+n(r.drift)+' units comparing the latest ten with the prior ten forecasts.');
    add(results,'p','Interval coverage '+pct(r.coverage)+' across '+r.intervals+' cases. Bands use the 90th percentile of the previous 20 known absolute errors. This describes historical variation only.');
    const detail=add(results,'details');add(detail,'summary','Inspect forecast comparisons');
    for(const s of r.scored.slice(-20).reverse()) add(detail,'p',s.id+' · '+s.facility+' · frozen '+s.forecast+
      ' · latest visible '+s.actual+' · last '+n(s.baseline)+' · mean '+n(s.rolling)+' · prior band ±'+n(s.radius));
  }
  window.onchange=draw;draw();
}
