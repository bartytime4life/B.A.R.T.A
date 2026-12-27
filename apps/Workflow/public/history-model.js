// Effective time describes the business event. Recorded time controls visibility.
// Keep original observations and subsequent corrections separate during scoring.
export function historyAt(events,effectiveISO,knownISO) {
  const cutoff=Date.parse(effectiveISO),known=Date.parse(knownISO);
  if(!Number.isFinite(cutoff)||!Number.isFinite(known)) throw Error('Choose valid dates.');
  const groups=new Map(),issues=[],index=new Map();
  for(const e of events) {
    const at=Date.parse(e.effective),reported=Date.parse(e.recorded);
    if(!Number.isFinite(at)||!Number.isFinite(reported)){issues.push('Invalid event time');continue;}
    if(at>cutoff||reported>known) continue;
    if(!groups.has(e.id)) groups.set(e.id,[]);
    groups.get(e.id).push(e);
  }
  for(const [id,versions] of groups) {
    versions.sort((a,b)=>a.rev-b.rev);
    if(versions.some((e,i)=>e.rev!==i+1||e.kind!==versions[0].kind||e.facility!==versions[0].facility||
      e.effective!==versions[0].effective||!Array.isArray(e.refs)||(i&&Date.parse(e.recorded)<Date.parse(versions[i-1].recorded)))) {
      issues.push('Quarantined revision sequence · '+id);continue;
    }
    index.set(id,versions.at(-1));
  }
  const rows=[...index.values()].sort((a,b)=>b.effective.localeCompare(a.effective)||a.id.localeCompare(b.id));
  const observations=new Map();
  for(const e of rows) {
    for(const ref of e.refs) if(!index.has(ref)) issues.push(e.id+' · missing reference '+ref);
    if(e.kind==='outcome'){
      const id=e.refs[0];
      if(observations.has(id)) {issues.push('Multiple outcomes · '+id);observations.set(id,null);}
      else observations.set(id,e.id);
    }
  }
  const forecasts=[];
  for(const e of rows) if(e.kind==='forecast') {
    const id=observations.get(e.id);
    if(id===null) continue;
    const versions=groups.get(id)??[];
    const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=e.qty;
    if(e.rev!==1||!valid(e.forecast)||!(Date.parse(e.recorded)<Date.parse(e.due))||
      versions.some(o=>o.facility!==e.facility||o.refs[0]!==e.id||!valid(o.actual)||Date.parse(o.recorded)<Date.parse(e.due))) {
      issues.push('Unscorable forecast · '+e.id);continue;
    }
    const [first,...later]=versions;
    if(!first&&Date.parse(e.due)<=Math.min(known,cutoff)) issues.push('Missing delivery evidence · '+e.id);
    forecasts.push({id:e.id,facility:e.facility,qty:e.qty,issued:e.recorded,due:e.due,forecast:e.forecast,
      observed:first?.recorded??null,actual:first?.actual??null,corrections:later.map(o=>({observed:o.recorded,actual:o.actual}))});
  }
  return {rows,forecasts,issues};
}

export function historyAnswer(rows,question) {
  const q=question.trim().toLowerCase();
  const answer=(status,text,ids=[])=>({status,text,ids});
  if(!q) return answer('ERROR','Enter a question.');
  if(/salary|medical|password|payroll/.test(q)) return answer('DENY','Private details are outside this history.');
  const exact=rows.find(r=>r.id.toLowerCase()===q);
  if(exact) return answer('ANSWER',exact.label+' · '+exact.source+' · recorded '+exact.recorded,[exact.id]);
  const hits=/correct|changed|revision/.test(q)?rows.filter(r=>r.rev>1):
    /supplier|purchase/.test(q)?rows.filter(r=>/supplier|purchase|notice/i.test(r.kind+' '+r.label)&&/late|slip|delay/i.test(r.label)):
    /late|delay/.test(q)?rows.filter(r=>r.kind==='outcome'&&r.actual>0):[];
  if(!hits.length) return answer('ABSTAIN','No matching evidence. Try an exact event ID, late deliveries or corrections.');
  return answer('ANSWER',hits.length+' matching records. Latest · '+hits[0].label+' · '+hits[0].effective,hits.slice(0,8).map(r=>r.id));
}

// Only compare commitments with explicit links to a delayed purchase.
// A changed outcome does not establish what would have happened without action.
export function historyComparison(rows,through) {
  const index=new Map(rows.map(e=>[e.id,e]));
  const periods=[[],[]],actions=new Map();
  for(const row of rows) {
    if(row.kind!=='outcome'||!Number.isSafeInteger(row.actual)) continue;
    const age=Date.parse(through)-Date.parse(row.effective);
    if(age>=0&&age<60*86400000) periods[Math.floor(age/(30*86400000))].push(row);
    const f=index.get(row.refs[0]);
    if(f?.kind!=='forecast') continue;
    const linked=f.refs.map(id=>index.get(id));
    const delayed=linked.some(o=>o?.kind==='order'&&o.refs.some(ref=>{
      const p=index.get(ref);
      return p?.kind==='purchase'&&/delayed/i.test(p.label);
    }));
    if(!delayed) continue;
    const decision=row.refs.map(id=>index.get(id)).find(e=>e?.kind==='decision');
    if(!decision) continue;
    if(!actions.has(decision.label)) actions.set(decision.label,[]);
    actions.get(decision.label).push(row);
  }
  const summarize=list=>({n:list.length,late:list.reduce((a,b)=>a+b.actual,0),ids:list.map(e=>e.id)});
  return {periods:periods.map(summarize),actions:[...actions].map(([label,list])=>({label,...summarize(list)}))};
}
