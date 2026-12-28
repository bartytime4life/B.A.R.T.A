import {runStep,floorEstimate} from './run-events.js';

import {scheduleTwin} from './twin.js';

export function crewScenario(source,register) {
  if(source.workspace!==register.site||source.sample!==false) throw Error('Use a planning snapshot for this workspace.');
  const before=scheduleTwin(source),s=structuredClone(source),origin=Date.parse(s.start);
  for(const r of register.runs) {
    if(!r.crew||r.state==='Cancelled') continue;
    if(s.orders.some(o=>o.id===r.demand)) throw Error('Remove assigned demand from the remaining queue.');
    const {stock,start,end,team}=r.crew;
    const lot=s.lots.find(l=>l.id===stock.lot&&l.site===r.facility&&l.part===stock.sku);
    if(lot?.state!=='stock'||lot.qty!==stock.opening||source.lots.find(l=>l.id===lot.id).reserved)
      throw Error('Use the unreserved opening lot for '+r.id);
    lot.reserved+=r.state==='Complete'?r.consumed:stock.reserve;
    if(r.state==='Complete') continue;
    const a=Math.max(0,Math.floor((start-origin)/60000)),b=Math.min(s.horizon,Math.ceil((end-origin)/60000));
    if(a>=b) continue;
    for(const t of team) {
      const m=s.machines.find(x=>x.site===r.facility&&x.id===t.asset);
      const p=s.people.find(x=>x.site===r.facility&&x.id===t.operator);
      if(m?.skill!==t.skill||!p?.shifts.some(([l,h])=>l<=a&&b<=h)||
        !p.skills.some(q=>q.id===t.skill&&q.passed&&q.from<=a&&b<=q.until)||
        [...m.down,...m.reserved,...p.reserved].some(([l,h])=>l<b&&a<h))
        throw Error('Check calendars and skills for '+r.id);
      m.reserved.push([a,b]);p.reserved.push([a,b]);
    }
  }
  return {before,after:scheduleTwin(s)};
}

export function floorExercise(mining=false) {
  const id=mining?'RUN-52':'RUN-17',at=Date.UTC(2026,11,22,8);
  const fields={facility:mining?'Mill':'Plant',asset:mining?'Screen-3':'M-1',operator:'OP-21',
    job:mining?52:17,demand:mining?'DS-7052':'DS-7073',sale:mining?'SO-7052-abcd1234':'SO-7012-abc01234',
    rates:{sku:mining?'SALT':'STEEL',hour:21000,kwh:15,material:5000,fixed:20000,revenue:185000},
    units:10,skill:mining?'Screening':'Forming'};
  return [
    [0,'plan',fields,'Confirmed order'],
    [1,'clear',{clearance:'QUAL-42',until:at+12*3600000},'Shift clearance reviewed'],
    [5,'start',{},'Shift opened'],
    [6,'issue',{ref:'ISSUE-9',sku:mining?'SALT':'STEEL',lot:'LOT-43',units:9},'First withdrawal'],
    [65,'output',{good:6,scrap:0,reworked:0,wh:900000},'First count'],
    [65,'pause',{},'Maintenance inspection'],
    [95,'start',{},'Return to service reviewed'],
    [96,'issue',{ref:'ISSUE-10',sku:mining?'SALT':'STEEL',lot:'LOT-44',units:1},'Additional material'],
    [155,'output',{good:4,scrap:1,reworked:1,wh:1100000},'Final count'],
    [155,'inspect',{},'Inspection requested'],
    [160,'hold',{ref:'QA-221'},'Check measurement'],
    [165,'recheck',{ref:'QA-222'},'Recheck documented'],
    [170,'pass',{ref:'QA-223'},'Inspection accepted'],
    [175,'receive',{ref:'FG-82',lot:'FIN-17',units:10},'Finished receipt confirmed']
  ].map(([minutes,action,fields,reason],i)=>({id,action,fields,reason,key:'demo-'+i,login:'alex',at:at+minutes*60000}));
}

