// One case per comparable forecast. A frozen estimate must exist before due.
// Baselines and uncertainty bands only use outcomes known strictly before
// issuance. Data collection must preserve the original estimate and timestamps.
function backtestTime(value) {
  const n=Date.parse(value);
  if(typeof value!=='string'||!Number.isFinite(n)||
    new Date(n).toISOString()!==value.replace(/:\d\dZ$/,s=>s.slice(0,-1)+'.000Z'))
    throw Error('Use a valid UTC timestamp ending in Z.');
  return n;
}
function backtestMean(values) {
  return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
}
export function backtest(rows,asOf) {
  const cutoff=asOf===undefined?Infinity:backtestTime(asOf);
  const ids=new Set();
  const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
  if(!Array.isArray(rows)||rows.length>10000) throw Error('Select up to 10,000 comparable forecasts.');
  const cases=rows.map(r=>{
    if(typeof r?.id!=='string'||!r.id.trim()||ids.has(r.id.trim())) throw Error('Expected a unique case ID.');
    ids.add(r.id.trim());
    const issued=backtestTime(r.issued),due=backtestTime(r.due);
    const observed=r.observed==null?null:backtestTime(r.observed);
    if(due<=issued||!amount(r.forecast)||(observed===null?r.actual!=null:observed<due||!amount(r.actual)))
      throw Error('Check issue time, deadline, delayed units and observation time.');
    return {id:r.id,issued,due,observed,forecast:r.forecast,actual:r.actual};
  }).filter(r=>r.issued<=cutoff).sort((a,b)=>a.issued-b.issued||a.id.localeCompare(b.id,'en'));
  const known=cases.filter(r=>r.observed!==null&&r.observed<=cutoff)
    .sort((a,b)=>a.observed-b.observed||a.id.localeCompare(b.id,'en'));
  const scored=[],leads=[],errors=[],baselineErrors=[],matchedErrors=[],covered=[];
  let cursor=0,tp=0,fp=0,fn=0,tn=0;
  for(const r of cases) {
    while(cursor<known.length&&known[cursor].observed<r.issued) cursor++;
    if(r.observed===null||r.observed>cutoff) continue;
    const error=Math.abs(r.forecast-r.actual);
    const baseline=cursor?known[cursor-1].actual:null;
    errors.push(error);
    if(baseline!==null) {
      matchedErrors.push(error);
      baselineErrors.push(Math.abs(baseline-r.actual));
    }
    // Empirical 90th percentile over the last 20 prior errors. Coverage is
    // measured out of sample. No distributional guarantee is implied.
    let radius=null;
    if(cursor>=20) {
      radius=known.slice(cursor-20,cursor).map(x=>Math.abs(x.actual-x.forecast)).sort((a,b)=>a-b)[17];
      covered.push(Number(error<=radius));
    }
    if(r.forecast>0&&r.actual>0) {tp++;leads.push((r.due-r.issued)/60000);}
    else if(r.forecast>0) fp++;
    else if(r.actual>0) fn++;
    else tn++;
    scored.push({id:r.id,forecast:r.forecast,actual:r.actual,baseline,error,radius});
  }
  const drift=errors.length<20?null:backtestMean(errors.slice(-10))-backtestMean(errors.slice(-20,-10));
  return {scored,pending:cases.length-scored.length,tp,fp,tn,fn,
    precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,
    leadMinutes:backtestMean(leads),mae:backtestMean(errors),matchedMae:backtestMean(matchedErrors),
    baselineMae:backtestMean(baselineErrors),matched:matchedErrors.length,drift,
    coverage:backtestMean(covered),intervals:covered.length};
}

