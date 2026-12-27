import { sampleNetwork } from './twin-sample.js';
import { scheduleTwin, validateTwin, twinAt } from './twin.js';

function el(parent,tag,text='',cls='') {
  const n=document.createElement(tag);
  if(cls) n.className=cls;
  n.textContent=text;
  parent.append(n);
  return n;
}
function action(parent,label,fn) {
  const b=el(parent,'button',label);
  b.type='button';
  b.onclick=fn;
  return b;
}
function pick(parent,label,rows) {
  const select=el(el(parent,'label',label),'select');
  for(const [id,text] of rows) el(select,'option',text).value=id;
  return select;
}
function toggle(parent,label,on) {
  const c=el(el(parent,'label',label),'input');
  c.type='checkbox';
  c.checked=on;
  return c;
}
function amount(parent,label,max) {
  const n=el(el(parent,'label',label),'input');
  n.type='number'; n.value=0; n.min=0; n.max=max; n.step=1;
  return n;
}
function download(name,value) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function track(parent,horizon,bands) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 '+horizon+' 20');
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  for(const [a,b,color] of bands) {
    const rect=document.createElementNS(svg.namespaceURI,'rect');
    for(const [k,v] of Object.entries({x:a,y:0,width:b-a,height:20,fill:color})) rect.setAttribute(k,v);
    svg.append(rect);
  }
  parent.append(svg);
}

