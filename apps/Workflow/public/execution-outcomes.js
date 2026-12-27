// Money is in USD cents. Outcomes describe one decision only. A closed,
// verified checklist does not establish the value of an avoided loss.
const executionMetricNames={
  downtimeMinutes:'Downtime (min)',throughput:'Production units',materialUnits:'Material units',
  overtimeMinutes:'Overtime (min)',commitmentsMet:'Commitments met',revenueCents:'Revenue (USD)'
};
function outcomeAmount(value) {
  return Number.isSafeInteger(value)&&value>=0 ? value : null;
}
export function validateExecutionMetrics(input={}) {
  if(!input||typeof input!=='object'||Array.isArray(input)) throw Error('Expected an outcome metrics object.');
  const result={};
  for(const [key,value] of Object.entries(input)) {
    if(!Object.hasOwn(executionMetricNames,key)||value!==null&&outcomeAmount(value)===null)
      throw Error('Unknown metric or invalid count. Use nonnegative whole numbers or null.');
    result[key]=value;
  }
  return result;
}

function outcomeDisplay(n,cash=false) {
  if(!Number.isSafeInteger(n)) return 'Unknown';
  if(!cash) return String(n);
  const cents=BigInt(Math.abs(n));
  return (n<0?'-':'')+'$'+(cents/100n).toLocaleString('en-US')+'.'+String(cents%100n).padStart(2,'0');
}
function modeledNet(units,cost,baseline,margin) {
  if([units,cost,baseline,margin].some(v=>outcomeAmount(v)===null)) return null;
  const net=BigInt(units-baseline)*BigInt(margin)-BigInt(cost);
  return Number.isSafeInteger(Number(net))?Number(net):null;
}
function checkedTasks(d) {
  return d.state==='closed'&&Boolean(d.evidence?.trim())&&d.tasks?.length>0&&
    d.tasks.every(t=>t.state==='verified'&&t.worker&&t.verifier&&t.worker!==t.verifier&&t.evidence?.trim()&&t.verification?.trim());
}
function outcomeDecisionTime(history) {
  const approval=history.findLastIndex(h=>h.action==='approve');
  if(approval<0||history.slice(approval+1).some(h=>['revise','reassign'].includes(h.action))) return null;
  const start=history.slice(0,approval).findLast(h=>['propose','revise','reassign'].includes(h.action));
  const ms=Date.parse(history[approval].at)-Date.parse(start?.at);
  return outcomeAmount(Math.ceil(ms/60000));
}

export function outcomeReport(d) {
  const verified=checkedTasks(d);
  const observed=verified?d:{};
  const metrics=[];
  function row(label,forecast,actual,cash=false) {
    const delta=Number.isSafeInteger(actual)&&Number.isSafeInteger(forecast)?actual-forecast:null;
    metrics.push({label,forecast:outcomeDisplay(forecast,cash),actual:outcomeDisplay(actual,cash),
      delta:outcomeDisplay(delta,cash)});
  }
  const goal=outcomeAmount(d.goal),units=outcomeAmount(observed.actualUnits);
  const estimate=outcomeAmount(d.projectedCents),cost=outcomeAmount(observed.actualCents);
  const net=(u,c)=>modeledNet(u,c,d.baselineUnits,d.marginCents);
  row('On-time units',goal,units);
  row('Recovery cost',estimate,cost,true);
  row('Modeled net vs holding¹',net(goal,estimate),net(units,cost),true);
  row('Time to approval (min)',null,outcomeDecisionTime(d.history??[]));
  for(const [key,label] of Object.entries(executionMetricNames))
    row(label,outcomeAmount(d.predictedMetrics?.[key]),outcomeAmount(observed.actualMetrics?.[key]),key.endsWith('Cents'));
  const result=units===null||goal===null?'Service result unknown.':
    (units>=goal?'Goal met.':'Goal missed.')+' Absolute forecast error '+Math.abs(units-goal)+' units.';
  const budget=cost!==null&&outcomeAmount(d.limitCents)!==null&&cost>d.limitCents?' Reported cost exceeds the approval limit.':'';
  const approval=d.state==='approved'||verified?'Approved estimate '+outcomeDisplay(estimate,true)+'. ':'';
  const summary=approval+result+budget+' '+(verified?'Tasks verified. Financial entries are reported only.':'Actuals require evidence and verified completion.')+
    ' ¹ Estimate using '+outcomeDisplay(d.baselineUnits)+' baseline units and '+outcomeDisplay(d.marginCents,true)+
    ' contribution per extra unit, less recovery cost. Commitments and realized savings require separate records.';
  return {verified,metrics,summary};
}

export function searchExecutions(decisions,query='') {
  const terms=query.toLowerCase().trim().split(/\s+/);
  return decisions.filter(d=>{
    const corpus=[d.id,d.title,d.source,d.state,d.proposer,d.approver,d.evidence,
      ...d.tasks.flatMap(t=>[t.id,t.title,t.team,t.facility,t.owner,t.state,t.evidence])]
      .join(' ').toLowerCase();
    return terms.every(q=>corpus.includes(q));
  });
}

