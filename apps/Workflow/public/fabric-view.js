import {orderReview} from './order-review.js';
import {valuePanel} from './value.js';
import {runCostCheck} from './run-events.js';
import {productionReview,sampleRun} from './production-cost.js';
import { executiveCapabilities } from './capabilities.js';
import { fabricLab, fabricAsk } from './fabric-lab.js';

export function fabricView(parent,data) {
  const add=(p,tag,text='',cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;p.append(el);return el;};
  const box=(p,cls='card')=>add(p,'section','',cls);
  const button=(p,label,click)=>{const el=add(p,'button',label);el.type='button';el.onclick=click;return el;};
  const cash=n=>n==null?'Unknown':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  const hero=box(parent,'mast');
  add(hero,'small',data.demo?'OFFLINE LAB / FICTIONAL NETWORK':'PRIVATE / MANAGER REVIEW');
  add(hero,'h3','Integration Command Center');
  add(hero,'p',data.demo?'Replay three facilities and a scripted order. No connections or business records change.':
    'Review local publisher revisions and customer receipts. No automatic sync or source writes.');
  const controls=box(parent),status=add(controls,'p'),actions=box(controls,'row'),body=box(parent,'stack');
  status.role='status';
  let view,file,watch,drain=false,busy=false;
  function draw(v) {
    body.replaceChildren();
    const metrics=box(body,'metrics');
    for(const [label,value] of [['Pending',v.pending],['Already seen',v.duplicates],['Blocks',v.blocked.length],
      [data.demo?'Received':'Checkpoint',data.demo?v.accepted:v.current?'Current':'Review']]){
      const tile=box(metrics);add(tile,'small',label);add(tile,'b',value);
    }
    if(!data.demo) {
      const readiness=box(body);
      add(readiness,'h3','Enterprise readiness · manager review');
      add(readiness,'p','Publisher coverage · '+v.feeds.filter(f=>f.state==='verified').length+' / '+v.feeds.length+
        ' verified feeds · '+(v.orderCount??v.orders.length)+' orders · '+v.findings.length+' findings');
      add(readiness,'p','Checkpoint · '+(v.current?'CURRENT':v.stale?'STALE':'REVIEW REQUIRED')+
        ' · '+(v.checkpoint?.at??'No completed checkpoint'));
      add(readiness,'p','Runtime availability, installed versions and last successful restore · unknown');
      add(readiness,'p','Review page · '+(v.page+1)+' / '+Math.max(1,Math.ceil(v.orderCount/100))+' · up to 100 revisions per transaction');
      if(v.queue) {
        const age=Date.now()-Date.parse(v.queue.at);
        add(readiness,'p','Queue age at refresh · '+(Number.isFinite(age)&&age>=0?Math.floor(age/1000)+' seconds':'unknown'));
        const progress=add(readiness,'progress');progress.max=Math.max(1,v.queue.total);progress.value=v.queue.total-v.queue.remaining;
        progress.setAttribute('aria-label','Checkpoint processing');
        add(readiness,'p','Staged by '+v.queue.reviewer+' · '+v.queue.at+' · '+v.pending+' new revisions waiting · '+(v.stale?'Source changed':v.paused?'Paused':'Resumable'));
      }
      const duty=add(add(readiness,'label','Work by responsible role '),'select');
      for(const role of ['All',...new Set(v.findings.map(f=>f.resolver))]) add(duty,'option',role);
      const tasks=add(readiness,'div');
      duty.onchange=()=>{
        tasks.replaceChildren();
        const rows=v.findings.filter(f=>!duty.selectedIndex||f.resolver===duty.value);
        add(tasks,'p',rows.length+' findings · showing up to ten');
        for(const f of rows.slice(0,10)) add(tasks,'p',f.resolver+' · '+f.title+' · '+f.refs.join(', '));
      };
      duty.onchange();
    }
    if(v.staged){const details=add(body,'details','','card');add(details,'summary','Staged mappings · reviewed by '+v.queue.reviewer+' · '+v.queue.at);for(const r of v.staged) add(details,'p',(r.sale??'Ledger')+' → '+r.demand+' → '+r.invoice+' · '+cash(r.totalCents)+' · '+r.payments.map(x=>x.id+' '+cash(x.cents)).join(', '));}
    if(v.checkpoint) add(body,'p','Last completed batch · '+v.checkpoint.at+' · '+v.checkpoint.count+' revisions');
    if(v.blocked.length||v.stale) {
      const hold=box(body,'card wx-stop');add(hold,'h3','Review required');
      if(v.stale) add(hold,'p','Source changed. Discard remaining work and preview again.');
      for(const msg of v.blocked.slice(0,12)) add(hold,'p',msg);
    }
    const lookup=box(body),form=add(lookup,'form','','row'),q=add(form,'input');
    q.placeholder='Publisher status, sync health or demand ID';q.setAttribute('aria-label','Integration question');
    add(form,'button','Ask BARTA');const response=add(lookup,'p');response.role='status';
    form.onsubmit=async e=>{
      e.preventDefault();
      const question=q.value;
      let observer;
      if(!data.demo&&/publisher|applications.*behind|quarantin|observation/i.test(question)) {
        try {
          const r=await fetch('/api/observer',{cache:'no-store'});
          if(r.ok) observer=await r.json();
        } catch { /* Ask abstains without evidence. */ }
      }
      let journal,delivery;
      const ids=question.toUpperCase().split(/[^A-Z0-9-]/).filter(id=>/^DS-[0-9]{4,9}$/.test(id));
      if(!data.demo&&ids.length===1&&/journal|booked result|order balance/i.test(question)&&!/password|salary|payroll|personal/i.test(question)) {
        try {
          const r=await fetch('/api/order-journal',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({login:data.login,demand:ids[0],action:'inspect',upload:review.active()})});
          if(r.ok) journal=(await r.json()).evidence;
        } catch { /* Abstain without a current checkpoint. */ }
      }
      if(!data.demo&&ids.length===1&&/operations receipt|delivery recovery/i.test(question)&&!/password|salary|payroll|personal/i.test(question)) {
        try {
          const r=await fetch('/api/order-delivery',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({login:data.login,demand:ids[0],action:'status'})});
          if(r.ok) delivery=await r.json();
        } catch { /* No receiver evidence. */ }
      }
      if(question===q.value) response.textContent=fabricAsk({...v,observer,journal,delivery},question);
    };
    if(v.economics||data.demo) {
      const e=v.economics??economicsSample();
      const panel=box(body);
      add(panel,'small',(data.demo?'FICTIONAL JOB EXERCISE':'READ-ONLY SNAPSHOT')+' · '+e.asOf);
      add(panel,'h3','Job profitability');
      add(panel,'p','Ledger postings only. Verify labor, materials, equipment and overhead coverage before using a margin. Receipts are excluded from revenue.');
      add(panel,'p','Unassigned expense activity across books · '+cash(e.unassigned)+' absolute movement');
      const grid=box(panel,'grid');
      for(const j of e.results) {
        const cell=box(grid,'card '+(j.gaps.length||j.profit<0?'wx-watch':'wx-base'));
        add(cell,'small',(j.sale??'No Sales link')+' → '+j.demand+' → Job '+j.job);
        add(cell,'h3',j.profit==null?'Cost evidence incomplete':cash(j.profit)+' booked result');
        add(cell,'p',j.invoices.join(', ')+' · '+cash(j.balance)+' outstanding');
        add(cell,'p',cash(j.revenue)+' revenue · '+cash(j.cost)+' expenses');
        if(j.profit!=null&&j.revenue>0) add(cell,'strong',(100*j.profit/j.revenue).toFixed(1)+'% booked margin');
        const trace=add(cell,'details');add(trace,'summary','Check journal entries');
        for(const p of j.lines) add(trace,'p','#'+p.entry+' · '+p.code+' '+p.kind+' · '+cash(p.kind==='Revenue'?-p.cents:p.cents));
        for(const gap of j.gaps) add(cell,'p',gap);
      }
      if(v.value) {
        valuePanel(panel,v.value.history,v.value.checks??[]);
        add(panel,'h3','Review recovery allocation');
        add(panel,'p','Only link a decision dedicated to this whole order. Confirm delivery, production evidence and all journal lines. A shared snapshot alone cannot establish attribution.');
        if(!v.value.rows.length) add(panel,'p','No eligible matches. Check frozen forecast, approved decision, complete floor run, delivery evidence and Ledger coverage.');
      }
      const production=box(panel);
      add(production,'h3','Production cost review');
      add(production,'p','Reconcile run costs to existing journal lines. Scrap and rework are included in the total. Collection status is separate.');
      const result=box(production,'stack');
      function showCosts(pack) {
        result.replaceChildren();
        const orders=data.demo?[{id:'DS-7073',qty:10,fulfilled:10,shipped:10,returned:0}]:v.orders;
        const runs=productionReview(pack,e,orders,data.demo?'sample':v.site);
        for(const r of runs) {
          if(!data.demo) {
            const captured=v.productionRuns?.find(x=>(x.job===r.job||x.demand===r.demand||x.id===r.id)&&x.state!=='Cancelled');
            if(captured) {
              const gaps=runCostCheck(captured,pack.runs.find(x=>x.id===r.id),e.results.find(x=>x.job===r.job));
              r.issues.push(...gaps);
              if(gaps.length) r.matched=false;
              add(result,'p','Floor register · '+captured.id+' · '+captured.state+' · '+(captured.finished?.lot??'Awaiting receipt'));
            } else add(result,'p','No floor link · legacy cost file only');
          }
          const card=box(result,'card '+(r.matched?'wx-base':'wx-watch'));
          add(card,'small',r.id+' · Job '+r.job+' · '+r.demand+' · '+r.method.toUpperCase());
          add(card,'h3',r.matched?cash(r.unitCents)+' per good unit':'Hold · cost evidence incomplete');
          add(card,'p',r.good+' good · '+r.scrap+' scrapped · '+r.reworked+' reworked within good units');
          add(card,'strong',cash(r.total)+' submitted costs · '+(r.matched?cash(r.profit)+' reconciled job result':'Result withheld'));
          for(const [name,value] of Object.entries(r.breakdown)) {
            const line=add(card,'div','', 'row');
            const bar=add(line,'progress');bar.max=r.total;bar.value=value;bar.setAttribute('aria-label',name+' cost share');
            add(line,'span',name+' · '+cash(value));
          }
          add(card,'p','Included quality costs · '+cash(r.scrapCost)+' scrap · '+cash(r.reworkCost)+' rework');
          for(const x of r.lines.filter(x=>x.kind==='maintenance'))
            add(card,'p',x.unit+' · '+x.quantity+' · '+cash(x.cents)+' maintenance cost included. Lost output value unknown.');
          if(r.matched&&v.value) for(const candidate of v.value.rows.filter(c=>c.job===r.job&&c.run===r.id)) {
            const section=add(card,'details');
            add(section,'summary',candidate.decision+' · '+candidate.title+' · reported recovery '+cash(candidate.reportedCost));
            add(section,'p',candidate.order+' · '+candidate.owners.join(', ')+' · approved '+candidate.approved+' · '+candidate.actual+' late');
            const checks=candidate.expenses.map(p=>{
              const label=add(section,'label',p.key+' · '+cash(p.cents)+' ');
              const check=add(label,'input');check.type='checkbox';
              return {check,key:p.key};
            });
            const reason=add(add(section,'label','Allocation evidence reference '),'input');
            reason.maxLength=200;reason.required=true;
            const confirm=add(add(section,'label','I verified exclusive allocation to this order '),'input');
            confirm.type='checkbox';confirm.required=true;
            const note=add(section,'p');
            button(section,'Record reviewed allocation',()=>{
              if(!confirm.reportValidity()||!reason.reportValidity()) return;
              const postings=checks.filter(x=>x.check.checked).map(x=>x.key);
              if(!postings.length){note.textContent='Choose the recovery lines.';return;}
              request('economics',null,{order:candidate.order,decision:candidate.decision,token:candidate.token,
                reason:reason.value,postings,previous:v.value.history.at(-1)?.checksum??''});
            });
          }
          for(const issue of r.issues) add(card,'p',issue);
          const trace=add(card,'details');add(trace,'summary','Inspect resource evidence');
          for(const x of r.lines) add(trace,'p',x.ref+' · '+x.quantity+' '+x.unit+' · '+cash(x.cents)+
            (x.burden!=null?' including '+cash(x.burden)+' employer burden':'')+' · '+x.activity+' → '+(x.posting??'Unposted'));
        }
        if(runs.length<e.results.length) add(result,'p','Only '+runs.length+' of '+e.results.length+' selected jobs have run records.');
      }
      if(data.demo) {
        const scenario=add(production,'select');scenario.setAttribute('aria-label','Production evidence');
        for(const label of ['Reviewed FIFO','Average valuation','Missing energy']) add(scenario,'option',label);
        scenario.onchange=()=>{
          const pack=sampleRun();
          if(scenario.selectedIndex===1) pack.method='average';
          if(scenario.selectedIndex===2) pack.runs[0].rows=pack.runs[0].rows.filter(x=>x.kind!=='energy');
          showCosts(pack);
        };
        scenario.onchange();
      } else {
        const picker=add(add(production,'label','Local run evidence · JSON '),'input');
        picker.type='file';picker.accept='.json';
        add(production,'p','Run evidence stays in this browser view. Refresh to clear it.');
        let generation=0;
        picker.onchange=async()=>{
          const rev=++generation,f=picker.files[0];result.replaceChildren();
          if(!f) return;
          if(f.size>900000) return add(result,'p','Select a smaller run file.');
          try {
            const text=await f.text();
            if(rev===generation) showCosts(JSON.parse(text));
          } catch(err) {
            if(rev===generation) {result.replaceChildren();add(result,'p',err instanceof SyntaxError?'Check run JSON.':err.message);}
          }
        };
      }
      const lab=add(panel,'details');
      add(lab,'summary','Model additional overhead and a cost reduction');
      add(lab,'p','Use only incremental costs outside the books. Allocate by positive booked expense share. This is a one-cycle estimate for these jobs, separate from cash and journal totals.');
      const model=add(lab,'form','','row');
      const entry=(label,value,max)=>{
        const field=add(add(model,'label',label+' '),'input');
        field.type='number';field.required=true;field.min=0;field.max=max;field.step=1;field.value=value;
        field.setAttribute('aria-label',label);field.style.maxWidth='8em';return field;
      };
      const pool=entry('Additional overhead USD',data.demo?200:0,1000000);
      const cut=entry('Expense reduction %',data.demo?10:0,100);
      const setup=entry('One-time cost USD',data.demo?100:0,1000000);
      add(model,'button','Compare job scenario');
      const comparison=add(lab,'div');comparison.role='status';
      model.oninput=()=>comparison.replaceChildren();
      model.onsubmit=event=>{
        event.preventDefault();comparison.replaceChildren();
        const plan=jobScenario(e.results,100*pool.value,+cut.value,100*setup.value);
        if(!plan) {add(comparison,'p','Check costs for all jobs before allocating.');return;}
        add(comparison,'strong',cash(plan.net)+' savings after one-time cost · '+cash(plan.result)+' combined result including extra overhead');
        for(const j of plan.jobs) add(comparison,'p','Job '+j.job+' · '+cash(j.overhead)+' share · '+cash(j.saving)+' modeled savings · '+cash(j.result)+' before setup cost');
      };
      add(panel,'h3','Cash reserve stress test');
      add(panel,'p','Book cash '+cash(e.opening)+' · unselected receivables '+cash(e.omitted)+'. Open bills and selected invoices only. No future payroll, new sales or unposted obligations.');
      const controls=box(panel,'row');
      const choice=(title,values)=>{
        const el=add(add(controls,'label',title+' '),'select');el.setAttribute('aria-label',title);
        for(const [value,label] of values) add(el,'option',label).value=value;
        return el;
      };
      const delay=choice('Customer timing',[[0,'On due date'],[30,'30 days late'],[60,'60 days late']]);
      const reserve=choice('Minimum cash',[[0,'$0'],[100000,'$1,000'],[1000000,'$10,000'],[10000000,'$100,000']]);
      const horizon=choice('Horizon',[[91,'13 weeks'],[7,'7 days'],[30,'30 days'],[180,'180 days'],[365,'365 days']]);
      const out=box(panel);
      function renderCash() {
        out.replaceChildren();
        const a=projectBookCash(e,+delay.value,+reserve.value,+horizon.value);
        add(out,'strong',a.breach?'First reserve shortfall · '+a.breach:'No modeled shortfall in this interval');
        add(out,'p',cash(a.low)+' low · '+cash(a.close)+' closing · '+cash(a.late)+' past due excluded');
        add(out,'p','Bills past due hit day one. Bills precede collections each day. Confirm timing with Accounting.');
        const trail=add(out,'details');add(trail,'summary','Inspect dated cash movements');
        for(const x of a.events) add(trail,'p',x.day+' · '+x.id+' · '+cash(x.delta)+' → '+cash(x.balance));
        add(out,'h4','Review priorities');
        for(const x of a.actions.slice(0,6)) add(out,'p',x.title+' · '+cash(x.amount)+' exposure');
        if(!a.actions.length) add(out,'p','No flagged items in this selection.');
      }
      delay.onchange=reserve.onchange=horizon.onchange=renderCash;renderCash();
    }
    const selected=v.orders.flatMap(d=>d.invoices??[]);
    if(selected.length||data.demo) {
      const panel=box(body);
      const sample=[{invoice:'INV-301',balance:40500,due:'2026-12-15'},{invoice:'INV-302',balance:82500,due:'2027-03-08'}];
      const asOf=data.demo?'2026-12-22':data.today;
      add(panel,'h3','13-week collections · '+(data.demo?'fictional sensitivity exercise':v.token?'preview':'selected Ledger invoices'));
      add(panel,'p','From '+asOf+' · assumes full payment on due dates. Overdue amounts stay separate. No expenses or bank balances included.');
      const lag=add(panel,'select');
      lag.setAttribute('aria-label','Collection delay');
      for(const days of [0,30,60]) add(lag,'option',days?'Delay by '+days+' days':'Due dates').value=days;
      const result=box(panel);
      function renderSchedule() {
        result.replaceChildren();
        const a=collectionSchedule(data.demo?sample:selected,asOf,Number(lag.value));
        add(result,'strong',cash(a.overdue)+' past due · '+cash(a.weeks.reduce((n,x)=>n+x,0))+' within 13 weeks · '+cash(a.later)+' later');
        for(const [i,value] of a.weeks.entries()) if(value) add(result,'p','Week '+(i+1)+' · '+cash(value));
        for(const x of a.late) add(result,'p',x.invoice+' · '+x.days+' days late · '+cash(x.balance));
      }
      lag.onchange=renderSchedule;renderSchedule();
    }
    add(body,'h3','Order to cash');
    if(data.demo) add(body,'p','Separate practice order · one milestone every three days. A simulated interruption caps its progress until restored.');
    else add(body,'p','Current source snapshot with reviewed or previewed customer evidence. Vendor payments are excluded. A match does not prove bank settlement.');
    const grid=box(body,'grid');
    for(const d of v.orders.slice(0,100)) {
      const cell=box(grid,'card '+(d.problems.length?'wx-watch':'wx-base'));
      add(cell,'small',d.id+' / '+d.state);
      add(cell,'h3',(d.shipped??'Unknown')+' of '+d.qty+' shipped');
      for(const [label,refs] of [['Materials',d.mr],['Purchasing',d.po],['Receiving',d.received],['Dispatch references',d.refs]])
        add(cell,'p',label+' · '+(refs.join(', ')||'Unknown'));
      for(const x of d.invoices??[]) {
        add(cell,'strong',x.invoice+' · '+cash(x.totalCents)+(x.void?' · void #'+x.void:' · due '+x.due));
        add(cell,'p',x.links.map(l=>l.shipment+' / '+l.line+' × '+l.units).join(', '));
        for(const p of x.payments) add(cell,'p',p.id+' · '+cash(p.cents)+(p.reversal?' reversed #'+p.reversal:''));
        for(const c of x.credits) add(cell,'p',c.id+' credit '+cash(c.cents)+(c.refund?' · refund '+cash(c.refund)+' #'+c.refundEntry:''));
        if(!x.void) add(cell,'p','Open · '+cash(x.balance));
      }
      if(d.ar) {
        add(cell,'strong',d.ar.sale+' → '+d.ar.invoice+' · '+cash(d.ar.totalCents));
        add(cell,'p',d.ar.units+' invoiced units · '+(d.ar.payments.map(p=>p.id+' '+cash(p.cents)).join(', ')||'No payments reported'));
      }
      add(cell,'p','Reported balance · '+cash(d.balance));
      for(const problem of d.problems) add(cell,'p',problem);
    }
    if(!v.orders.length) add(body,'p','No eligible demand signals. Check publisher coverage.');
    if(v.orderCount>100) add(body,'p','Order page '+(v.page+1)+' · review every page before staging. Invoice schedule covers this page.');
    if(v.payableLines?.length) {
      const pay=box(body);
      add(pay,'h3','Supplier invoices · three-way quantity review');
      add(pay,'p','Compare order, posted receipt and active bill. Confirm prices, returns and credits before approving payment.');
      for(const x of v.payableLines) {
        const detail=add(pay,'details');
        add(detail,'summary',x.po+' / '+x.line+' · '+x.status+(x.excess?' · '+x.excess+' '+x.unit+' above receipt':''));
        add(detail,'p',x.qty+' ordered · '+(x.receipts??'Unknown')+' received · '+(x.billed??'Unknown')+' billed');
        add(detail,'p','Supplier evidence · '+(x.refs.join(', ')||'Check Ledger coverage'));
      }
    }
    const issues=box(body);
    add(issues,'h3','Reconciliation · '+v.findings.length+' findings');
    for(const f of v.findings.slice(0,20)) add(issues,'p',f.resolver+' · '+f.title+' / '+f.refs.join(', '));
    if(v.trace) {add(issues,'h4','Latest simulated deliveries');for(const line of v.trace) add(issues,'p',line);}
    add(body,'h3','15 business destinations');
    add(body,'p','Publication timestamps describe the loaded evidence. They cannot confirm application uptime.');
    const sites=box(body,'grid');
    for(const a of executiveCapabilities) {
      const f=v.feeds.find(x=>x.id===(a.id==='accounting'&&!data.demo?'ledger':a.id));
      const card=box(sites);
      add(card,'small',f?.state??'Directory only');add(card,'h3',a.title);
      add(card,'p',a.evidence);add(card,'p',a.limit);if(f) add(card,'p',f.latest??'No timestamp');
    }
  }
  if(data.demo) {
    const picker=(title,options)=>{
      const sel=add(add(actions,'label',title+' '),'select');sel.setAttribute('aria-label',title);
      for(const [id,name] of options) add(sel,'option',name).value=id;
      sel.onchange=()=>{resolved=false;render();};return sel;
    };
    let paused=false,resolved=false;
    const day=add(actions,'input');day.type='range';day.min=1;day.max=365;day.value=200;day.setAttribute('aria-label','Network day');
    const offline=picker('Disconnect',[['','All connected'],['HUT','Hutchinson PC'],['SLN','Salina PC'],['EMP','Emporia PC'],['Shipping','Shipping'],['Purchasing','Purchasing']]);
    const fault=picker('Inject event',[['','Normal'],['Duplicate','Duplicate'],['Conflict','Conflict'],['Older client','Older client']]);
    const pause=button(actions,'Pause queue',()=>{paused=!paused;render();});
    button(actions,'Restore network',()=>{offline.value='';paused=false;render();});
    const resolve=button(actions,'Retain original',()=>{resolved=true;render();});
    button(actions,'Rewind',()=>{day.value=1;render();});
    button(actions,'Next day',()=>{day.value=Number(day.value)+1;render();});
    function render() {
      const v=fabricLab(day.valueAsNumber,offline.value,paused,fault.value,resolved);
      status.textContent='2026 · day '+day.value+' · '+(v.current?'Reconciled':'Review network');
      pause.textContent=paused?'Resume queue':'Pause queue';resolve.disabled=!v.blocked.length;
      draw(v);
    }
    day.oninput=()=>{resolved=false;render();};render();return;
  }
  // The manager may observe publications without approving a business change.
  const panel=add(controls,'details');
  add(panel,'summary','Publisher monitor · local evidence only');
  add(panel,'p','Inspect one batch per turn. Observation ends on sign-out or restart. Approval always requires a separate full review.');
  const pace=add(add(panel,'label','Seconds between publisher turns '),'select');
  for(const n of [15,5,60]) add(pace,'option',String(n)).value=n*1000;
  const monitor=add(panel,'div');
  monitor.role='status';
  let poll,working=false;
  async function update(action,id) {
    if(working||!parent.isConnected||!panel.open) return;
    working=true;clearTimeout(poll);
    try {
      const res=await fetch('/api/observer',action?{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,id,interval:+pace.value,login:data.login,version:panel.version})}:{cache:'no-store'});
      if(!res.ok) throw Error();
      const state=await res.json();
      panel.version=state.version;
      monitor.replaceChildren();
      add(monitor,'p',state.fault?'Stopped · inspect local storage':state.running?'Watching · '+state.owner+' · next interval '+state.delay/1000+'s':'Stopped · saved observations only');
      button(monitor,state.running?'Pause observation':'Start observation',()=>update(state.running?'stop':'start'));
      for(const f of state.feeds) {
        const row=box(monitor);
        add(row,'h4',f.id+' · '+f.state);
        add(row,'p',f.count+' revisions · '+f.batches+' batches · waiting '+(f.pending??'unknown')+
          ' · last read '+(f.read??'unknown')+' records · retries '+f.failures);
        if(f.at) add(row,'p','Last successful check '+new Date(f.at).toLocaleString());
        if(f.oldestCheck&&f.batches) add(row,'p','Oldest batch verification '+new Date(f.oldestCheck).toLocaleString());
        if(f.reason) add(row,'p',f.reason);
        if(f.receipt) add(row,'small','Receipt '+f.receipt).style.overflowWrap='anywhere';
        button(row,'Inspect '+f.id+' batch',()=>update('inspect',f.id));
      }
      if(state.running&&panel.open&&parent.isConnected) poll=setTimeout(()=>update(),5000);
    } catch {
      monitor.replaceChildren();add(monitor,'p','Status unavailable. Check manager access and reload.');
      button(monitor,'Refresh monitor',()=>update());
    } finally {working=false;}
  }
  panel.ontoggle=()=>panel.open?update():clearTimeout(poll);
  const attachment=add(add(controls,'label','Customer receipts · v1, Ledger v2, multipart v3 or job snapshot JSON '),'input');
  attachment.type='file';attachment.accept='.json';
  const review=orderReview(controls,data.login,()=>view?.version,()=>{attachment.value='';file=null;drain=false;request();});
  attachment.onchange=()=>{review.detach();file=null;drain=false;request();};
  const observer=new MutationObserver(()=>{if(!parent.isConnected){clearTimeout(watch);observer.disconnect();}});
  observer.observe(document.body,{childList:true,subtree:true});
  async function request(action=null,reason=null,allocation=null,page=0) {
    if(busy||!parent.isConnected) return;
    busy=true;clearTimeout(watch);controls.inert=true;
    try {
      if(['preview','economics'].includes(action)&&attachment.files.length) {
        if(attachment.files[0].size>900000) throw Error('Select a smaller reviewed export.');
        file=JSON.parse(await attachment.files[0].text());
      }
      const res=await fetch('/api/fabric',action?{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,page,reason,allocation,upload:['preview','stage','economics'].includes(action)?review.active():null,login:data.login,version:view.version,token:view.token,file:['preview','stage'].includes(action)?(file?.ar??file):action==='economics'?file:null})}:{cache:'no-store'});
      const next=await res.json();
      if(res.ok) view=next;
      if(res.ok&&action==='stage') review.detach();
      if(!res.ok) throw Error(next.error||'Refresh the workspace.');
      if(!parent.isConnected) return;
      draw(view);actions.replaceChildren();
      status.textContent=view.token?'Preview only · inspect all invoice mappings before staging.':view.queue?
        view.queue.remaining+' source positions remain in the reviewed batch.':'Automatic synchronization off · '+data.site;
      button(actions,'Refresh',()=>{drain=false;request();});
      if(!view.queue) {
        drain=false;
        if(view.canUndo&&!view.token) {
          const undo=add(actions,'details');add(undo,'summary','Undo latest local mapping import');
          add(undo,'p','Revert the entire most recent customer mapping batch, including its payment links. Original evidence remains in the audit history. Recheck with Accounting.');
          const why=add(undo,'input');why.placeholder='Reason';why.setAttribute('aria-label','Mapping reversal reason');why.maxLength=160;
          button(undo,'Confirm local reversal',()=>request('undo',why.value));
        }
        if(view.current&&(attachment.files.length||review.active())&&!view.token) button(actions,'Review job snapshot',()=>request('economics'));
        button(actions,'Preview changes',()=>request('preview'));
        if(view.token&&view.page+1<view.pages)
          button(actions,'Review next 100 orders',()=>request('preview',null,null,view.page+1));
        else if(view.token&&!view.blocked.length&&(view.pending||view.changed||!view.current))
          button(actions,'Stage reviewed batch',()=>request('stage'));
      } else {
        button(actions,view.paused?'Resume':'Pause',()=>{drain=false;request(view.paused?'resume':'pause');});
        button(actions,'Discard remaining',()=>{drain=false;request('discard');});
        if(!view.paused&&!view.stale&&!view.blocked.length) {
          button(actions,'Process next 100',()=>request('advance'));
          button(actions,'Run reviewed batch',()=>{drain=true;request('advance');});
          if(drain) watch=setTimeout(()=>request('advance'),750);
        }
      }
    } catch(e) {
      drain=false;body.replaceChildren();actions.replaceChildren();status.textContent=e.message;
      button(actions,'Reload',()=>request());
    } finally {busy=false;controls.inert=false;}
  }
  request();
}

