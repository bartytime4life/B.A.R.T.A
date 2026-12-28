import { recoveryPanel } from './recovery-view.js';
import { radarControls, outcomePanel, seasonPanel } from './forecast-view.js';
import { sampleNetwork } from './twin-sample.js';
import { projectPulse, drillFeed } from './pulse.js';

function put(parent,tag,text='',cls='') {
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=cls;
  parent.append(node);
  return node;
}

export function pulseView(root,workflow,read,saveNotice) {
  root.className='ops-pulse';
  const demo=!workflow || workflow.demo;
  let source,feed,context=workflow,step=0;
  const header=put(root,'div','','op-header');
  put(header,'small',demo?'TRAINING   /   FICTIONAL RECORDS':'OPERATIONS   /   PLANNING ONLY');
  put(header,'h2','Operations Pulse');
  put(header,'p',demo?'Salina · Hutchinson · Emporia   /   Replay supply and press disruptions from the same starting plan.':
    'Choose a future facility twin JSON snapshot. Checks configured feeds every 30 seconds while visible.');
  const controls=put(root,'div','','op-controls');
  const editor=put(root,'div');
  const pricing=put(root,'label','Assumed USD per newly at-risk unit ');
  const rate=put(pricing,'input');
  rate.type='number';rate.min=0;rate.max=1000000;rate.step=1;
  rate.value=demo?'125':'';
  rate.placeholder='Unknown';
  const radar=radarControls(root,demo,render);
  const status=put(root,'p');
  status.setAttribute('role','status');
  const lab=put(root,'div');
  const report=put(root,'div');
  outcomePanel(root);
  if(demo) seasonPanel(root);
  let labKey,refreshLab;
  function stop(msg) {
    report.replaceChildren();
    if(msg) {lab.replaceChildren();labKey=null;}
    status.textContent=msg;
  }
  function render() {
    if(!source || !feed) return;
    stop('');
    try {
      if(!rate.validity.valid) throw Error('Use a whole dollar amount from 0 to 1,000,000 or leave blank.');
      const price=rate.value===''?null:rate.valueAsNumber;
      const r=projectPulse(source,feed,context,price);
      const {base,hold,home,plan,orders,open,log,changes}=r;
      status.textContent=(demo?'Replay':'Checked')+' · '+new Date(feed.now).toISOString()+' · '+log.length+' equipment events · '+(demo?'Sample supply':context.inbound?context.inbound.history.length+' supplier notices':'Supply notices off');
      const hero=put(report,'div','',open.length||changes.length?'op-alert':'op-clear');
      put(hero,'h3',open.length?open.join(', ')+' unavailable':feed.equipmentDisabled?'Maintenance feed off':'No open Maintenance outages');
      put(hero,'p',open.length?'Assume unavailable through the planning horizon until a return is recorded.':'Existing bookings and planned downtime still apply.');
      const gain=plan.onTime-hold;
      put(hero,'strong',gain>0?'Network replanning recovers '+gain+' on-time units over holding the schedule.':
        gain<0?'Holding the schedule protects '+(-gain)+' more on-time units than replanning.':'Holding and replanning match on total on-time units.');
      const revision=JSON.stringify([source,r.log,r.windows,r.changes,context?.inbound]);
      if(labKey!==revision) {
        lab.replaceChildren();
        refreshLab=recoveryPanel(lab,{s:source,r,now:feed.now,equipmentDisabled:feed.equipmentDisabled});
        labKey=revision;
      } else refreshLab(feed.now);
      const projection=radar(report,source,r,feed.now,price);
      for(const c of changes) {
        const card=put(report,'article');
        put(card,'strong',c.po+' · '+c.site+' · '+c.part+' · notice #'+c.seq);
        put(card,'p',c.qty+' usable units · revised ETA '+new Date(c.eta).toISOString());
        put(card,'p',c.firstNeed===null?'No original batch interrupted.':
          c.short+' units short on the original plan. First needed '+new Date(Date.parse(source.start)+c.firstNeed*60000).toISOString()+
          ' · Equipment affected '+c.machines.join(', '));
      }
      put(report,'h3','On-time units');
      const total=plan.onTime+plan.late+plan.unplanned;
      for(const [label,n] of [['Original plan',base.onTime],['Hold unaffected jobs',hold],['Home sites only',home.onTime],['Network replan',plan.onTime]]) {
        const row=put(report,'div','','op-row');
        put(row,'span',label);
        const bar=put(row,'progress');
        bar.max=total||1;bar.value=n;bar.setAttribute('aria-label',label);
        put(row,'b',n+' / '+total);
      }
      put(report,'p','Baseline · earliest arrival '+base.earliest+' / qualification and load '+base.balanced+
        '. Network · '+plan.strategy+' selected ('+plan.earliest+' / '+plan.balanced+').');
      put(report,'p','Network plan · '+plan.late+' late · '+plan.unplanned+' unscheduled · '+plan.moved+' transferred');
      put(report,'h3',r.exposure===null?'Exposure unpriced':'$'+BigInt(r.exposure).toLocaleString('en-US')+' illustrative exposure');
      put(report,'p',r.lost+' fewer on-time units across orders that deteriorated. Gains on other orders are excluded. This estimate is not a booked loss.');
      put(report,'h3','Customer commitments');
      const grid=put(report,'div','','op-grid');
      for(const o of orders) {
        const card=put(grid,'article');
        put(card,'strong',o.id+' · '+o.item);
        put(card,'p',o.before+' → '+o.onTime+' on time · '+o.blocked+' blocked on original plan');
        put(card,'small','Due '+new Date(Date.parse(source.start)+o.due*60000).toISOString().slice(0,16).replace('T',' ')+' UTC');
        if(o.blocked) {
          put(card,'p','Original crew · '+o.people.join(', '));
          put(card,'p','Check lots · '+o.lots.join(', '));
        }
        const sites=new Map();
        for(const j of plan.jobs.filter(j=>j.order===o.id)) sites.set(j.site,(sites.get(j.site)||0)+j.qty);
        put(card,'b',[...sites].map(([site,n])=>site+' × '+n).join(' / ')||'No feasible batch');
      }
      put(report,'h3','Review before acting');
      const list=put(report,'ul');
      for(const c of changes) if(c.short) put(list,'li','Purchasing · Verify a split delivery of '+c.short+' '+c.part+
        ' for '+c.site+' by first need. Confirm freight and cost before expediting.');
      if(open.length) put(list,'li','Maintenance · Confirm return timing for '+open.join(', ')+'.');
      if(plan.moved) put(list,'li','Planning · Verify staffing, stock and carrier capacity for '+plan.moved+' transferred units.');
      const risk=orders.filter(o=>o.late+o.unplanned).map(o=>o.id);
      if(risk.length) put(list,'li','Sales · Review deadlines for '+risk.join(', ')+' before promising delivery.');
      put(report,'small','No assignments, transfers, customer messages or financial entries are issued.');
      const audit=put(report,'details');
      put(audit,'summary','Maintenance history and assumptions');
      put(audit,'p','Window starts '+source.start+' · '+source.horizon+' minutes. Holding drops interrupted batches. Replanning reschedules the full window from scratch. Results are feasible scenarios, not guaranteed optima.');
      for(const e of log.slice(-12)) put(audit,'p','#'+e.seq+' · '+new Date(e.at).toISOString()+' · '+e.asset+' → '+feed.assets[e.asset]+(e.down?' down':' returned'));
      const save=put(audit,'button','Save review JSON');
      save.type='button';
      save.onclick=()=>{
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([JSON.stringify({version:3,projection,source,feed,inbound:context?.inbound??feed.inbound,price,result:r},null,2)],{type:'application/json'}));
        a.download='pulse-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      };
    } catch(err) {stop(err.message);}
  }
  rate.oninput=render;
  if(demo) {
    source=sampleNetwork();
    source.machines.find(m=>m.id==='SLN-A').down=[];
    function replay(i) {
      step=i;
      feed=drillFeed(source,[0,1,2,0,1][i],i>=3);
      [...controls.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===step)));
      render();
    }
    ['Baseline','Report outage','Return after 1 hour','Supplier +3 days','Delay + outage'].forEach((label,i)=>{
      const b=put(controls,'button',label);
      b.type='button';b.onclick=()=>replay(i);
    });
    replay(0);
    return;
  }
  const file=put(put(controls,'label','Planning snapshot '),'input');
  file.type='file';file.accept='.json';
  const dialog=root.closest('dialog');
  let generation=0,timer,editorKey;
  function supplierEditor(data) {
    const inbound=data.workflow.inbound;
    if(!inbound) return;
    const key=JSON.stringify(inbound);
    if(key===editorKey) return;
    editorKey=key;
    editor.replaceChildren();
    const panel=put(editor,'details');
    put(panel,'summary','Review supplier ETAs · '+inbound.history.length+' notices');
    put(panel,'p','These planning notices are shared with managers. Purchasing orders and receipts stay unchanged. Use UTC.');
    for(const e of inbound.history.slice(-8)) put(panel,'p','#'+e.seq+' · '+e.po+' / '+e.line+' r'+e.rev+
      ' · '+(e.eta===null?'withdrawn':new Date(e.eta).toISOString())+' · '+e.actor);
    const lines=inbound.lines.filter(l=>source?.lots?.some?.(x=>x.state==='confirmed' && x.po===l.po && x.line===l.line && x.part===l.item && x.vendor===l.vendor && x.unit===l.unit && x.rev===l.rev));
    if(!lines.length) return put(panel,'p','No matching open PO lines. Check the planning snapshot.');
    const select=put(panel,'select');
    select.setAttribute('aria-label','Open purchase order line');
    lines.forEach((l,i)=>put(select,'option',l.po+' / '+l.line+' r'+l.rev+' · '+l.item+' × '+l.remaining+' · due '+l.due).value=i);
    const current=put(panel,'p');
    select.onchange=()=>{
      const line=lines[select.value];
      const last=inbound.history.findLast(e=>e.po===line.po && e.line===line.line);
      current.textContent=last?.eta?'Current notice #'+last.seq+' · '+new Date(last.eta).toISOString()+' · r'+last.rev:'No active ETA notice';
    };
    select.onchange();
    const date=put(put(panel,'label','Revised arrival (UTC) '),'input');
    date.type='datetime-local';
    select.addEventListener('change',()=>{date.value='';});
    const msg=put(panel,'p');
    for(const withdraw of [false,true]) {
      const b=put(panel,'button',withdraw?'Withdraw ETA':'Record planning ETA');
      b.type='button';
      b.onclick=async()=>{
        const {po,line,rev}=lines[select.value];
        const eta=withdraw?null:Date.parse(date.value+'Z');
        if(!withdraw && !Number.isFinite(eta)) {msg.textContent='Enter a UTC date and time.';return;}
        if(!confirm((withdraw?'Withdraw ETA for ':'Record '+new Date(eta).toISOString()+' for ')+po+' line '+line+'?')) return;
        b.disabled=true;
        const id=generation;
        try {
          await saveNotice({site:data.workflow.site.site,po,line,rev,eta,through:inbound.history.length});
          if(id===generation) {reset();await poll(generation);}
        } catch(err) {msg.textContent=err.message;}
        finally {b.disabled=false;}
      };
    }
  }
  function reset() {
    generation++;editorKey=null;editor.replaceChildren();
    clearTimeout(timer);
    feed=null;
    stop('Waiting for a fresh Maintenance check.');
  }
  async function poll(id) {
    if(id!==generation || !root.isConnected || !dialog?.open || document.hidden || !source) return;
    try {
      const data=await read();
      if(id!==generation || !dialog.open || !root.isConnected) return;
      context=data.workflow;feed=data.feed;supplierEditor(data);render();
    } catch(err) {
      if(id!==generation) return;
      feed=null;editorKey=null;editor.replaceChildren();stop(err.message);
    }
    timer=setTimeout(()=>poll(id),30000);
  }
  file.onchange=async()=>{
    reset();source=null;
    const id=generation;
    const f=file.files[0];
    if(!f || f.size>1048576) return stop('Select a JSON file under 1 MiB.');
    try {
      const raw=await f.text();
      if(id!==generation) return;
      source=JSON.parse(raw);
      if(!source) throw Error();
      await poll(id);
    } catch {if(id===generation) stop('Check the planning JSON.');}
  };
  const visible=()=>{reset();if(!document.hidden) poll(generation);};
  document.addEventListener('visibilitychange',visible);
  dialog.addEventListener('close',()=>{reset();document.removeEventListener('visibilitychange',visible);},{once:true});
}