export function runFloor(parent,data) {
  const el=(p,tag,text='',cls='')=>{
    const node=document.createElement(tag);node.textContent=text;node.className=cls;p.append(node);return node;
  };
  const box=(p,cls='card')=>el(p,'section','',cls);
  const button=(p,text,fn)=>{const b=el(p,'button',text);b.type='button';b.onclick=fn;return b;};
  const hero=box(parent,'mast');
  el(hero,'small',data.demo?'Disconnected shift exercise':'Manager register · '+data.site);
  el(hero,'h2','Production floor');
  el(hero,'p','Record observed work only. Verify qualifications, machine clearance and inventory in the owning systems. No equipment commands or stock postings.');
  const actions=box(parent,'row'),status=el(parent,'p'),content=box(parent,'stack');
  status.role='status';
  let current,busy=false;
  async function load(cmd) {
    if(busy) return;
    busy=true;content.inert=true;actions.inert=true;
    try {
      const res=await fetch('/api/production-runs',cmd?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd)}:{cache:'no-store'});
      const v=await res.json();
      if(!res.ok) throw Error(v.error||'Review register.');
      current=v;draw(v);
      status.textContent='Revision '+v.version+' · refresh before recording shared work.';
    } catch(error) {
      status.textContent=error.message+' Refresh to check whether the event was recorded.';
    } finally {busy=false;content.inert=false;actions.inert=false;}
  }
  function record(p,r,action,label,inputs={}) {
    const detail=el(p,'details');el(detail,'summary',label);
    const form=el(detail,'form','','row'),fields={};
    function field(name,type) {
      const node=el(el(form,'label',name+' '),'input');
      node.type=type;node.required=true;node.maxLength=120;
      if(type==='number') {node.min=0;node.step=1;}
      return node;
    }
    for(const [name,type] of Object.entries(inputs)) fields[name]=field(name,type);
    const rates={};
    if(action==='plan') {
      const options=el(form,'details');el(options,'summary','Optional USD plan · amounts in cents');
      for(const [key,label] of Object.entries({sku:'Material SKU',material:'Cost per issued unit',hour:'Loaded labor and machine per hour',
        kwh:'Cost per kWh',fixed:'Fixed cost per run',revenue:'Planned revenue'})) {
        const input=el(el(options,'label',label+' '),'input');input.type=key==='sku'?'text':'number';
        if(key!=='sku') {input.min=0;input.step=1;}
        rates[key]=input;
      }
    }
    const reason=field('Reason or evidence','text');
    const submit=el(form,'button','Record '+label.toLowerCase());submit.type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      const values={};
      for(const [name,n] of Object.entries(fields)) values[name]=n.type==='number'?n.valueAsNumber:
        n.type==='datetime-local'?new Date(n.value).getTime():n.value.trim();
      if(action==='plan') {
        if(Object.values(rates).some(x=>x.value)) {
          if(Object.values(rates).some(x=>!x.value)) {status.textContent='Fill every plan field or leave all empty.';return;}
          values.rates=Object.fromEntries(Object.entries(rates).map(([k,x])=>[k,k==='sku'?x.value.trim():x.valueAsNumber]));
        }
        if(current.managed) values.approval=current.preview?.fingerprint;
        Object.assign(values,{sale:r.sale,demand:r.demand,units:r.units});
        r.id=values.id;delete values.id;
      }
      if(action==='handoff') values.approval=current.preview?.fingerprint;
      const key=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      load({site:data.site,login:data.login,version:current.version,id:r.id,action,key,reason:reason.value.trim(),fields:values});
    };
  }
  function crewCard(c,crew,run) {
    const section=box(c);
    if(crew.proof) {
      const proof=run?.logs.findLast(l=>l.resources)?.resources??crew.proof;
      el(section,'strong','Last resource review · '+new Date(proof.review).toISOString());
      el(section,'p','Maintenance #'+proof.through+' · Purchasing #'+proof.revision+' · '+proof.qty+' in '+crew.stock.bin+' · '+proof.matched+' matched across this lot');
      for(const m of run?.materials??[]) el(section,'p','Purchasing issue job '+m.ref+' · '+m.units+' '+crew.stock.unit);
      if(proof.issues) el(section,'p','Matched physical issues · FIFO $'+(-proof.issues.reduce((n,i)=>n+i.fifo,0)/100).toFixed(2)+' · average $'+(-proof.issues.reduce((n,i)=>n+i.average,0)/100).toFixed(2));
      if(run?.state==='Paused') el(section,'p','Review the interruption and renew clearance before restart.');
    }
    el(section,'small','Crew window · '+crew.review);
    el(section,'p',new Date(crew.start).toISOString()+' → '+new Date(crew.end).toISOString());
    for(const t of crew.team) el(section,'p',t.operator+' → '+t.asset+' · '+t.skill);
    const stock=crew.stock,used=run?.consumed??0,free=['Cancelled','Complete'].includes(run?.state);
    el(section,'strong',stock.sku+' / '+stock.lot+' · '+used+' consumed · '+(free?0:stock.reserve-used)+' reserved');
    el(section,'p','Local projection · '+stock.perUnit+' per good or scrap unit. Confirm physical movements in Purchasing.');
    if(run&&!crew.handoff) {
      for(const interval of run.intervals.filter(x=>x.team)) {
        el(section,'p',interval.review+' · '+((interval.end-interval.start)/60000).toFixed(1)+' min · '+
          interval.team.map(t=>t.operator+' on '+t.asset).join(', '));
      }
      if(crew.after) el(section,'p','Handoff from '+crew.after+' · '+(run.units-run.good)+' units remaining. Original rate forecast withheld.');
      const elapsed=run.intervals.reduce((n,x)=>n+(x.end-x.start)*(x.team??crew.team).length,0);
      el(section,'p',(elapsed/3600000).toFixed(2)+' labor hours across closed intervals');
    }
  }
  function draw(v) {
    content.replaceChildren();
    const metrics=box(content,'metrics');
    for(const [label,value] of [['Runs',v.runs.length],['Running',v.runs.filter(r=>r.state==='Running').length],
      ['Quality holds',v.runs.filter(r=>r.state==='Quality hold').length],['Completed',v.runs.filter(r=>r.state==='Complete').length]]) {
      const cell=box(metrics);el(cell,'small',label);el(cell,'b',value);
    }
    const grid=box(content,'grid');
    for(const r of v.runs.slice().reverse()) {
      const c=box(grid,'card '+(r.state==='Quality hold'?'wx-watch':'wx-base'));
      el(c,'small',r.facility+' / '+r.id+' · '+r.state);
      el(c,'h3',r.good+' of '+r.units+' good units');
      const bar=el(c,'progress');bar.max=r.units;bar.value=r.good;bar.setAttribute('aria-label','Good units');
      el(c,'p',r.sale+' → '+r.demand+' → Job '+r.job);
      if(r.crew) crewCard(c,r.crew,r);
      else el(c,'p',r.operator+' · '+r.skill+' · '+r.asset);
      if(r.until) el(c,'p','Clearance '+r.clearance+' through '+new Date(r.until).toISOString());
      const ms=r.intervals.reduce((n,x)=>n+x.end-x.start,0)+(r.state==='Running'?Math.max(0,v.now-r.start):0);
      el(c,'strong',Math.round(ms/60000)+' active min · '+r.wh/1000+' kWh');
      el(c,'p',r.scrap+' scrap · '+r.reworked+' reworked');
      for(const m of r.materials) el(c,'p',m.ref+' · '+m.lot+' · '+m.units+' × '+m.sku);
      const estimate=floorEstimate(r,v.now??Date.now());
      if(estimate) {
        const usd=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
        const cost=box(c,'card '+(estimate.margin<0?'wx-watch':'wx-base'));
        el(cost,'small','Estimated at last refresh');
        el(cost,'h3',usd(estimate.incurred)+' including fixed cost');
        el(cost,'p',usd(estimate.stock)+' issued · '+usd(estimate.time)+' time · '+usd(estimate.energy)+' energy · '+usd(r.rates.fixed)+' fixed');
        el(cost,'strong',estimate.forecast===null?'Awaiting good output':usd(estimate.forecast)+' at completion · '+usd(estimate.margin)+' projected result');
        el(cost,'p','Uses current variable cost per good unit and planned revenue of '+usd(r.rates.revenue)+'. Verify against Ledger.');
        const plan=el(cost,'details');el(plan,'summary','Rate assumptions');
        el(plan,'p',usd(r.rates.hour)+'/hour · '+usd(r.rates.kwh)+'/kWh · '+usd(r.rates.material)+' per '+r.rates.sku);
      } else if(r.rates) el(c,'p','Estimate unavailable. Check material, intervals and plan limits.');
      if(r.finished) el(c,'strong','Finished receipt '+r.finished.ref+' · '+r.finished.lot+' · inspection '+r.inspection);
      if(r.expired||r.state==='Running'&&r.until<=v.now) el(c,'p','Clearance expired during work. Pause and escalate for review.');
      if(!data.demo) {
        const rec=(action,label,fields)=>record(c,r,action,label,fields);
        if(r.state==='Paused'&&r.crew?.proof&&!r.expired&&r.good<r.units) {
          button(c,'Review next crew',()=>load({site:data.site,login:data.login,version:v.version,
            id:r.id,action:'previewHandoff',fields:{}}));
          if(v.preview?.handoff===r.id) {
            const next=box(c);
            el(next,'h4','Proposed shift · '+(r.units-r.good)+' units remaining');
            crewCard(next,v.preview,{consumed:r.consumed,logs:[],materials:[]});
            rec('handoff','Accept handoff');
          }
        }
        if(['Planned','Ready','Paused'].includes(r.state)) rec('clear','Confirm clearance (local expiry)',{clearance:'text',until:'datetime-local'});
        if(['Ready','Paused'].includes(r.state)&&r.until&&(!r.crew?.proof||!r.expired)) rec('start','Start interval');
        if(['Planned','Ready'].includes(r.state)&&!r.intervals.length) rec('cancel','Cancel plan');
        if(r.state==='Running') {
          rec('pause','Pause interval');
          if(!r.crew) rec('issue','Material issue',{ref:'text',sku:'text',lot:'text',units:'number'});
          rec('output','Incremental output',{good:'number',scrap:'number',reworked:'number',wh:'number'});
          rec('inspect','Send to inspection');
        }
        if(r.state==='Inspection') {rec('hold','Quality hold',{ref:'text'});rec('pass','Accept inspection',{ref:'text'});}
        if(r.state==='Quality hold') rec('recheck','Request reinspection',{ref:'text'});
        if(r.state==='Accepted') rec('receive','Confirm finished receipt',{ref:'text',lot:'text',units:'number'});
      }
    }
    if(!data.demo) {
      if(v.runs.some(r=>r.crew&&r.state!=='Cancelled')) {
        const card=box(content);
        el(card,'h3','Remaining orders · digital twin');
        el(card,'p','Local what-if only. Load a v1 snapshot before crew reservations with opening lots and remaining orders only. Manual runs excluded.');
        const input=el(card,'input'),result=el(card,'p');
        input.type='file';input.accept='.json';input.setAttribute('aria-label','Remaining order snapshot');
        result.setAttribute('role','status');
        input.onchange=async()=>{
          const file=input.files[0];
          if(!file||file.size>1000000) {result.textContent='Select JSON up to 1 MB.';return;}
          input.disabled=true;
          try {
            const {before,after}=crewScenario(JSON.parse(await file.text()),v);
            result.textContent='Units before → after reservations · '+['onTime','late','unplanned'].map(
              k=>k+' '+before[k]+' → '+after[k]).join(' · ');
          } catch(e) {result.textContent=e.message;}
          finally {input.disabled=false;}
        };
      }
      el(content,'h3','Confirmed demand');
      el(content,'p','Use stable run, asset and operator codes. Clearance requires a reviewed qualification and equipment record. Record energy in Wh and quantities as increments.');
      const open=v.orders.filter(o=>o.status==='confirmed'&&!v.runs.some(r=>r.demand===o.demand&&r.state!=='Cancelled'));
      for(const o of open) {
        const label=o.sale+' · '+o.demand+' × '+o.units;
        if(!v.managed) record(content,o,'plan',label,{id:'text',facility:'text',job:'number',asset:'text',operator:'text',skill:'text'});
        else {
          const card=box(content);el(card,'h4',label);
          button(card,'Check crew and lot',()=>load({site:data.site,login:data.login,version:v.version,
            action:'previewCrew',fields:{sale:o.sale,demand:o.demand,units:o.units}}));
          if(v.preview?.demand===o.demand) {
            crewCard(card,v.preview);
            record(card,o,'plan','Reserve reviewed slot',{id:'text',job:'number'});
          }
        }
      }
      if(!open.length) el(content,'p','No unassigned confirmed Sales demand. Check Desk publication.');
    }
    const history=box(content);el(history,'h3','Shift history · UTC');
    const logs=v.runs.flatMap(x=>x.logs).sort((a,b)=>b.at-a.at||b.seq-a.seq);
    for(const l of logs.slice(0,50)) el(history,'p',new Date(l.at).toISOString().slice(0,19).replace('T',' ')+' · '+l.id+' / '+l.action+' · '+l.login+' · '+l.reason);
  }
  if(!data.demo) {button(actions,'Refresh runs',()=>load());load();return;}
  let step=5;
  const scenario=el(actions,'select');scenario.setAttribute('aria-label','Shift scenario');
  for(const x of ['Forming line','Salt processing','Paired machines','Shift handoff']) el(scenario,'option',x);
  function replay() {
    const paired=scenario.selectedIndex>=2;
    const events=floorExercise(scenario.selectedIndex===1).filter(x=>!paired||x.action!=='issue'),runs=[];
    if(paired) {
      const first=events[0],start=first.at;
      first.fields.crew={review:'Simulated shift',start,end:start+4*3600000,
        team:[{operator:'OP-21',asset:'M-1',skill:'Forming'},{operator:'OP-22',asset:'M-2',skill:'Finishing'}],
        stock:{sku:'STEEL',lot:'LOT-43',perUnit:1,opening:20,reserve:12}};
      const crew=first.fields.crew;
      Object.assign(crew.stock,{bin:'Plant/B',unit:'each',trace:'TRC-1'});
      crew.proof={through:4,revision:10,review:start,qty:20,matched:0};
      events[4].reason='M-2 outage · pause both stations';
      events.splice(5,0,{...events[1],at:events[5].at,key:'demo-renew',reason:'M-2 returned · renewed clearance',
        resources:{through:6,revision:11,review:events[5].at,qty:14,matched:6}});
      events[8].resources={through:6,revision:12,review:events[8].at,qty:9,matched:11,
        issues:[{fifo:-30000,average:-29400},{fifo:-25000,average:-24500}]};
      events[8].reason='Simulated Purchasing issues matched · inspect';
      if(scenario.selectedIndex===3) {
        const next={...crew,facility:first.fields.facility,after:crew.review,review:'Relief shift',start:events[5].at,
          team:[crew.team[0],{operator:'OP-33',asset:'M-3',skill:'Finishing'}],proof:events[5].resources};
        events[5].reason='Relief crew clearance confirmed';
        events.splice(5,0,{...events[5],key:'demo-handoff',action:'handoff',fields:{crew:next},
          reason:'Supervisor transferred four unfinished units to the relief crew'});
      }
      events.forEach((x,i)=>x.seq=i+1);
    }
    step=Math.max(1,Math.min(step,events.length));
    for(const event of events.slice(0,step)) runStep(runs,event);
    status.textContent='Event '+step+' of '+events.length+' · '+events[step-1].reason;
    draw({runs,now:events[step-1].at});
  }
  scenario.onchange=replay;
  button(actions,'First event',()=>{step=1;replay();});
  button(actions,'Back one',()=>{step--;replay();});
  button(actions,'Next event',()=>{step++;replay();});
  button(actions,'Review hold',()=>{step=scenario.selectedIndex===2?10:11;replay();});
  button(actions,'Finish shift',()=>{step=14;replay();});
  replay();
}