export function collectionSchedule(rows,asOf,delay=0) {
  const weeks=Array(13).fill(0),late=[];
  let overdue=0,later=0;
  for(const r of rows) {
    if(!r.balance) continue;
    const days=(Date.parse(r.due)-Date.parse(asOf))/86400000;
    if(!Number.isInteger(days)) throw Error('Check collection dates.');
    if(days<0) {overdue+=r.balance;late.push({...r,days:-days});}
    else if(days+delay>=91) later+=r.balance;
    else weeks[Math.floor((days+delay)/7)]+=r.balance;
  }
  return {weeks,late:late.sort((a,b)=>b.days-a.days),overdue,later};
}

export function projectBookCash(e,delay,reserve,horizon) {
  const start=Date.parse(e.asOf),events=[],actions=[];
  let low=e.opening,close=low,breach=low<reserve?e.asOf:null,late=0;
  function include(x,inflow) {
    const offset=(Date.parse(x.due)-start)/86400000;
    if(inflow&&offset<0) {
      late+=x.cents;
      actions.push({title:'Check overdue receipt '+x.id,amount:x.cents});
      return;
    }
    const n=inflow?offset+delay:Math.max(0,offset);
    if(n<horizon) events.push({day:new Date(start+n*86400000).toISOString().slice(0,10),id:x.id,delta:inflow?x.cents:-x.cents});
  }
  for(const b of e.bills) include(b,false);
  for(const r of e.receipts) include(r,true);
  events.sort((a,b)=>a.day.localeCompare(b.day)||a.delta-b.delta||a.id.localeCompare(b.id));
  for(const x of events) {
    close+=x.delta;x.balance=close;
    low=Math.min(low,close);
    if(close<reserve) {
      breach??=x.day;
      if(x.delta<0) actions.push({title:'Review funding before '+x.id+' · '+x.day,amount:-x.delta});
    }
  }
  for(const j of e.results) if(j.profit<0) actions.push({title:'Trace booked loss on job '+j.job,amount:-j.profit});
  return {events,low,close,breach,late,actions:actions.sort((a,b)=>b.amount-a.amount)};
}