export function facilityTwin(root, workflow=null) {
  root.className='facility-twin';
  const header=el(root,'div','','ft-header');
  const title=el(header,'div');
  el(title,'small','B.A.R.T.A.   /   PRODUCTION PLANNING');
  el(title,'h2','Facility twin');
  action(header,'Sample JSON',()=>download('BARTA-Sample-Network.json',sampleNetwork()));
  const file=el(el(header,'label','Open local snapshot'),'input');
  file.type='file'; file.accept='.json,application/json';
  const message=el(root,'p','','ft-warning');
  message.setAttribute('role','alert');
  const body=el(root,'div');
  let pending=0;
  file.onchange=async()=>{
    const f=file.files[0]; if(!f) return;
    const token=++pending;
    body.replaceChildren();
    try {
      if(f.size>500000) throw Error('Choose a JSON file under 500 KB.');
      const s=JSON.parse(await f.text());
      if(token===pending) open(s);
    } catch(e) { if(token===pending) message.textContent=e instanceof SyntaxError?'Invalid JSON. Check the sample format.':e.message; }
    finally { if(token===pending) file.value=''; }
  };
  function open(source) {
    body.replaceChildren();
    validateTwin(source,workflow);
    message.textContent='';
    const clock=t=>new Date(Date.parse(source.start)+t*60000).toISOString().slice(5,16).replace('T',' ');
    const baseline=scheduleTwin(source,{network:false});
    el(body,'p',(source.sample?'Fictional sample':'Local scenario')+' · '+source.workspace+' · As of '+source.asOf+
      ' · '+clock(0)+' to '+clock(source.horizon)+' UTC');
    el(body,'small','Only the listed quantities are modeled. Production assumptions come from the snapshot. '+(workflow?
      'Sale references, deadlines and quantity limits checked against Workflow.':'Standalone mode · no live record checks.'));
    const controls=el(body,'div','','ft-controls');
    const machine=pick(controls,'Equipment',source.machines.map(m=>[m.id,m.id+' · '+m.operation]));
    const outage=amount(controls,'Down from start (min)',source.horizon);
    const absent=pick(controls,'Employee unavailable',[['','Full roster'],...source.people.map(p=>[p.id,p.id+' · '+p.site])]);
    const supply=pick(controls,'Incoming lot',source.lots.filter(l=>l.state==='confirmed').map(l=>[l.id,l.id+' · '+l.po]));
    const delay=amount(controls,'Delivery delay (min)',10080);
    if (!supply.value) delay.disabled=supply.disabled=true;
    const expiring=source.people.flatMap(p=>p.skills.filter(q=>q.passed && q.until<source.horizon)
      .map(q=>[p.id+'/'+q.id,p.id+' · '+q.id]));
    const renewal=pick(controls,'What if renewed?',[['','No renewals'],...expiring]);
    renewal.disabled=!expiring.length;
    const held=pick(controls,'Quarantine lot',[['','No extra holds'],...source.lots.map(l=>[l.id,l.id])]);
    const network=toggle(controls,'Allow other sites',true);
    const inbound=toggle(controls,'Count confirmed arrivals',true);
    action(controls,'Reset scenario',()=>open(source));
    let minute=Math.min(100,source.horizon);
    const report=el(body,'div');
    function draw() {
      report.replaceChildren();
      if (![outage,delay].every(n=>n.value!=='' && n.validity.valid)) {
        message.textContent='Use whole minutes within the planning limits.'; return;
      }
      message.textContent='';
      const s=structuredClone(source);
      if (+outage.value) s.machines.find(m=>m.id===machine.value).down.push([0,+outage.value]);
      if (absent.value) s.people.find(p=>p.id===absent.value).shifts=[];
      if (+delay.value) s.lots.find(l=>l.id===supply.value).at+=+delay.value;
      if (renewal.value) {
        const [id,skill]=renewal.value.split('/');
        s.people.find(p=>p.id===id).skills.find(q=>q.id===skill).until=s.horizon;
      }
      if (held.value) s.lots.find(l=>l.id===held.value).state='hold';
      const options={network:network.checked,inbound:inbound.checked};
      const plan=scheduleTwin(s,options);
      const home=scheduleTwin(s,{...options,network:false});
      const gain=plan.onTime-home.onTime;
      const total=plan.onTime+plan.late+plan.unplanned;
      const bar=el(report,'div','','ft-summary');
      bar.setAttribute('role','status');
      el(bar,'small','ARRIVAL AT THE ORDER SITE   /   '+total+' UNITS');
      el(bar,'h3',plan.onTime+' on time · '+plan.late+' late · '+plan.unplanned+' unscheduled');
      el(bar,'p',network.checked ? (gain>0?'+' : '')+gain+' on time vs home sites under the same conditions. '+plan.moved+' transferred.' :
        'Home sites only. Alternate production is off.');
      el(bar,'small','Original home plan · '+baseline.onTime+' on time. Current home plan · '+home.onTime+' on time.');
      if (renewal.value) el(bar,'p','Hypothetical qualification extension · '+renewal.value+' through the window. Verify in Training before assigning.');
      const replay=el(report,'div','','ft-replay');
      const readout=el(replay,'b');
      const slider=el(el(replay,'label','Explore projected time'),'input');
      slider.type='range'; slider.min=0; slider.max=s.horizon; slider.value=minute;
      const state=el(replay,'p');
      const plants=el(report,'div','','ft-sites');
      function inspect() {
        minute=+slider.value;
        const snap=twinAt(s,plan,minute,options);
        readout.textContent=clock(minute)+' UTC';
        state.textContent=snap.waiting+' not started · '+snap.work+' in production · '+snap.transit+' in transit · '+snap.arrived+' arrived';
        plants.replaceChildren();
        for (const site of s.sites) {
          const box=el(plants,'div');
          const jobs=plan.jobs.filter(j=>j.site===site.id);
          const units=jobs.reduce((t,j)=>t+j.qty,0);
          el(box,'small',site.id+' · '+site.name);
          el(box,'b',units+' units planned');
          for(const m of snap.machines.filter(x=>x.site===site.id)) {
            el(box,'p',m.id+' · '+(m.job?m.job.employee+' / '+m.job.order:m.state),m.state==='Down'?'ft-warning':'');
          }
          const balances=new Map();
          for (const l of snap.lotState.filter(x=>x.site===site.id)) balances.set(l.part,(balances.get(l.part)||0)+l.available);
          el(box,'small','Balance · '+([...balances].map(([key,n])=>key+' '+n).join(' / ')||'No lots'));
        }
      }
      slider.oninput=inspect;
      inspect();
      const layout=el(report,'div','','ft-grid');
      const schedule=el(layout,'div','','ft-block');
      el(schedule,'h3','Production schedule');
      el(schedule,'small','UTC · '+clock(0)+' → '+clock(s.horizon));
      el(schedule,'p','Teal = production · Amber = downtime · Gray = booked');
      for(const m of s.machines) {
        const steps=plan.jobs.flatMap(j=>j.steps.filter(x=>x.machine===m.id).map(x=>({...x,order:j.order}))).sort((a,b)=>a.start-b.start);
        const item=el(schedule,'details');
        el(item,'summary',m.id+' · '+m.operation+' · '+steps.length+' runs');
        el(item,'p','Needs '+m.skill+' · '+m.minutes+' min per unit');
        for(const [a,b] of m.down) el(item,'small','Down '+clock(a)+' – '+clock(b));
        for(const [a,b] of m.reserved) el(item,'small','Booked '+clock(a)+' – '+clock(b));
        for(const x of steps) el(item,'small',x.order+' · '+x.employee+' · '+clock(x.start)+' – '+clock(x.end));
        track(schedule,s.horizon,[...m.reserved.map(([a,b])=>[a,b,'#84989d']),...m.down.map(([a,b])=>[a,b,'#d48a2a']),
          ...steps.map(x=>[x.start,x.end,'#087972'])]);
      }
      const commitments=el(layout,'div','','ft-block');
      el(commitments,'h3','Order impact');
      for(const [i,o] of plan.orders.entries()) {
        const d=el(commitments,'details');
        el(d,'summary',o.id+' · '+o.onTime+'/'+o.qty+' on time');
        el(d,'p',o.item+' · Due '+clock(o.due)+' UTC · '+o.moved+' transferred');
        el(d,'small','Home only '+home.orders[i].onTime+' on time · Selected '+o.late+' late and '+o.unplanned+' unscheduled');
        for(const issue of o.failures) el(d,'p',issue,'ft-warning');
        for(const j of plan.jobs.filter(j=>j.order===o.id)){
          el(d,'b',j.qty+' × '+j.site+(j.lane?' → '+j.destination+' via '+j.lane:'')+' · Arrive '+clock(j.arrival));
          el(d,'small',j.draws.map(x=>x.lot+' × '+x.qty).join(' · '));
          for(const x of j.steps) el(d,'small',x.machine+' / '+x.employee+' · '+clock(x.start)+' – '+clock(x.end));
        }
      }
      el(commitments,'h3','Transfer lanes');
      for(const lane of plan.lanes) el(commitments,'p',lane.id+' · '+lane.used+'/'+lane.limit+' units · '+lane.minutes+' min'+(lane.confirmed?'':' · unavailable'));
      const roster=el(layout,'div','','ft-block');
      el(roster,'h3','People and qualifications');
      for(const p of s.people){
        const d=el(roster,'details');
        const steps=plan.jobs.flatMap(j=>j.steps.filter(step=>step.employee===p.id)).sort((a,b)=>a.start-b.start);
        el(d,'summary',p.id+' · '+p.site+' · '+(p.shifts.length?steps.length+' runs':'Absent'));
        for(const q of p.skills) el(d,'p',q.id+' · '+(q.passed?clock(q.from)+' – '+clock(q.until):'not passed'));
        for(const [a,b] of p.shifts) el(d,'small','Shift '+clock(a)+' – '+clock(b));
        for(const [a,b] of p.reserved) el(d,'small','Booked '+clock(a)+' – '+clock(b));
        for(const x of steps) el(d,'small',x.machine+' · '+clock(x.start)+' – '+clock(x.end));
      }
      const stock=el(layout,'div','','ft-block');
      el(stock,'h3','Stock and deliveries');
      for(const l of plan.lots) {
        const d=el(stock,'details');
        const excluded=l.state!=='stock' && !(l.state==='confirmed' && inbound.checked && l.at<=s.horizon);
        el(d,'summary',l.id+' · '+l.part+' · '+(excluded?'excluded':l.used+' used'));
        el(d,'p',l.site+' · '+l.qty+' total · '+l.reserved+' reserved · '+l.free+' unassigned');
        el(d,'small',[l.state,l.vendor,l.po,clock(l.at)+' UTC'].filter(Boolean).join(' · '));
      }
      el(report,'p','Earliest feasible arrival, due dates first. A projected delivery can slip. Check commitments before acting. No records or reservations are changed.');
      action(report,'Export plan JSON',()=>download('BARTA-Twin-Plan.json',{version:1,hypothetical:true,assumptions:{renewal:renewal.value,quarantine:held.value,absent:absent.value,delayedLot:supply.value,delay:+delay.value,machine:machine.value,outage:+outage.value},scenario:s,options,homeOnTime:home.onTime,plan}));
    }
    controls.oninput=draw;
    draw();
  }
  if (!workflow || workflow.demo) {
    try { open(sampleNetwork()); } catch(e) { message.textContent=e.message; }
  } else message.textContent='Open a current planning file for this workspace. The sample JSON shows the format. Files stay in this browser tab.';
}
