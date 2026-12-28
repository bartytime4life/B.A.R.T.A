import {custodyPanel} from './custody.js';
import {runFloor} from './run-floor.js';
import { fabricView } from './fabric-view.js';
import { historyView } from './history-view.js';
import { weatherPanel } from './weather.js';
import { monthPanel } from './month.js';
import { executionBoard } from './execution-board.js';
import { outcomeReport } from './execution-outcomes.js';
import { executionStory, executionProposal, offlineRegister } from './execution-replay.js';
import { executiveScene, executiveModel, execSearch, execReach, execScenes, execAnswer } from './executive-model.js';
import { executiveCapabilities } from './capabilities.js';
import { projectPulse } from './pulse.js';
import { recoveryPanel } from './recovery-view.js';

const deskRoot=document.querySelector('#executive');
const exerciseData=document.querySelector('#exercise');
function ex(parent,tag,copy='',cls='') {
  const node=document.createElement(tag);
  node.className=cls;node.textContent=copy;parent.append(node);
  return node;
}
function actEx(parent,text,fn,active) {
  const b=ex(parent,'button',text);
  b.onclick=fn;
  if(active!==undefined) b.setAttribute('aria-pressed',String(active));
  return b;
}
const exCash=n=>Number.isSafeInteger(n)?(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'Unknown';
const exBox=(p,cls='card')=>ex(p,'section','',cls);
function exMeter(p,label,n,total) {
  ex(p,'strong',label+' · '+n);
  const meter=ex(p,'progress');meter.max=Math.max(1,total);meter.value=n;meter.setAttribute('aria-label',label);
}
async function deskGet(url) {
  const res=await fetch(url,{cache:'no-store'});
  if(!res.ok) throw Error((await res.json()).error||'Manager sign-in required.');
  return res.json();
}
function showStory(p) {
  const intro=exBox(p,'card');
  ex(intro,'small','FICTIONAL REPLAY / SMOKY HILL CYCLES');
  ex(intro,'h3','Can we still meet the delivery promise?');
  ex(intro,'p','Explore a staffing change at three plants. Replay uses simulated managers and never writes to the execution register.');
  const form=ex(intro,'form','','row');
  const param=(name,value,max)=>{
    const el=ex(ex(form,'label',name+' '),'input');
    el.type='number';el.step=1;el.min=0;el.max=max;el.required=true;el.value=value;
    return el;
  };
  const budget=param('Budget · USD',650,10000),units=param('Delivered on time',9,38),cost=param('Final cost · USD',320,10000);
  ex(form,'button','Recalculate replay');
  const nav=exBox(intro,'row'),frame=exBox(p,'card');
  let steps,index=0;
  const back=actEx(nav,'Previous',()=>draw(index-1));
  const select=ex(nav,'select');select.setAttribute('aria-label','Replay stage');
  select.onchange=()=>draw(Number(select.value));
  const next=actEx(nav,'Next stage',()=>draw(index+1));
  actEx(nav,'Restart',()=>draw(0));
  function draw(i) {
    index=i;select.value=i;back.disabled=i===0;next.disabled=i===steps.length-1;
    frame.replaceChildren();
    const {label,text,decision:d}=steps[i];
    ex(frame,'small','STEP '+(i+1)+' OF '+steps.length);
    ex(frame,'h3',label).role='status';ex(frame,'p',text);
    if(!d) return;
    const row=exBox(frame,'metrics');
    for(const [name,value] of [['Decision',d.state],['On-time target',d.goal],['Estimate',exCash(d.projectedCents)],['Verified',d.tasks.filter(t=>t.state==='verified').length+'/'+d.tasks.length]]) {
      const tile=exBox(row);ex(tile,'small',name);ex(tile,'strong',value);
    }
    if(d.state==='closed') {
      for(const m of outcomeReport(d).metrics.slice(0,3))
        ex(frame,'p',m.label+' · expected '+m.forecast+' · reported scenario '+m.actual+' · difference '+m.delta);
    }
    for(const t of d.tasks) ex(frame,'p',t.team+' / '+t.owner+' · '+t.title+' — '+t.state);
  }
  function run() {
    try {
      steps=executionStory(100*budget.valueAsNumber,units.valueAsNumber,100*cost.valueAsNumber);
      select.replaceChildren();
      steps.forEach((s,i)=>{ex(select,'option',(i+1)+' · '+s.label).value=i;});
      draw(index);
    } catch(e) {frame.replaceChildren();ex(frame,'p',e.message).role='alert';}
  }
  form.onsubmit=e=>{e.preventDefault();run();};run();
}

let exEpoch=0;
async function startDesk(source=null) {
  const ticket=++exEpoch;
  deskRoot.replaceChildren();
  ex(deskRoot,'p','Checking workspace…').role='status';
  try {
    const data=exerciseData?JSON.parse(exerciseData.textContent):await deskGet('/api/executive');
    let context=null;
    if(data.demo) context=executiveScene(0);
    else if(source) {
      const {feed,workflow}=await deskGet('/api/pulse');
      context={supplierHistory:workflow.inbound?.supplierHistory,basis:workflow.executionBasis,s:source,r:projectPulse(source,feed,workflow),now:feed.now,equipmentDisabled:feed.equipmentDisabled};
    }
    if(ticket===exEpoch) drawDesk(data,context);
  } catch(e) {
    if(ticket!==exEpoch) return;
    delete deskRoot.dataset.account;deskRoot.replaceChildren();ex(deskRoot,'h1','Workspace unavailable');
    ex(deskRoot,'p',e.message).role='alert';
    actEx(deskRoot,'Reload without a plan',()=>startDesk());
    if(!exerciseData) ex(deskRoot,'a','Sign in to Workflow').href='/';
  }
}
function drawDesk(data,ctx) {
  deskRoot.dataset.account=data.login??'';
  let step=0,model=executiveModel(data,ctx),view=exerciseData&&data.transfers?'Transfers':exerciseData&&data.watch?'Prevention':'Overview',selected='',query='',depth=1;
  let proposal=null;
  const transport=exerciseData?offlineRegister():null;
  const tabs=['Overview','Production','Integration','History','Prevention','Decisions','Facilities','Evidence','Recovery','Execution','Transfers',...(data.demo?['Replay','30-day lab']:[]),'Suite','Briefing'];
  const scenes=[
    'Check the original plan. Six units already miss their commitment.',
    'PO-51 slips by 72 hours. Trace the material to customer orders.',
    'Press SLN-A goes offline while supply is late.',
    'E104 misses the second shift. Compare holding work with redispatch.',
    'Review competing deadlines and qualification coverage.',
    'Compare feasible proposals under a spending limit.',
    'Check the selected schedule, costs and remaining exceptions.',
    'Compare on-time units and see the cost of waiting.'
  ];
  function jump(tab) {
    view=tab;render();
    deskRoot.querySelector('h2').focus();
  }
  function trace(id) {selected=id;query=id;jump('Evidence');}
  function issueCard(parent,a) {
    const card=exBox(parent);
    ex(card,'small',a.role+' / '+(a.due||'Timing unknown'));
    ex(card,'h3',a.title);ex(card,'p',a.detail);
    const row=exBox(card,'row');
    for(const ref of a.refs) if(model.index.byId.has(ref)) actEx(row,ref,()=>trace(ref));
    if(a.id.startsWith('plan/')) actEx(row,'Explore recovery →',()=>jump('Recovery'));
  }
  function evidence(p) {
    const form=ex(p,'form','','row');
    const field=ex(form,'input');field.placeholder='Order, equipment, employee ID, status…';
    field.setAttribute('aria-label','Search evidence');field.value=query;
    const kind=ex(form,'select');kind.setAttribute('aria-label','Record type');
    ex(kind,'option','All types').value='';
    for(const t of [...new Set(dataTypes())].sort()) ex(kind,'option',t);
    function dataTypes(){return Array.from(model.index.byId.values(),r=>r.type);}
    const hops=ex(form,'select');hops.setAttribute('aria-label','Relationship depth');
    for(const n of [1,2,3,4]) ex(hops,'option',n+' links').value=n;
    hops.value=depth;
    const grid=exBox(p,'split'),hits=exBox(grid),graph=exBox(grid);
    function detail(id) {
      graph.replaceChildren();selected=id;
      const record=model.index.byId.get(id);
      if(!record) return;
      ex(graph,'small',record.owner+' / '+record.type);
      ex(graph,'h3',record.label);ex(graph,'strong',record.id+' · '+record.status);
      if(record.at) ex(graph,'p','Revision '+record.rev+' · '+record.at);
      const paths=execReach(model.index,id,depth);
      ex(graph,'p',paths.length+' related records · links show associations, not causation.');
      for(const path of paths.slice(0,60)) {
        const row=exBox(graph,'path');
        ex(row,'span',path.slice(0,-1).join(' › ')+' › ');
        actEx(row,path.at(-1),()=>trace(path.at(-1)));
      }
      if(paths.length>60) ex(graph,'p','Showing 60 nearest records. Choose a neighbor to continue.');
    }
    function find() {
      query=field.value;
      const rows=execSearch(model.index,query,kind.value);
      hits.replaceChildren();ex(hits,'small',rows.length+' matches · first 50');
      for(const r of rows.slice(0,50)) actEx(hits,r.id+' · '+r.label,()=>detail(r.id));
      detail(rows[0]?.id);
    }
    field.oninput=kind.onchange=find;
    form.onsubmit=e=>{e.preventDefault();find();};
    hops.onchange=()=>{depth=Number(hops.value);detail(selected);};
    find();
  }
  function render() {
    deskRoot.replaceChildren();
    const head=exBox(deskRoot,'mast');
    ex(head,'small','B.A.R.T.A.   /   '+(data.demo?'FICTIONAL EXERCISE':'PRIVATE · MANAGER'));
    ex(head,'h1','Executive Command Center');
    ex(head,'p',data.name+'  /  Books '+data.today+(ctx?'  /  Plan '+ctx.s.start:'  /  No plan attached'));
    const tools=exBox(head,'row');
    if(!exerciseData) {
      ex(tools,'a','Workflow ↗').href='/';
      actEx(tools,'Refresh & clear plan',()=>startDesk());
    }
    if(data.demo) {
      const strip=exBox(head,'rail');
      execScenes.forEach((s,i)=>actEx(strip,(i+1)+'  '+s,()=>{
        step=i;ctx=executiveScene(i);model=executiveModel(data,ctx);query='';
        jump(i>=5?'Recovery':i===4?'Decisions':'Overview');
      },step===i));
      ex(head,'p',scenes[step],'story').role='status';
    } else {
      const file=ex(ex(tools,'label','Attach future plan · JSON ≤ 1 MiB '),'input');
      file.type='file';file.accept='.json';
      file.onchange=async()=>{
        const f=file.files[0];if(!f) return;
        try {
          if(f.size>1048576) throw Error();
          const plan=JSON.parse(await f.text());
          if(file.isConnected) startDesk(plan);
        } catch {if(file.isConnected){startDesk();window.alert('Select a valid JSON plan under 1 MiB.');}}
      };
    }
    const nav=ex(deskRoot,'nav','','row');
    for(const tab of tabs) actEx(nav,tab,()=>jump(tab),view===tab);
    const p=exBox(deskRoot,'page');
    ex(p,'h2',view).tabIndex=-1;
    const {alerts,ideas,facilities,prediction}=model;
    const r=ctx?.r;
    if(['Overview','Briefing'].includes(view)) {
      if(view==='Overview') {
        const links=exBox(p,'row');
        actEx(links,'Explore early warnings →',()=>jump('Prevention'));
        actEx(links,'Review assignments →',()=>jump('Execution'));
        if(data.demo) actEx(links,'Run 15-stage exercise →',()=>jump('Replay'));
      }
      const metrics=exBox(p,'metrics');
      for(const [label,value,note] of [
        ['Decision groups',alerts.length,'Workflow & planning'],
        ['On time',r?.plan.onTime??'—','Redispatch · units'],
        ['Open outages',ctx?.equipmentDisabled?'—':r?.open.length??'—',ctx?.equipmentDisabled?'Feed disabled':'Plan equipment'],
        ['Approved open',exCash(data.finance?.approvedOpenCents),'Payables · excludes forecasts']]) {
        const cell=exBox(metrics);ex(cell,'small',label);ex(cell,'b',value);ex(cell,'span',note);
      }
      const pair=exBox(p,'split');
      const left=exBox(pair,'stack');
      ex(left,'h3','Review first');
      for(const a of alerts.slice(0,view==='Overview'?2:alerts.length)) issueCard(left,a);
      if(!alerts.length) ex(left,'p','No open groups in available evidence. Check coverage below.');
      const side=exBox(pair);
      if(r) {
        ex(side,'small','SERVICE / ON-TIME UNITS');
        const total=r.orders.reduce((n,o)=>n+o.qty,0);
        for(const [label,n] of [['Original',r.base.onTime],['Hold after disruption',r.hold],['Redispatch',r.plan.onTime]]) exMeter(side,label,n,total);
        ex(side,'p',total+' units requested · '+r.plan.late+' late · '+r.plan.unplanned+' unscheduled');
        actEx(side,'Compare recovery plans →',()=>jump('Recovery'));
      } else ex(side,'p','Attach a validated future plan for facility, risk and recovery views. Missing planning data is unknown.');
      ex(side,'h3','Source coverage');
      for(const f of data.feeds) ex(side,'p',f.id+' · '+f.state+' · '+(f.latest||'time unknown'));
      ex(side,'p','Snapshot checked '+new Date(data.checked).toISOString()+'. Refresh before decisions.');
      if(view==='Briefing') actEx(p,'Print private briefing',()=>window.print());
    }
    if(view==='Decisions'||view==='Briefing') {
      if(view==='Decisions') {
        const filter=ex(p,'select');filter.setAttribute('aria-label','Responsible team');
        ex(filter,'option','All teams').value='';
        for(const role of new Set(alerts.map(a=>a.role))) ex(filter,'option',role);
        const queue=exBox(p,'grid');
        filter.onchange=()=>{queue.replaceChildren();for(const a of alerts) if(!filter.value||filter.value===a.role) issueCard(queue,a);};
        filter.onchange();
      }
      ex(p,'h3','Opportunities');
      const options=exBox(p,'grid');
      for(const i of ideas) {const card=exBox(options);ex(card,'strong',i.title);ex(card,'p',i.detail);}
      if(!ideas.length) ex(options,'p','No opportunities established from this snapshot.');
      if(prediction) {
        ex(p,'h3','Risk Radar · forecast coverage');
        const windows=exBox(p,'grid');
        for(const w of prediction.windows) {
          const card=exBox(windows);ex(card,'small',w.label+' / '+w.coverage);
          ex(card,'p',w.coverage==='unknown'?'Beyond the plan':w.demand+' due · '+w.late+' late');
        }
      }
    }
    if(view==='Facilities') {
      const grid=exBox(p,'grid');
      for(const site of facilities) {
        const card=exBox(grid);ex(card,'small',site.id+' / '+(ctx.equipmentDisabled?'Outages unknown':site.down+' open outages'));
        ex(card,'h3',site.name);exMeter(card,'Scheduled units',site.units,Math.max(...facilities.map(f=>f.units)));
        for(const [label,key,ids] of [['Equipment','machine',site.machines],['Assigned staff','person',site.crew],['Orders','order',site.orders]]) {
          ex(card,'h4',label);const row=exBox(card,'row');
          for(const id of ids) actEx(row,id,()=>trace('Plan/'+key+'/'+id));
          if(!ids.length) ex(row,'span','None in plan');
        }
      }
    }
    if(view==='Evidence') {
      const ask=exBox(p);
      ex(ask,'small','Ask BARTA / record lookup');
      ex(ask,'p','Local status and owner lookup only. Include one exact ID. No external AI.');
      const form=ex(ask,'form','','row');
      const q=ex(form,'input');q.placeholder=data.demo?'Who owns PO-4002?':'Enter a record ID';
      q.setAttribute('aria-label','Ask about a record');
      ex(form,'button','Look up');
      const reply=ex(ask,'div');reply.role='status';
      form.onsubmit=e=>{
        e.preventDefault();
        const a=execAnswer(model.index,q.value);
        reply.replaceChildren();ex(reply,'p',a.status+' · '+a.text);
        if(a.id) actEx(reply,'Source · '+a.id,()=>trace(a.id));
      };
      ex(p,'h3','Trace evidence');evidence(p);
    }
    if(view==='Recovery'&&ctx) {
      if(step===7) {
        ex(p,'h3','Exercise timeline · default assumptions');
        const chart=exBox(p,'grid');
        for(let i=0;i<=3;i++) {
          const scenario=executiveScene(i).r;
          const card=exBox(chart);
          ex(card,'small',execScenes[i]);
          exMeter(card,'Hold',scenario.hold,38);
          exMeter(card,'Rescheduled',scenario.plan.onTime,38);
        }
        ex(p,'p','The absence changes the staffing baseline. Lab edits below apply only to the proposal.');
      }
      const result=exBox(p,'card');
      ex(result,'p','Review only · calculate alternatives below.');
      const lab=exBox(p,'ops-pulse');
      recoveryPanel(lab,{...ctx,auto:data.demo,onResult:x=>{
        if(!lab.isConnected) return;
        result.replaceChildren();
        if(!x?.best) {ex(result,'p','No current recommendation. Check inputs and search status.');return;}
        ex(result,'small','LAB SETTINGS / '+(x.timedOut?'PARTIAL':'REVIEW ONLY'));
        const total=x.selectedPlan.orders.reduce((n,o)=>n+o.qty,0);
        for(const [l,n] of [['Original',x.original],['Hold',x.baseline.onTime],['Best found',x.best.onTime]]) exMeter(result,l,n,total);
        ex(result,'p','Extra cost '+exCash(x.best.cost)+' · estimated net '+exCash(x.best.net)+'. No schedule changed.');
        if(!x.timedOut) actEx(result,'Prepare decision for review',()=>{
          proposal=executionProposal(x,data.login||'alex',Date.now(),ctx.basis);
          jump('Execution');
        });
      }});
    }
    if(!ctx&&['Facilities','Recovery'].includes(view)) ex(p,'p','Attach a future planning snapshot above to enable this view.');
    if(view==='Production') runFloor(p,data);
    if(view==='Integration') fabricView(p,data);
    if(view==='History') historyView(p,{demo:data.demo,login:data.login,site:data.site});
    if(view==='30-day lab'&&data.demo) monthPanel(p);
    if(view==='Prevention') weatherPanel(p,ctx,data,prediction,(x,deadline)=>{
      proposal=executionProposal(x,data.login||'alex',Date.now(),ctx.basis);
      if(deadline) {
        proposal.source+= ' · schedule cutoff '+deadline;
        if(!data.demo) proposal.reviewBy=deadline;
      }
      jump('Execution');
    },trace);
    if(view==='Transfers') custodyPanel(p,data);
    if(view==='Execution') {
      if(exerciseData) ex(p,'p','Offline practice · Decisions stay in this tab until you reload.');
      executionBoard(p,{login:data.login||'alex',demo:data.demo,transport,proposal});
      proposal=null;
    }
    if(view==='Replay'&&data.demo) showStory(p);
    if(view==='Suite') {
      ex(p,'p','15 business destinations · ownership guide only. Check availability in the launcher.');
      const grid=exBox(p,'grid');
      for(const app of executiveCapabilities) {
        const card=exBox(grid);ex(card,'small',app.owner);ex(card,'h3',app.title);ex(card,'strong',app.evidence);ex(card,'p',app.limit);
      }
    }
  }
  render();
}
if(!exerciseData) {
  setInterval(async()=>{
    if(document.hidden || !deskRoot.dataset.account) return;
    const token=exEpoch;
    try {
      const session=await deskGet('/api/session');
      if(token===exEpoch && (session.user?.role!=='manager'||session.user.login!==deskRoot.dataset.account)) startDesk();
    } catch {if(token===exEpoch) startDesk();}
  },60000);
  window.addEventListener('pagehide',()=>{exEpoch++;delete deskRoot.dataset.account;deskRoot.replaceChildren();});
  window.addEventListener('pageshow',e=>{if(e.persisted) startDesk();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){exEpoch++;delete deskRoot.dataset.account;deskRoot.replaceChildren();}
    else startDesk();
  });
}
startDesk();
