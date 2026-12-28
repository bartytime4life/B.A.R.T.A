import { facilityRecovery, recoveryDefaults, optimizeRecovery } from './optimizer.js';
import { investmentPanel } from './investment.js';

function labNode(parent,tag,text='',cls='') {
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
function labButton(parent,text,run) {
  const el=labNode(parent,'button',text);el.type='button';el.onclick=run;return el;
}
function labSelect(parent,title,choices) {
  const el=labNode(labNode(parent,'label',title),'select');
  for(const [value,label] of choices) labNode(el,'option',label).value=value;
  return el;
}
function labSave(name,value) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const labMoney=n=>n==null?'Unknown':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const labNames={hold:'Keep assignments',home:'Home sites',network:'Earliest arrival',balanced:'Qualification & load',
  freight:'Expedite',split:'Partial freight',alternate:'Alternate supplier',overtime:'Relief shift',truck:'Transfer'};
const labLabel=id=>id?id.split('+').map(x=>labNames[x]||x).join(' + '):'No eligible choice';

function labResults(box,r,input) {
  const {best,selectedPlan:plan,baseline,options:o}=r;
  const time=m=>new Date(Date.parse(r.start)+60000*m).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const hero=labNode(box,'section','','rl-winner');
  labNode(hero,'small',r.timedOut?'PARTIAL SEARCH · REVIEW ONLY':'BEST FOUND · REVIEW ONLY');
  labNode(hero,'h3',labLabel(best?.id));
  const metrics=labNode(hero,'div','','rl-grid');
  for(const [name,value] of [['Before disruption',r.original],['Hold',baseline.onTime],['On time',best?.onTime??'—'],['Extra cost',labMoney(best?.cost)]]) {
    const cell=labNode(metrics,'div');
    labNode(cell,'small',name);labNode(cell,'b',value);
  }
  labNode(hero,'p',r.validated+' validated schedules · '+r.ranked.length+' satisfy policy · '+Math.round(r.elapsed)+' ms. Search covers listed actions and dispatch rules only.');
  const policy={service:'Most on time, then least unscheduled, then lowest cost',cost:'Lowest cost, then most on time',margin:'Highest incremental contribution after cost',stable:'Keep assignments first, then maximize service',fastest:'Fewest unscheduled, then earliest last arrival'};
  labNode(box,'p',policy[o.profile]+'. Budget '+labMoney(o.budget)+(o.lock?' · protect all of '+o.lock:'')+'.');
  if(best) {
    labNode(box,'h3','Why this plan?');
    labNode(box,'p',best.units+' net additional on-time units versus holding · '+best.late+' late · '+best.unplanned+' unscheduled · '+best.moved+' transferred between plants.');
    for(const a of best.actions) labNode(box,'p',a.label+' · '+labMoney(a.cost)+' · ready '+time(a.ready));
    labNode(box,'p','Additional lane usage · '+best.extra+' units · '+labMoney(best.delivery)+'. Net contribution change '+labMoney(best.protectedCents)+' less '+labMoney(best.cost)+' = '+labMoney(best.net)+'.');
    labNode(box,'small','Uniform contribution per unit assumed. Expenses cover entered incremental quotes only. No revenue, penalties or realized savings inferred.');
    for(const order of plan.orders) {
      const prior=baseline.orders.find(x=>x.id===order.id);
      labNode(box,'p',order.id+' · '+prior.onTime+' → '+order.onTime+' of '+order.qty+' on time · '+order.unplanned+' unscheduled');
    }
    const stages=labNode(box,'details');
    labNode(stages,'summary','Inspect scheduled batches and materials');
    const slider=labNode(labNode(stages,'label','Show through minute '),'input');
    slider.type='range';slider.min=0;slider.max=r.horizon;slider.value=r.horizon;
    const timeline=labNode(stages,'div');
    slider.oninput=()=>{
      timeline.replaceChildren();
      labNode(timeline,'b',time(+slider.value));
      for(const j of [...plan.jobs].sort((a,b)=>a.steps[0].start-b.steps[0].start)) {
        if(j.steps[0].start>+slider.value) continue;
        const card=labNode(timeline,'article');
        labNode(card,'b',j.site+' · '+j.order+' × '+j.qty+' · '+(j.arrival<=j.due?'on time':'late'));
        for(const op of j.steps) labNode(card,'p',op.machine+' / '+op.employee+' · '+time(op.start)+' · '+(op.end-op.start)+' min');
        labNode(card,'small',j.draws.map(d=>d.lot+' × '+d.qty).join(' / ')+' · arrival '+time(j.arrival));
      }
    };
    slider.oninput();
    const review=labNode(box,'details');
    labNode(review,'summary','Review package · human approval required');
    const tasks=[...best.actions.map(a=>({...a,deadlineUTC:time(a.deadline)})),
      {role:'Planning',label:'Reconcile every batch, employee, qualification and lane with current records'},
      {role:'Accounting',label:'Verify unit contribution, quotes and budget authority'},
      {role:'Sales',label:'Review outstanding customer quantities before making commitments'}];
    for(const t of tasks) labNode(review,'p',t.role+' · '+t.label+(t.source?' · '+t.source+' · latest modeled start '+t.deadlineUTC:''));
    labNode(review,'p','Recheck the snapshot and assumptions before review. Discard the package when sources change. Nothing is executed.');
    labButton(review,'Export private review',()=>labSave('recovery-review',{version:1,execution:false,input,result:r,tasks}));
  }
  labNode(box,'h3','Compare alternatives');
  labNode(box,'p',r.goal?'Least cost found for at least '+o.goal+' on time · '+labMoney(r.goal.cost)+' · '+labLabel(r.goal.id):
    'Target of '+o.goal+' not reached. Best eligible count '+(r.closest?.onTime??'unknown')+'.');
  labNode(box,'p',r.alternative?'With $500 more budget, '+labLabel(r.alternative.id)+' could reach '+r.alternative.onTime+' for '+labMoney(r.alternative.cost)+'.':'No higher service level found with another $500 in this search.');
  const filter=labSelect(box,'Show plans',[['frontier','Cost and service frontier'],['all','All eligible schedules']]);
  const chart=labNode(box,'div','','rl-chart');
  filter.onchange=()=>{
    chart.replaceChildren();
    const seen=new Set();
    for(const x of r.ranked) {
      const signature=[x.cost,x.onTime,x.unplanned].join('/');
      if(filter.value==='frontier' && (!r.frontier.includes(x.id)||seen.has(signature))) continue;
      seen.add(signature);
      const row=labNode(chart,'div','','rl-row');
      labNode(row,'b',labLabel(x.id));
      const bar=labNode(row,'meter');
      bar.max=baseline.orders.reduce((n,l)=>n+l.qty,0);bar.value=x.onTime;bar.setAttribute('aria-label',labLabel(x.id));
      labNode(row,'span',x.onTime+' on time · '+labMoney(x.cost)+' · '+x.unplanned+' unscheduled');
    }
  };
  filter.onchange();
  const delay=labNode(box,'div','','rl-delay');
  labNode(delay,'h3','Decision window');
  labNode(delay,'small','Same disruption evidence at every delay. Earlier unaffected jobs are frozen. Each row is a new proposal.');
  for(const x of r.timeline) labNode(delay,'p',(x.wait?x.wait+' min':'Now')+' · '+(x.onTime??'—')+' on time · '+labMoney(x.cost)+' · '+labLabel(x.id)+(x.expired.length?' · closed: '+x.expired.join(', '):'')+(x.partial?' · partial':''));
  if(r.incomplete) labNode(delay,'p','Time limit reached. Remaining comparisons unavailable.');
  const ask=labSelect(box,'Ask BARTA · recovery evidence',[['cost','Cheapest eligible plan?'],['goal','Best delivery count?'],['wait','What if we wait a day?'],['margin','Best net contribution?']]);
  const answer=labNode(box,'p');
  ask.onchange=()=>{
    const x={cost:[...r.ranked].sort((a,b)=>a.cost-b.cost)[0],goal:r.closest,wait:r.timeline.find(x=>x.wait===1440),
      margin:o.margin===null?null:[...r.ranked].sort((a,b)=>b.net-a.net)[0]}[ask.value];
    answer.textContent=x?.id?labLabel(x.id)+' · '+x.onTime+' on time · '+labMoney(x.cost)+' cost · '+labMoney(x.net)+' net.':'Insufficient evidence or no matching proposal.';
  };
  ask.onchange();
  const rejected=labNode(box,'details');
  labNode(rejected,'summary','Excluded alternatives ('+r.rejected.length+')');
  for(const x of r.rejected) labNode(rejected,'p',labLabel(x.id)+' · '+x.why);
}

export function recoveryPanel(parent,context=null) {
  const standalone=!context,demo=standalone||context.s.sample;
  const input=demo?null:{s:context.s,r:context.r,now:context.now};
  const root=labNode(parent,standalone?'section':'details','','rl-root');
  if(!standalone) labNode(root,'summary','Recovery Lab · compare proposals');
  const head=labNode(root,'div','','op-header');
  labNode(head,'small',demo?'FICTIONAL OPERATIONS   /   THREE FACILITIES':'MANAGER REVIEW   /   NO EXECUTION');
  labNode(head,'h2','Recovery Lab');
  labNode(head,'p',demo?'Balance a Salina outage, late Hutchinson frames and a short Emporia inspection window.':'Compare holding, rescheduling and one delayed lot on the current snapshot.');
  const defaults=recoveryDefaults();
  if(context && demo) {
    defaults.outage=context.r.open.includes('SLN-A');
    defaults.absent=context.options?.absent===true;
    defaults.delay=context.r.changes.length?72:0;
  }
  if(!demo) for(const key of ['margin','budget','lead','freight','laneRate']) defaults[key]=null;
  const form=labNode(root,'div');
  const grid=labNode(form,'div','','fc-fields');
  const inputs={},cash=new Set();
  function number(container,key,name,isMoney=false) {
    const el=labNode(labNode(container,'label',name),'input');
    el.type='number';el.min=0;el.step=isMoney?'0.01':'1';el.placeholder='Unknown';
    if(isMoney) cash.add(key);
    if(defaults[key]!==null) el.value=defaults[key]/(isMoney?100:1);
    inputs[key]=el;
  }
  function tick(container,key,name) {
    const el=labNode(labNode(container,'label',name+' '),'input');
    el.type='checkbox';el.checked=!!defaults[key];inputs[key]=el;
  }
  const profiles=labSelect(grid,'Priority',[['service','Customer commitments'],['cost','Lowest cost'],['margin','Protected contribution'],['fastest','Fastest completion'],['stable','Schedule stability']]);
  number(grid,'budget','Spending limit · USD',true);
  number(grid,'goal','Target on-time units');
  number(grid,'wait','Decision delay · minutes');
  const orders=demo?['DS-2003','DS-2002','DS-2004']:input.s.orders.map(x=>x.id);
  const lock=labSelect(grid,'Require complete order',[['','No order locked'],...orders.map(id=>[id,id])]);
  const lot=demo?null:labSelect(grid,'Expedite lot',input.r.changes.filter(c=>c.firstNeed!==null).map(c=>[c.lot,c.lot]));
  if(demo) {
    tick(grid,'outage','Salina press unavailable');
    tick(grid,'absent','Hutchinson inspector absent on shift 2');
    number(grid,'delay','Supplier delay · hours');
  }
  const advanced=labNode(form,'details');
  advanced.open=!demo;
  labNode(advanced,'summary','Quotes, resources and permitted actions');
  const fields=labNode(advanced,'div','','fc-fields');
  number(fields,'margin','Contribution per on-time unit · USD',true);
  number(fields,'laneRate','Per extra lane unit · USD',true);
  number(fields,'freight','Full expedite · USD',true);
  number(fields,'lead','Freight lead · minutes');
  if(demo) {
    for(const [k,label] of [['split','Partial expedite'],['overtime','Qualified relief shift'],['truck','Dedicated truck'],['alternate','Alternate frames']]) number(fields,k,label+' · USD',true);
    for(const [k,label] of [['transfer','Truck frames · max 8'],['frames','Salina free frames'],['limit','Hutchinson lane limit'],['demand','DS-2002 demand']]) number(fields,k,label);
  }
  for(const key of demo?['replan','truck','freight','split','alternate','overtime']:['replan','freight']) tick(fields,'exclude-'+key,'Exclude '+(labNames[key]||'replanning'));
  labNode(advanced,'p','Only modeled quotes count. Existing lane capacity is committed. No equipment purchase, payroll, safety exception or supplier contact is authorized.');
  const actions=labNode(root,'div','','op-controls');
  const status=labNode(root,'p');status.setAttribute('role','status');
  const box=labNode(root,'div');
  let worker,timer,resource;
  function stop(msg) {
    context?.onResult?.(null);
    clearTimeout(timer);worker?.terminate();worker=null;
    if(resource) URL.revokeObjectURL(resource);
    resource=null;box.replaceChildren();status.textContent=msg;
  }
  form.oninput=()=>stop('Inputs changed. Recalculate to review.');
  form.onchange=form.oninput;
  function run() {
    stop('Preparing alternatives…');
    try {
      const options={...defaults,disabled:[],profile:profiles.value,lock:lock.value,lot:lot?.value};
      for(const [key,el] of Object.entries(inputs)) {
        if(!el.validity.valid) throw Error('Check amounts and whole quantities.');
        if(key.startsWith('exclude-')) {if(el.checked) options.disabled.push(key.slice(8));continue;}
        options[key]=el.type==='checkbox'?el.checked:el.value===''?null:cash.has(key)?Math.round(el.valueAsNumber*100):el.valueAsNumber;
      }
      const embedded=document.getElementById('rl-worker');
      const receive=({data})=>{
        if(data.error) return stop(data.error);
        if(data.progress!==undefined) {status.textContent='Evaluating proposals · '+data.progress+'%';return;}
        stop('Calculation complete · review only');
        labResults(box,data.result,input);
        facilityPanel(box,data.result,input,context?.equipmentDisabled);
        context?.onResult?.(data.result);
        if(demo) labButton(box,'Save scenario',()=>labSave('recovery-scenario',{version:1,options}));
      };
      // Local-file browsers may disallow blob workers. The offline fixture
      // is bounded to three orders. Yield between each decision instead.
      function localReplay() {
        worker?.terminate();
        let cancelled=false;
        worker={terminate(){cancelled=true;}};
        const waits=[0,60,240,480,1440,4320,10080],timeline=[];
        let current;
        function next() {
          if(cancelled) return;
          try {
            if(!current) current=optimizeRecovery(null,options);
            else {
              const wait=waits[timeline.length];
              const x=wait===options.wait?current:optimizeRecovery(null,{...options,wait});
              const b=x.best;
              timeline.push({wait,id:b?.id,onTime:b?.onTime,cost:b?.cost,net:b?.net,
                expired:x.rejected.filter(e=>e.why==='Window closed').map(e=>e.id),partial:x.timedOut});
            }
            if(timeline.length===waits.length) return receive({data:{result:{...current,timeline,incomplete:false}}});
            receive({data:{progress:Math.round(100*timeline.length/waits.length)}});
            setTimeout(next,0);
          } catch(e) {stop(e.message);}
        }
        setTimeout(next,0);
      }
      timer=setTimeout(()=>stop('Search timed out. Reduce the workload and retry.'),12000);
      if(embedded && demo && (!navigator.onLine || typeof Worker==='undefined')) return localReplay();
      try {
        if(embedded) resource=URL.createObjectURL(new Blob([embedded.textContent],{type:'text/javascript'}));
        worker=resource?new Worker(resource):new Worker('/recovery-worker.js',{type:'module'});
        worker.onerror=e=>{
          if(embedded && demo) {e.preventDefault();localReplay();}
          else stop('Worker unavailable. Check browser support.');
        };
        worker.onmessage=receive;
        worker.postMessage({input,options});
      } catch(e) {
        if(embedded && demo) localReplay();
        else throw e;
      }
    } catch(e) {stop(e.message);}
  }
  labButton(actions,'Find Recovery Plans',run);
  labButton(actions,'Cancel search',()=>stop('Search cancelled.'));
  if(demo) {
    const file=labNode(labNode(actions,'label','Replay saved scenario '),'input');file.type='file';file.accept='.json';
    file.onchange=async()=>{
      stop('Loading scenario…');
      try {
        const f=file.files[0];if(!f||f.size>65536) throw Error();
        const {version,options}=JSON.parse(await f.text());
        if(version!==1||!Array.isArray(options.disabled)) throw Error();
        for(const [key,el] of Object.entries(inputs)) {
          if(key.startsWith('exclude-')) el.checked=options.disabled.includes(key.slice(8));
          else if(el.type==='checkbox') el.checked=options[key]===true;
          else el.value=options[key]===null?'':options[key]/(cash.has(key)?100:1);
        }
        profiles.value=options.profile;lock.value=options.lock;run();
      } catch {stop('Choose an exported version 1 recovery scenario.');}
    };
  }
  investmentPanel(root);
  if(standalone) run();
  else {
    const observer=new MutationObserver(()=>{if(!root.isConnected){stop('');observer.disconnect();}});
    observer.observe(document.body,{childList:true,subtree:true});
    if(context?.auto) {root.open=true;run();}
    root.closest('dialog')?.addEventListener('close',()=>{stop('');observer.disconnect();},{once:true});
  }
  return now=>{
    if(input && now!==input.now) {
      input.now=now;
      if(box.childElementCount || worker) stop('Feed refreshed. Recalculate for the new decision time.');
    }
  };
}

function facilityPanel(parent,result,input,disabled) {
  const open=result.baseline.orders.filter(o=>o.unplanned>0);
  if(!open.length||result.options.disabled.includes('replan')) return;
  const panel=labNode(parent,'details','','rl-facility');
  labNode(panel,'summary','Facility comparison · recover one order');
  if(disabled) {labNode(panel,'p','Maintenance feed unavailable. Check releases before comparing.');return;}
  labNode(panel,'p','Separate scenario starting from Hold. Keep surviving batches fixed. Use on-hand stock at each plant and ship finished units home on confirmed lanes. Other uncovered orders remain unresolved.');
  const order=labSelect(panel,'Uncovered demand',open.map(o=>[o.id,o.id+' · '+o.unplanned+' units']));
  const sites=input?.s.sites??[{id:'SLN'},{id:'HUT'},{id:'EMP'}];
  let boost;
  if(!input) {
    boost=labNode(labNode(panel,'label',' Simulate ten extra frames and ten wheels on hand at Hutchinson '),'input');
    boost.type='checkbox';boost.checked=true;
  }
  labNode(panel,'p','Incremental USD above normal production cost. Setup applies once per used plant. Exclude freight here. The lab’s per-unit lane charge, contribution, delay and budget apply.');
  const grid=labNode(panel,'div','','fc-fields');
  function price(label,example) {
    const field=labNode(labNode(grid,'label',label),'input');
    field.type='number';field.min=0;field.step='0.01';field.max=1000000;
    if(!input) field.value=example;
    field.placeholder='Unknown';
    return ()=>{
      if(!field.validity.valid) throw Error('Use nonnegative dollar amounts with at most two decimal places.');
      return field.value===''?null:Math.round(field.valueAsNumber*100);
    };
  }
  const fields=sites.map(({id},i)=>({site:id,setup:price(id+' setup',i?60:0),unit:price(id+' per unit',i?15:0)}));
  const output=labNode(panel,'div');
  output.setAttribute('role','status');
  const clear=()=>{output.textContent='Inputs changed. Compare again.';};
  panel.oninput=panel.onchange=clear;
  const compare=labButton(panel,'Compare facilities',()=>{
    output.replaceChildren();
    try {
      const quotes=fields.map(f=>({site:f.site,setup:f.setup(),unit:f.unit()}));
      const review=facilityRecovery(input,result.options,order.value,quotes,!!boost?.checked);
      const when=m=>new Date(Date.parse(review.start)+60000*m).toISOString().slice(0,16).replace('T',' ')+' UTC';
      const label=c=>c.id??'Automatic routing';
      const hero=labNode(output,'section','','rl-winner-facility');
      labNode(hero,'small',review.sample?'FICTIONAL · REVIEW ONLY':'SNAPSHOT · REVIEW ONLY');
      labNode(hero,'h3',review.winner?label(review.winner)+' · '+review.remaining+' units recovered on time':'No qualifying route');
      labNode(hero,'p',review.order+' → '+review.home+' · '+review.fixedUnits+' units retained · due '+when(review.due));
      if(review.winner) labNode(hero,'p',labMoney(review.winner.net)+' modeled contribution after '+labMoney(review.winner.cost)+' extra cost');
      labNode(output,'p','Highest modeled contribution among complete, on-time, nonnegative options within budget. Earlier arrival breaks ties. Check qualifications, releases, stock and quotes before approval.');
      for(const c of review.candidates) {
        const card=labNode(output,'details');
        labNode(card,'summary',label(c)+' · '+(c.units??0)+' of '+review.remaining+' on time · '+(c.reason?'Blocked':labMoney(c.net)+' net'));
        if(c.reason) labNode(card,'p',c.reason);
        if(!c.jobs?.length) continue;
        labNode(card,'p','Production '+labMoney(c.production)+' · freight '+labMoney(c.freight)+' · moved '+c.moved);
        for(const job of c.jobs) {
          labNode(card,'strong',job.qty+' units · '+job.site+' → '+job.destination+' · '+(job.lane??'local')+' · arrival '+when(job.arrival));
          labNode(card,'p',job.draws.map(d=>d.lot+' × '+d.qty).join(' · '));
          for(const step of job.steps) labNode(card,'p',step.operation+' · '+step.machine+' / '+step.employee+' · '+when(step.start)+' – '+when(step.end));
        }
      }
      labButton(output,'Export private facility comparison',()=>labSave('facility-comparison',review));
    } catch(e) {output.textContent=e.message;}
  });
  panel.insertBefore(compare,output);
}
