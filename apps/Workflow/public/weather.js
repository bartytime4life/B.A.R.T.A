import {valuePanel} from './value.js';
import {learningPanel} from './learning.js';
import {shortageWatch,sampleSupplyHistory,shadowScore} from './shortage.js';
import { prevent } from './prevent.js';
import { recoveryDefaults } from './optimizer.js';
import { backtestPanel } from './backtest.js';

export function weatherPanel(parent,ctx,data,prediction,handoff,trace) {
  const add=(p,tag,text='',cls='')=>{
    const n=document.createElement(tag);n.className=cls;n.textContent=text;p.append(n);return n;
  };
  const box=(p,cls='card')=>add(p,'div','',cls);
  const click=(p,label,fn)=>{const b=add(p,'button',label);b.type='button';b.onclick=fn;return b;};
  const usd=c=>Number.isSafeInteger(c)?(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'Unknown';
  const field=(p,label,value,max=1000000)=>{
    const el=add(add(p,'label',label+' '),'input');
    el.type='number';el.min=0;el.max=max;el.step=1;el.required=true;el.value=value??'';return el;
  };
  function showPair(node,rows) {
    const x=shadowScore(rows);
    node.textContent=x?'Paired orders '+x.n+' · mean absolute error in late units · schedule '+x.base.toFixed(2)+' · stress '+x.stress.toFixed(2)+' · stress bias '+x.bias.toFixed(2)+' (positive means overprediction)':'No matured forecast pairs yet.';
  }
  const header=box(parent,'mast');
  add(header,'small',data.demo?'SYNTHETIC / PLANNING EXERCISE':'MANAGER / SNAPSHOT');
  add(header,'h3','Business Weather Map');
  add(header,'p','Trace supply risk to customer deadlines. Estimates use the attached schedule and entered costs. No failure probabilities are inferred.');
  if(ctx) {
    add(header,'p','As of '+new Date(ctx.now).toISOString()+' · through '+new Date(prediction.through).toISOString());
    const watch=box(parent);
    add(watch,'h3','Supplier shortage watch');
    let risk;
    try {risk=shortageWatch(ctx.s,ctx.r,ctx.now,data.demo?sampleSupplyHistory(ctx.now):ctx.supplierHistory);}
    catch {risk=null;}
    if(!risk?.orders) add(watch,'p','No estimate. Check verified Purchasing history and confirmed lots. Each match needs five completed orders and an update within 180 days.');
    if(risk?.unknown.length) add(watch,'p','Incomplete coverage · unchanged lots with insufficient evidence · '+risk.unknown.join(', '));
    if(risk?.orders) {
      add(watch,'small',(data.demo?'FICTIONAL HISTORY':'PURCHASING')+' / SUPPLIER-P75-V1 · '+risk.excluded+' closed lines excluded');
      add(watch,'h3',risk.exposed+' additional units at risk across '+risk.orders.filter(o=>o.lost).length+' orders');
      add(watch,'p','On-time units · current schedule '+risk.baseline+' · stressed network '+risk.stress+' · stressed home facilities only '+risk.home);
      add(watch,'p','Test the 75th percentile of historical delays together. Later notices take precedence. This is a timing scenario, not a probability.');
      if(ctx.equipmentDisabled) add(watch,'p','Equipment feed disabled. Outages unknown. Scenario excluded from scoring.');
      const cards=box(watch,'grid');
      for(const l of risk.lots) {
        const card=box(cards);
        add(card,'strong',l.site+' · '+l.part+' · '+l.po);
        add(card,'p',l.vendor+' · '+l.late+' of '+l.n+' late · 75th percentile +'+l.days+' days');
        add(card,'p',l.stress===l.current?'Already covered by current timing':l.stress>ctx.s.horizon?'Beyond planning window':'Moves to minute '+l.stress);
        const details=add(card,'details');
        add(details,'summary','Comparable orders');
        add(details,'p',l.orders.join(', ')+' · latest update '+new Date(l.latest).toISOString());
      }
      for(const d of risk.deficits) add(watch,'p',d.site+' · '+d.part+' first short '+new Date(Date.parse(ctx.s.start)+60000*d.first).toISOString()+' · peak gap '+d.peak+' against original work');
      for(const o of risk.orders.filter(o=>o.before!==o.after))
        add(watch,'p',o.id+' · '+o.before+' → '+o.after+' of '+o.qty+' on time · due '+new Date(Date.parse(ctx.s.start)+60000*o.due).toISOString());
      const price=field(watch,'Contribution per exposed unit · whole USD',data.demo?125:null);
      const amount=add(watch,'p');
      price.oninput=()=>amount.textContent='Gross contribution exposed · '+usd(price.validity.valid?price.valueAsNumber*100*risk.exposed:null)+' · assumes uniform margin, excludes recovery costs and offsetting gains.';
      price.oninput();
      add(watch,'p','Confirm timing with Purchasing. Compare interventions below using the current plan. This scenario cannot authorize a change.');
      if(data.demo) {
        const trial=box(watch,'row'),entries=risk.orders.map(o=>field(trial,o.id+' simulated on time',null,o.qty));
        const score=add(watch,'p');
        for(const el of entries) el.oninput=()=>score.textContent='';
        click(watch,'Score fictional delivery',()=>{
          if(entries.some(el=>!el.reportValidity())) return;
          showPair(score,risk.orders.map((o,i)=>({qty:o.qty,issued:ctx.s.start,due:new Date(Date.parse(ctx.s.start)+60000*o.due).toISOString(),
            observed:new Date(Date.parse(ctx.s.start)+60000*ctx.s.horizon).toISOString(),forecast:o.qty-o.before,
            challenger:{model:risk.model,late:o.qty-o.after},actual:o.qty-entries[i].valueAsNumber})));
        });
      }
    }
    const sites=box(parent,'grid');
    for(const site of ctx.s.sites) {
      const cell=box(sites);
      const jobs=ctx.r.plan.jobs.filter(j=>j.site===site.id);
      const delayed=ctx.r.changes.filter(c=>c.site===site.id&&c.short);
      const down=ctx.s.machines.filter(m=>m.site===site.id&&ctx.r.open.includes(m.id));
      const training=prediction.qualifications.filter(q=>q.site===site.id);
      cell.classList.add(down.length||delayed.length?'wx-stop':training.length?'wx-watch':'wx-base');
      add(cell,'small',site.id+' / '+(down.length||delayed.length?'Disrupted':training.length?'Check coverage':'Review schedule'));
      add(cell,'h3',site.name);
      add(cell,'p',jobs.reduce((a,j)=>a+j.qty,0)+' scheduled units · '+training.length+' qualifications ending');
      add(cell,'p',(ctx.equipmentDisabled?'Outages unknown':down.length+' open outages')+' · '+delayed.length+' short lots in plan');
      click(cell,'Trace '+site.id,()=>trace('Plan/site/'+site.id));
    }
    const panel=box(parent);
    add(panel,'small','RESPONSE LAB / WHOLE USD AND MINUTES');
    const controls=add(panel,'form','','row');
    const defaults=data.demo?ctx.options:{};
    const inputs=Object.entries({budget:'Budget',margin:'Contribution per unit',freight:'Expedite quote',laneRate:'Lane cost per unit',lead:'Lead minutes'})
      .map(([k,label])=>[k,field(controls,label,defaults[k]==null?null:defaults[k]/(k==='lead'?1:100))]);
    add(controls,'button','Compare interventions');
    const status=add(panel,'p');status.role='status';
    const results=box(parent,'stack');
    let worker,timer;
    function stop() {clearTimeout(timer);worker?.terminate();worker=null;}
    const observer=new MutationObserver(()=>{if(!parent.isConnected){stop();observer.disconnect();}});
    observer.observe(document.body,{subtree:true,childList:true});
    function show({value,error}) {
      stop();if(!parent.isConnected) return;
      status.textContent=error||'Comparison complete · review only';
      if(!value) return;
      const {current:x,risks,opportunities,waits,deadline}=value;
      const metrics=box(results,'metrics');
      for(const [name,v] of [['Hold · on time',x.baseline.onTime],['Proposed · on time',x.best?.onTime??'—'],['Extra cost',usd(x.best?.cost)],['Net vs hold',usd(x.best?.net)]]) {
        const cell=box(metrics);add(cell,'small',name);add(cell,'b',v);
      }
      const focus=box(results);
      add(focus,'small',x.timedOut?'PARTIAL / NO HANDOFF':'DECISION WINDOW');
      add(focus,'h3',x.best?.id??'No feasible option');
      add(focus,'p',deadline?'Review by '+deadline+' · UTC':'No reliable cutoff identified.');
      for(const a of x.best?.actions??[]) add(focus,'p',a.role+' · '+a.label+' · '+usd(a.cost)+' · '+a.source);
      add(focus,'p','Net = additional on-time units × assumed contribution − incremental cost. Excludes unquoted costs. No savings booked.');
      if(x.best&&!x.timedOut&&(!deadline||Date.parse(deadline)>=(data.demo?ctx.now:Date.now())))
        click(focus,'Draft preventive decision',()=>handoff(x,deadline));
      const pair=box(results,'split'),risk=box(pair),ideas=box(pair);
      add(risk,'h3','Disruption chain');
      for(const a of risks) {
        add(risk,'strong',a.site+' / '+a.title);add(risk,'p',a.detail+' · '+a.source);
      }
      if(!risks.length) add(risk,'p','No modeled disruption in this window.');
      add(ideas,'h3','Opportunities');
      for(const a of opportunities){add(ideas,'strong',a.title);add(ideas,'p',a.detail);}
      if(!opportunities.length) add(ideas,'p','No supported alternative.');
      const delay=box(results);
      add(delay,'h3','Cost of waiting');
      add(delay,'p','Alternatives are recalculated at each delay. A later option can cost less. Compare service as well as contribution.');
      for(const w of waits) {
        const line=box(delay,'wx-line');
        add(line,'strong',w.minutes===0?'Now':w.minutes+' min');
        add(line,'span',w.id+(w.closed?.length?' · closed '+w.closed.join(', '):''));
        add(line,'span',w.onTime==null?'Unknown':w.onTime+' on time');
        add(line,'span','Cost '+usd(w.cost));
        add(line,'span','Net '+usd(w.net));
        add(line,'span','Lost vs now '+usd(w.net!=null&&x.best?.net!=null?x.best.net-w.net:null));
      }
      const ask=add(delay,'form','','row'),q=add(ask,'input');
      q.placeholder='What if we wait 4 hours?';q.setAttribute('aria-label','Ask about a delay');
      add(ask,'button','Ask BARTA');const answer=add(delay,'p');answer.role='status';
      ask.onsubmit=e=>{
        e.preventDefault();
        const m=q.value.match(/^what if we wait (\d+) (minute|hour|day)s?\??$/i);
        const w=m&&waits.find(a=>a.minutes===Number(m[1])*({minute:1,hour:60,day:1440})[m[2].toLowerCase()]);
        answer.textContent=w?.onTime!=null?'Scenario '+w.id+' · '+w.onTime+' on time · net '+usd(w.net)+' · '+w.minutes+' minute row':'Unknown. Use a modeled interval in the table.';
      };
    }
    controls.oninput=()=>{stop();results.replaceChildren();status.textContent='Inputs changed. Recalculate before review.';};
    function run() {
      stop();results.replaceChildren();status.textContent='Comparing schedules…';
      const options={...(data.demo?recoveryDefaults():{}),...Object.fromEntries(inputs.map(([k,n])=>[k,n.valueAsNumber*(k==='lead'?1:100)]))};
      try {
        if(document.querySelector('#exercise')) return show({value:prevent(ctx,options)});
        worker=new Worker('/prevent-worker.js',{type:'module'});
        worker.onmessage=e=>show(e.data);
        worker.onerror=()=>show({error:'Unable to calculate. Check worker support.'});
        worker.postMessage({ctx,options});
        timer=setTimeout(()=>show({error:'Search timed out. Narrow the planning window.'}),15000);
      } catch(e) {show({error:e.message});}
    }
    controls.onsubmit=e=>{e.preventDefault();run();};
    if(data.demo) run();
    const horizon=box(parent);
    add(horizon,'h3','Forecast coverage · redispatch before intervention');
    for(const w of prediction.windows)
      add(horizon,'p',w.label+' / '+w.coverage+(w.demand==null?'':' · '+w.demand+' due · '+w.late+' at risk through '+new Date(w.end).toISOString()));
    add(horizon,'p','12 months / unsupported without longer validated history. Overlapping windows must not be summed.');
  } else add(parent,'p','Attach a future plan to evaluate risks and costs. History remains available below.');
  const history=box(parent);
  add(history,'h3','Forecast accuracy');
  if(data.demo) {add(history,'p','Separate synthetic validation series. Exercise decisions do not enter business history.');backtestPanel(history);return;}
  const msg=add(history,'p'),list=box(history,'stack');
  let busy=false;
  async function refresh(command) {
    if(busy) return;busy=true;list.inert=true;msg.textContent='Checking forecasts…';
    try {
      const res=await fetch('/api/forecasts',command?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...command,login:data.login})}:{cache:'no-store'});
      const reply=await res.json();list.replaceChildren();
      if(!res.ok) throw Error(reply.error);
      msg.textContent='First redispatch forecast per order · reported outcomes require dispatch evidence. Check entries before saving. Records are permanent.';
      if(ctx) click(list,'Freeze order forecasts',()=>refresh({action:'save',basis:ctx.basis,source:ctx.s}));
      if(reply.learning) learningPanel(box(list),reply.learning);
      valuePanel(list,reply.values,reply.checks??[]);
      if(reply.valueError) add(list,'p',reply.valueError);
      if(reply.learningError) add(list,'p',reply.learningError);
      add(list,'h3','Manager reports');
      showPair(add(list,'p'),reply.history);
      if(reply.history.length) backtestPanel(list,reply.history);
      for(const h of reply.history) {
        const item=box(list);
        add(item,'strong',h.id+' / '+h.forecast+' of '+h.qty+' predicted late');
        if(h.challenger) {
          add(item,'p',h.challenger.model+' · '+h.challenger.late+' predicted late under stress');
          const proof=add(item,'details');
          add(proof,'summary','Frozen scenario evidence');
          add(proof,'p','SHA-256 · '+h.challenger.evidence);
        }
        add(item,'p','Issued '+h.issued+' · due '+h.due);
        if(h.actual!=null) add(item,'p','Reported late '+h.actual+' · '+h.reporter+' / '+h.evidence);
        else if(Date.parse(h.due)<=Date.now()) {
          const form=add(item,'form','','row'),qty=field(form,'On-time units',null,h.qty),proof=add(form,'input');
          proof.placeholder='Dispatch reference';proof.required=true;proof.maxLength=160;proof.setAttribute('aria-label','Dispatch evidence');
          add(form,'button','Record observation');
          form.onsubmit=e=>{e.preventDefault();refresh({action:'observe',id:h.id,onTime:qty.valueAsNumber,evidence:proof.value});};
        }
      }
    } catch(e) {list.replaceChildren();msg.textContent=e.message;click(list,'Reload history',()=>refresh());}
    finally {list.inert=false;busy=false;}
  }
  refresh();
}
