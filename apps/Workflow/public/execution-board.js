import { outcomeReport, decisionLessons, askExecution, searchExecutions } from './execution-outcomes.js';

// Display only the server-authorized register. The standalone exercise passes
// an in-memory transport, so it never sends a command to a business workspace.
export function executionBoard(parent,{login,people=[],proposal,demo,transport}) {
  const node=(p,tag,text='',cls='')=>{
    const el=document.createElement(tag);
    el.textContent=text;el.className=cls;p.append(el);return el;
  };
  const box=(p,cls='xb-box')=>node(p,'div','',cls);
  const row=p=>box(p,'xb-row');
  const grid=p=>box(p,'xb-fields');
  const money=n=>Number.isSafeInteger(n)?(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'Unknown';
  const stamp=s=>s?s.slice(0,16).replace('T',' ')+' UTC':'Unknown';
  const amount=el=>el.value===''?null:Math.round(el.valueAsNumber*100);
  const quantity=el=>el.value===''?null:el.valueAsNumber;
  function button(p,text,fn,cls='') {
    const b=node(p,'button',text,cls);
    b.type='button';b.onclick=fn;return b;
  }
  function submit(form,label,fn) {
    const b=node(form,'button',label,'xb-go');b.type='submit';
    form.onsubmit=e=>{e.preventDefault();if(!busy) fn();};
  }
  function fold(p,text) {
    const d=node(p,'details');node(d,'summary',text);return d;
  }
  function field(p,label,value='',type='text',required=true) {
    const el=node(node(p,'label',label),'input');
    el.type=type;el.required=required;
    if(type==='number') {el.min=0;el.step=1;el.max=1000000;}
    if(type==='text') el.maxLength=240;
    el.value=value??'';return el;
  }
  function cash(p,label,value,required=false) {
    const el=field(p,label+' · USD',value==null?'':(value/100).toFixed(2),'number',required);
    el.step='0.01';el.max=100000000;return el;
  }
  function picker(p,label,options,value) {
    const el=node(node(p,'label',label),'select');
    for(const item of options) node(el,'option',item).value=item;
    el.value=value;el.required=true;return el;
  }
  function metrics(p,values={}) {
    const g=grid(fold(p,'Additional measures · leave unknowns blank'));
    const cells={};
    for(const [key,label] of Object.entries({downtimeMinutes:'Downtime · min',throughput:'Throughput · units',
      materialUnits:'Material · units',overtimeMinutes:'Overtime · min',commitmentsMet:'Commitments met'}))
      cells[key]=field(g,label,values?.[key],'number',false);
    const revenue=cash(g,'Revenue',values?.revenueCents);
    return ()=>{
      const obj={};
      for(const [key,el] of Object.entries(cells)) if(el.value!=='') obj[key]=quantity(el);
      if(revenue.value!=='') obj.revenueCents=amount(revenue);
      return Object.keys(obj).length?obj:undefined;
    };
  }

  const board=box(parent,'xb-board'), notice=node(board,'p','','xb-message'), content=box(board,'xb-content');
  notice.setAttribute('role','status');notice.tabIndex=-1;
  let decisions=[],actor=login,selected='',basis,busy=false;
  async function request(command=null) {
    if(busy) return;
    busy=true;
    if(command&&demo) command.simulate=actor;
    if(command&&!demo) command.expectedLogin=login;
    if(command&&['propose','revise','approve'].includes(command.action)) command.basis=basis;
    notice.textContent=command?'Recording decision…':'Checking register…';
    content.inert=true;
    try {
      let reply;
      if(transport) reply=await transport(command);
      else {
        const res=await fetch('/api/execution',command?{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(command)}:{cache:'no-store'});
        if(res.status===401||res.status===403) content.replaceChildren();
        reply=await res.json();
        if(!res.ok) throw Error(reply.error||'Cannot read this register. Refresh and check access.');
      }
      if(!board.isConnected) return;
      if(reply.error) throw Error(reply.error);
      decisions=reply.decisions;people=reply.people;basis=reply.basis;
      if(!demo||!people.includes(actor)) actor=reply.login;
      selected=command?.id||selected;
      notice.textContent=command?'Recorded '+command.action+' · '+command.id:'';
      render();
      if(proposal&&!command) {
        if(proposal.basis&&proposal.basis!==basis) notice.textContent='Source changed. Rerun Recovery before proposing this plan.';
        else editor(proposal,false);
        proposal=null;
      }
    } catch(error) {
      notice.textContent=error.message+' Check the latest version before retrying.';
      button(notice,'Reload register',()=>request());
      notice.focus();
    } finally {content.inert=false;busy=false;}
  }

  function editor(seed={},revision=false) {
    body.replaceChildren();
    const form=node(body,'form','','xb-box');
    node(form,'small',revision?'New revision · prior approval will lapse':'Proposal · review required');
    node(form,'h3',revision?'Revise '+seed.id:'Plan the response');
    node(form,'p','All times are UTC. Assign manager coordinators only. Approval records internal work here. No messages or orders are sent.');
    if(revision) node(form,'p','This revision starts a fresh checklist. Earlier evidence stays in the timeline. Review source changes and dependencies before submitting.','xb-warning');
    const g=grid(form);
    const id=field(g,'Decision ID',seed.id||'D-'+Date.now());id.readOnly=revision;
    const title=field(g,'Decision title',seed.title);
    const source=field(g,'Source reference',seed.source);
    const goal=field(g,'Target on-time units',seed.goal,'number');
    const baseline=field(g,'Hold units · optional',seed.baselineUnits,'number',false);
    const margin=cash(g,'Unit contribution · optional',seed.marginCents);
    const spend=cash(g,'Projected cost',seed.projectedCents,true);
    const limit=cash(g,'Review limit',seed.limitCents,true);
    const date=(p,label,value)=>field(p,label,value?.slice(0,16),'datetime-local');
    const expires=date(g,'Approval expires · UTC',seed.expires);
    if(seed.reviewBy) node(form,'p','Approve by '+stamp(seed.reviewBy)+'. Recalculate if missed.');
    const readMetrics=metrics(form,seed.predictedMetrics);
    node(form,'h4','Coordinated tasks');
    node(form,'p','Use a unique task ID. List dependency IDs separated by commas. Every dependency requires verification.');
    const tasks=box(form,'xb-list');
    const rows=new Map();
    function add(t={}) {
      const group=node(tasks,'fieldset');
      node(group,'legend','Task '+(t.id||''));
      const fields=grid(group);
      const key=field(fields,'Task ID',t.id), work=field(fields,'Task title',t.title);
      const team=field(fields,'Department',t.team),facility=field(fields,'Facility',t.facility);
      const owner=picker(fields,'Coordinator',people,t.owner??actor);
      const due=date(fields,'Due · UTC',t.due);
      const time=field(fields,'Duration · min',t.minutes,'number');time.min=1;time.max=525600;
      const deps=field(fields,'Depends on',(t.depends||[]).join(', '),'text',false);
      deps.maxLength=3300;
      button(group,'Remove task',()=>{group.remove();rows.delete(group);});
      rows.set(group,()=>({id:key.value.trim(),title:work.value.trim(),team:team.value.trim(),facility:facility.value.trim(),
        owner:owner.value,due:new Date(due.value+'Z').toISOString(),minutes:quantity(time),
        depends:deps.value.split(',').map(s=>s.trim()).filter(Boolean)}));
    }
    (seed.tasks||[{}]).forEach(add);
    button(form,'Add task',()=>add());
    button(form,'Discard edits',()=>render());
    submit(form,'Submit for review',()=>request({action:revision?'revise':'propose',id:id.value.trim(),version:revision?seed.version:0,
      title:title.value.trim(),source:source.value.trim(),goal:quantity(goal),expires:new Date(expires.value+'Z').toISOString(),
      baselineUnits:quantity(baseline),marginCents:amount(margin),projectedCents:amount(spend),limitCents:amount(limit),
      reviewBy:seed.reviewBy,predictedMetrics:readMetrics(),tasks:[...rows.values()].map(read=>read())}));
  }
  function sample() {
    const after=h=>new Date(Date.now()+h*3600000).toISOString();
    return {title:'Recover the delayed frame order',source:'PO-51',goal:14,baselineUnits:4,marginCents:12500,
      projectedCents:54000,limitCents:65000,expires:after(48),tasks:[
        {id:'T1',title:'Confirm replacement delivery',team:'Purchasing',owner:'alex',facility:'Hutchinson',due:after(4),minutes:30,depends:[]},
        {id:'T2',title:'Verify receiving window',team:'Shipping',owner:'sam',facility:'Salina',due:after(8),minutes:45,depends:['T1']}
      ]};
  }

  let body;
  function render() {
    content.replaceChildren();
    const toolbar=box(content,'xb-bar');
    node(toolbar,'h3','Execution register');
    if(demo) {
      const as=picker(toolbar,'Demo manager',people,actor);
      as.onchange=()=>{actor=as.value;render();};
    } else node(toolbar,'span',actor+' · manager');
    button(toolbar,'Refresh register',()=>request());
    button(toolbar,'New decision',()=>editor(demo?sample():{}),'xb-go');
    if(people.length<2) node(content,'p','Approval and verification require two separate active managers.','xb-warning');
    const active=decisions.filter(d=>d.state==='approved');
    const due=active.flatMap(d=>d.tasks).filter(t=>t.state!=='verified'&&Date.parse(t.due)<Date.now());
    const totals=box(content,'xb-totals');
    for(const [label,value] of [['Awaiting review',decisions.filter(d=>d.state==='pending').length],
      ['Approved',active.length],['Overdue tasks',due.length],['Closed',decisions.filter(d=>d.state==='closed').length]]) {
      const cell=box(totals,'');node(cell,'b',value);node(cell,'span',label);
    }
    const ask=node(content,'form','','xb-ask');
    const q=field(ask,'Ask BARTA · decision register');q.placeholder='What needs approval?';
    const reply=box(content,'xb-answer');reply.setAttribute('role','status');
    function choose(id) {selected=id;render();body.scrollIntoView({block:'start'});}
    submit(ask,'Ask',()=>{
      const a=askExecution(decisions,q.value,new Date().toISOString());
      reply.replaceChildren();node(reply,'p',a.status+' · '+a.text);
      for(const id of a.ids) button(reply,id,()=>choose(id));
    });
    const workspace=box(content,'xb-workspace'), aside=box(workspace,'xb-index');
    body=box(workspace,'xb-detail');
    const search=field(aside,'Search decisions','','search',false);
    search.placeholder='ID, owner, team, evidence';
    const links=box(aside,'xb-links');
    const current=decisions.find(d=>d.id===selected)||decisions.find(d=>d.state==='pending')||decisions[0];
    function list() {
      links.replaceChildren();
      for(const d of searchExecutions(decisions,search.value)) {
        const link=button(links,'',()=>choose(d.id));
        link.setAttribute('aria-pressed',String(d.id===current?.id));
        node(link,'span',d.id+' · '+d.state);node(link,'b',d.title);
      }
      if(!links.childElementCount) node(links,'p','No matches.');
    }
    search.oninput=list;list();
    if(current) detail(current);
    else {
      const empty=box(body);
      node(empty,'h3','Start a decision');
      node(empty,'p','Bring a plan from Recovery or use New decision. Check the source, set the spending limit and assign a coordinator for each task.');
    }
  }
  function detail(d) {
    const send=(action,fields={})=>request({id:d.id,version:d.version,action,...fields});
    const pending=d.state==='pending',approved=d.state==='approved';
    const active=pending||approved;
    const done=d.tasks.filter(t=>t.state==='verified').length;
    const head=box(body,'xb-summary');
    node(head,'span',d.state,'xb-phase');
    node(head,'small',d.id+' / v'+d.version+' / '+d.source);
    node(head,'h3',d.title);
    node(head,'p','Proposed by '+d.proposer+(d.approver?' · approved by '+d.approver:'')+' · expires '+stamp(d.expires));
    node(head,'strong',d.goal+' on-time units · '+money(d.projectedCents)+' projected / '+money(d.limitCents)+' limit');
    if(d.reviewBy) node(head,'p','Schedule decision cutoff '+stamp(d.reviewBy));
    const progress=node(head,'progress');progress.max=d.tasks.length;progress.value=done;
    progress.setAttribute('aria-label','Verified tasks');
    node(head,'span',done+' of '+d.tasks.length+' tasks verified');
    if(d.receipt) node(head,'p','Receipt '+d.receipt.slice(0,16)+'…');
    for(const warning of [d.holdReason,...(d.conflicts||[]),...(d.warnings||[])]) {
      if(warning) node(body,'p',warning,'xb-warning');
    }
    const plan=box(body);
    node(plan,'small','Critical path · '+d.criticalMinutes+' planned minutes');
    const path=row(plan);
    for(const id of d.critical) {
      if(path.childElementCount) node(path,'span','→');
      button(path,id,()=>cards.get(id).focus());
    }
    const effort=new Map(),cards=new Map();
    for(const t of d.tasks) if(!['submitted','verified'].includes(t.state))
      effort.set(t.owner,(effort.get(t.owner)||0)+t.minutes);
    if(active&&effort.size) node(plan,'p','Remaining work · '+[...effort].map(([o,n])=>o+' '+n+' min').join(' / '));
    const lanes=box(body,'xb-lanes');
    for(const team of new Set(d.tasks.map(t=>t.team))) {
      const lane=box(lanes,'xb-lane');
      node(lane,'h4',team);
      for(const t of d.tasks.filter(t=>t.team===team)) {
        const card=box(lane,'xb-task');cards.set(t.id,card);card.tabIndex=-1;
        card.dataset.state=t.state;
        node(card,'small',t.id+' · '+t.state+(d.critical.includes(t.id)?' · critical':''));
        node(card,'b',t.title);
        node(card,'p',t.facility+' / '+t.owner+' · '+t.minutes+' min');
        const overdue=active&&t.state!=='verified'&&Date.parse(t.due)<Date.now();
        node(card,'p',(overdue?'Overdue · ':'Due ')+stamp(t.due),overdue?'xb-warning':'');
        if(t.depends.length) {
          const deps=row(card);node(deps,'span','Needs');
          for(const id of t.depends) button(deps,id,()=>cards.get(id).focus());
        }
        if(t.evidence) node(card,'p',t.worker+' submitted · '+t.evidence);
        if(t.verification) node(card,'p',t.verifier+' verified · '+t.verification);
        const own=t.owner===actor;
        if(approved&&((own&&t.state==='ready')||(!own&&t.state==='submitted'))) {
          const form=node(card,'form');
          const proof=field(form,own?'Completion evidence':'Verification evidence');
          submit(form,own?'Submit completion':'Verify task',()=>send(own?'complete':'verify',{task:t.id,evidence:proof.value.trim()}));
        }
        if(active&&!t.worker&&people.some(p=>p!==t.owner)) {
          const form=node(fold(card,'Reassign and request review'),'form');
          const others=people.filter(p=>p!==t.owner);
          const owner=picker(form,'New coordinator',others,others[0]);
          const reason=field(form,'Reassignment reason');
          submit(form,'Reassign',()=>send('reassign',{task:t.id,owner:owner.value,reason:reason.value.trim()}));
        }
      }
    }
    if(!['closed','cancelled'].includes(d.state)) {
      const actions=box(body);
      node(actions,'h4','Decision review');
      if(pending) {
        if(d.projectedCents>d.limitCents) node(actions,'p','Projected cost exceeds the limit. Revise before approval.','xb-warning');
        else if(d.proposer===actor) node(actions,'p','A different manager must review and approve this plan.');
        else if(d.conflicts?.length) node(actions,'p','Resolve the scheduling conflicts before approval.','xb-warning');
        else button(actions,'Approve plan',()=>send('approve'),'xb-go');
      }
      button(actions,'Revise plan',()=>editor(d,true));
      const reasons=['cancel'];
      if(active) reasons.unshift('invalidate');
      if(pending) reasons.unshift('reject');
      const form=node(fold(actions,'Stop or return this plan'),'form');
      const action=picker(form,'Action',reasons,reasons[0]);
      const reason=field(form,'Reason');
      node(form,'p','Cancellation is final. Invalidation requires a revised plan and new approval.');
      submit(form,'Record decision',()=>send(action.value,{reason:reason.value.trim()}));
      if(approved&&done===d.tasks.length) {
        const close=node(actions,'form');
        node(close,'h4','Reconcile and close');
        const fields=grid(close);
        const proof=field(fields,'Outcome evidence');
        const units=field(fields,'Observed on-time units','','number',false);
        const spend=cash(fields,'Actual cost');
        const readMetrics=metrics(close);
        node(close,'p','Closing is final. Leave unconfirmed values blank.');
        submit(close,'Close decision',()=>send('close',{evidence:proof.value.trim(),actualUnits:quantity(units),
          actualCents:amount(spend),actualMetrics:readMetrics()}));
      }
    }
    const results=box(body),report=outcomeReport(d),lessons=decisionLessons(decisions,d);
    node(results,'h4','Outcome comparison');
    node(results,'p',report.summary);
    if(d.evidence) node(results,'p','Outcome evidence · '+d.evidence);
    const table=node(results,'table');
    const first=node(node(table,'thead'),'tr');
    for(const name of ['Measure','Plan','Actual','Change']) node(first,'th',name).scope='col';
    const entries=node(table,'tbody');
    for(const m of report.metrics) {
      const tr=node(entries,'tr');node(tr,'th',m.label).scope='row';
      for(const v of [m.forecast,m.actual,m.delta]) node(tr,'td',v);
    }
    node(results,'h4','Related decisions');node(results,'p',lessons.summary);
    for(const id of lessons.ids) button(results,id,()=>{selected=id;render();body.scrollIntoView();});
    const history=box(body);
    node(history,'h4','Decision timeline');
    const events=node(history,'ol','','xb-history');
    for(const h of [...d.history].reverse()) {
      const li=node(events,'li');
      node(li,'small','v'+h.version+' · '+stamp(h.at)+' · '+h.state);
      node(li,'b',[h.actor,h.action,h.task,h.owner].filter(Boolean).join(' / '));
      if(h.reason||h.evidence) node(li,'p',h.reason||h.evidence);
      if(h.plan) {
        const review=fold(li,'Original scope · '+h.plan.source);
        node(review,'p',h.plan.title+' · '+h.plan.goal+' units · '+money(h.plan.projectedCents)+' / '+money(h.plan.limitCents)+' · expires '+stamp(h.plan.expires));
        for(const task of h.plan.tasks) node(review,'p',task.id+' · '+task.title+' / '+task.owner+' · '+stamp(task.due));
      }
    }
  }
  return request();
}