// Compare like team/facility footprints only. Exclude reused evidence,
// duplicate incident keys and revisions to avoid overstating sample size.
export function decisionLessons(decisions,decision) {
  const footprint=d=>JSON.stringify([...new Set(d.tasks.map(t=>JSON.stringify([t.facility,t.team])))].sort());
  const counts=new Map();
  const keys=d=>[d.id,d.source,d.evidence].map((x,i)=>i+':'+x?.trim().toLowerCase());
  const checked=decisions.filter(checkedTasks);
  for(const d of checked) for(const key of keys(d)) counts.set(key,1+(counts.get(key)??0));
  const target=footprint(decision),exclude=new Set(keys(decision));
  const cases=checked.filter(d=>d.id&&d.source&&keys(d).every(k=>counts.get(k)===1&&!exclude.has(k))&&
    footprint(d)===target&&outcomeAmount(d.actualUnits)!==null&&outcomeAmount(d.goal)!==null);
  const count=cases.length,ids=cases.map(d=>d.id);
  const met=cases.filter(d=>d.actualUnits>=d.goal).length;
  const advice=count<3?'Insufficient history to recommend a pattern.':
    met*2<count?'Review missed commitments and recurring constraints before reuse.':
    'Review prior successful schedules and confirm current availability before reuse.';
  return {count,ids,summary:met+' of '+count+' other verified cases with matching teams and facilities met the goal. '+advice+
    ' Descriptive only. Similar involvement does not establish the same cause.'};
}

export function askExecution(decisions,question,nowISO) {
  const questionText=question.toLowerCase().trim();
  const abstain=text=>({status:'ABSTAIN',text,ids:[]});
  const tokens=questionText.split(/[^a-z0-9_.-]+/).map(t=>t.replace(/\.$/,''));
  const hits=decisions.filter(d=>tokens.includes(d.id.toLowerCase()));
  if(tokens.some(t=>/^[a-z]+-\d/.test(t)&&!hits.some(d=>d.id.toLowerCase()===t)))
    return abstain('Unknown reference. Check the decision ID.');
  if(hits.length>1) return abstain('Specify one decision at a time.');
  if(/\b(sav\w+|profit|loss\w*|avoided|roi)\b/.test(questionText))
    return abstain('Realized savings require independent accounting evidence. Modeled net is a scenario estimate.');
  if(/\b(wait|what if|tomorrow|week|likely|predict\w*|forecast\w*)\b/.test(questionText))
    return abstain('Use a current Recovery Lab scenario to explore timing or forecast changes.');
  const scoped=hits.length?hits:decisions;
  const rows=[],ids=new Set();
  function add(d,text) {if(rows.length<10) ids.add(d.id);rows.push(d.id+' · '+text);}
  const overdue=/\b(overdue|late|delayed)\b/.test(questionText);
  for(const d of scoped) {
    if(/\b(approval\w*|pending)\b/.test(questionText)) {
      if(d.state==='pending') add(d,Date.parse(d.expires)<=Date.parse(nowISO)?
        'Expired · revise before approving':'Pending review · expires '+d.expires);
    } else if(/\b(result\w*|performance|outcome\w*|cost\w*|better)\b/.test(questionText)) {
      if(!checkedTasks(d)) continue;
      const {metrics}=outcomeReport(d);
      add(d,metrics.slice(0,2).map(m=>m.label+' '+m.actual+' vs '+m.forecast+' planned').join(', ')+' · '+d.evidence);
    } else if(/\b(block\w*|prevent\w*|responsible|owner\w*|who|next|attention|overdue|late|delayed)\b/.test(questionText)) {
      if(d.state!=='approved') continue;
      if(Date.parse(d.expires)<=Date.parse(nowISO)) {
        if(!overdue) add(d,'Approval expired · revise before continuing');
        continue;
      }
      for(const t of d.tasks) {
        if(t.state==='verified') continue;
        if(overdue&&!(Date.parse(t.due)<Date.parse(nowISO))) continue;
        if(/\b(block\w*|prevent\w*)\b/.test(questionText)&&t.state!=='blocked') continue;
        const missing=t.depends.filter(id=>!d.tasks.some(dep=>dep.id===id&&dep.state==='verified'));
        add(d,t.title+' · '+t.owner+' · '+t.state+' · due '+t.due+(missing.length?' · needs '+missing.join(', '):''));
      }
    }
  }
  if(!rows.length) return abstain('No supported match. Ask about pending approvals, owners, blocked or overdue tasks, or closed results.');
  return {status:'ANSWER',text:rows.slice(0,10).join('\n')+(rows.length>10?'\nShowing 10 of '+rows.length+' matches.':''),ids:[...ids]};
}