export function backtestExample() {
  const time=(i,h)=>new Date(Date.UTC(2026,10,1+i,h)).toISOString();
  return Array.from({length:42},(_,i)=>{
    const forecast=[0,0,3,4,0,1,0][i%7];
    const actual=[0,0,2,0,0,2,1][i%7]+(i>=32&&i%2===0?3:0);
    return {id:'Sample-'+(i+1),issued:time(i,6),due:time(i,18),
      observed:time(i,i%5===0?34:19),forecast,actual};
  });
}
export function backtestPanel(parent,rows) {
  const sample=rows===undefined;
  const data=sample?backtestExample():rows;
  function add(p,tag,text='',cls='') {
    const el=document.createElement(tag);el.textContent=text;el.className=cls;p.append(el);return el;
  }
  const box=add(parent,'section','','card');
  add(box,'small',sample?'FICTIONAL CASES / WALK-FORWARD TEST':'FORECAST HISTORY / WALK-FORWARD TEST');
  add(box,'h3','Did the warnings help?');
  add(box,'p','A warning means at least one unit predicted late. Compare forecasts for similar orders and horizons. Preventive action may change the result.');
  if(sample) add(box,'p','These fabricated observations illustrate scoring only. They establish no accuracy for the live suite.');
  const output=add(box,'div');
  const n=x=>x==null?'Unknown':x.toFixed(2);
  const pct=x=>x==null?'Unknown':(100*x).toFixed(1)+'%';
  function draw(cutoff) {
    output.replaceChildren();
    let r;
    try {r=backtest(data,cutoff);}
    catch(e) {add(output,'p',e.message).role='alert';return;}
    add(output,'p',r.scored.length+' observed · '+r.pending+' awaiting outcomes · through '+cutoff.slice(0,10)+' UTC').role='status';
    if(!r.scored.length) {add(output,'p','No eligible outcomes yet. Unknown outcomes do not count as successful deliveries.');return;}
    const tiles=add(output,'div','','metrics');
    for(const [label,value,detail] of [
      ['Precision',pct(r.precision),r.tp+' hits · '+r.fp+' false alarms'],
      ['Recall',pct(r.recall),r.fn+' missed · '+r.tn+' true negatives'],
      ['Mean lead',n(r.leadMinutes),'Minutes before due on hits'],
      ['Mean absolute error',n(r.mae),'Delayed units per case']
    ]) {
      const tile=add(tiles,'div','','card');
      add(tile,'small',label);add(tile,'b',value);add(tile,'span',detail);
    }
    const grid=add(output,'div','','grid');
    const left=add(grid,'div'),right=add(grid,'div');
    add(left,'h4','Same cases, simpler baseline');
    add(left,'p',r.matched+' matched · forecast error '+n(r.matchedMae)+' vs '+n(r.baselineMae)+' units using the last result available before each forecast.');
    add(left,'p',r.matched<20?'Too few matched cases for a recommendation.':r.matchedMae>=r.baselineMae?
      'Keep the simpler baseline for review.':'Lower observed error. Confirm on another period before adopting.');
    add(right,'h4','Change in error');
    add(right,'p',r.drift===null?'Need 20 observed forecasts to compare periods.':
      'Latest ten vs previous ten by issue time · '+n(r.drift)+' units. Positive values mean worse accuracy.');
    add(right,'p','Coverage '+pct(r.coverage)+' over '+r.intervals+' intervals. Each band uses the 90th percentile of the last 20 known absolute errors. No calibrated event probability.');
    const detail=add(output,'details');
    add(detail,'summary','Review recent scored cases');
    for(const s of r.scored.slice(-20).reverse())
      add(detail,'p',s.id+' · forecast '+s.forecast+' · observed '+s.actual+' · baseline '+(s.baseline??'unknown')+
        (s.radius===null?'':' · prior error band ±'+s.radius));
  }
  if(sample) {
    const label=add(box,'label','Replay through day ');
    const input=add(label,'input');
    input.type='range';input.min=1;input.max=43;input.value=43;
    box.insertBefore(label,output);
    input.oninput=()=>draw(new Date(Date.UTC(2026,10,input.valueAsNumber,23)).toISOString());
    input.oninput();
  } else draw(new Date().toISOString());
}