function economicsSample() {
  return {asOf:'2026-12-22',opening:220000,unassigned:0,omitted:0,
    bills:[{id:'B-81',due:'2027-01-09',cents:245000}],
    receipts:[{id:'INV-73',due:'2027-01-05',cents:85000}],
    results:[{job:17,sale:'SO-7012-abc01234',demand:'DS-7073',invoices:['INV-73'],balance:85000,
      revenue:185000,cost:142000,profit:43000,gaps:['Customer balance outstanding'],
      lines:[{entry:73,code:'4000',kind:'Revenue',cents:-185000},
        {entry:74,code:'5000',kind:'Expense',cents:112000},{entry:75,code:'6200',kind:'Expense',cents:30000}]}]};
}

// Largest remainder keeps a one-cent pool conserved even on equal job weights.
export function jobScenario(rows,pool,percent,setup) {
  if(!rows.length||!rows.every(j=>j.profit!=null&&j.cost>0)||
    ![pool,percent,setup].every(n=>Number.isSafeInteger(n)&&n>=0)||percent>100||pool>1e8||setup>1e8) return null;
  const weight=rows.reduce((a,j)=>a+BigInt(j.cost),0n);
  const jobs=rows.map(j=>{
    const share=BigInt(j.cost)*BigInt(pool);
    const saving=Number((BigInt(j.cost)*BigInt(percent)+50n)/100n);
    return {job:j.job,overhead:Number(share/weight),remainder:share%weight,saving,profit:j.profit};
  }).sort((a,b)=>a.remainder===b.remainder?a.job-b.job:a.remainder>b.remainder?-1:1);
  const extra=pool-jobs.reduce((a,j)=>a+j.overhead,0);
  let net=-BigInt(setup),result=net;
  jobs.forEach((j,i)=>{
    if(i<extra) j.overhead++;
    delete j.remainder;
    j.result=j.profit+j.saving-j.overhead;
    net+=BigInt(j.saving);result+=BigInt(j.result);
  });
  if(![net,result].every(n=>Number.isSafeInteger(Number(n)))) return null;
  return {jobs:jobs.sort((a,b)=>b.saving-a.saving||a.job-b.job),net:Number(net),result:Number(result)};
}
