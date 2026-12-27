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
    if(v.staged){const details=add(body,'details','','card');add(details,'summary','Staged mappings · reviewed by '+v.queue.reviewer+' · '+v.queue.at);for(const r of v.staged) add(details,'p',(r.sale??'Ledger')+' → '+r.demand+' → '+r.invoice+' · '+cash(r.totalCents)+' · '+r.payments.map(x=>x.id+' '+cash(x.cents)).join(', '));}
    if(v.checkpoint) add(body,'p','Last completed batch · '+v.checkpoint.at+' · '+v.checkpoint.count+' revisions');
    if(v.blocked.length||v.stale) {
      const hold=box(body,'card wx-stop');add(hold,'h3','Review required');
      if(v.stale) add(hold,'p','Source changed. Discard remaining work and preview again.');
      for(const msg of v.blocked.slice(0,12)) add(hold,'p',msg);
    }
    const lookup=box(body),form=add(lookup,'form','','row'),q=add(form,'input');
    q.placeholder='Sync health, pending work or demand ID';q.setAttribute('aria-label','Integration question');
    add(form,'button','Ask BARTA');const response=add(lookup,'p');response.role='status';
    form.onsubmit=e=>{e.preventDefault();response.textContent=fabricAsk(v,q.value);};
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
    if(v.orders.length>100) add(body,'p','Showing first 100 orders. Narrow the source before reviewing mappings.');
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
  const attachment=add(add(controls,'label','Customer receipts · v1 or Ledger v2 JSON '),'input');
  attachment.type='file';attachment.accept='.json';
  attachment.onchange=()=>{file=null;drain=false;request();};
  const observer=new MutationObserver(()=>{if(!parent.isConnected){clearTimeout(watch);observer.disconnect();}});
  observer.observe(document.body,{childList:true,subtree:true});
  async function request(action=null,reason=null) {
    if(busy||!parent.isConnected) return;
    busy=true;clearTimeout(watch);controls.inert=true;
    try {
      if(action==='preview'&&attachment.files.length) {
        if(attachment.files[0].size>900000) throw Error('Select a smaller reviewed export.');
        file=JSON.parse(await attachment.files[0].text());
      }
      const res=await fetch('/api/fabric',action?{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,reason,login:data.login,version:view.version,token:view.token,file:['preview','stage'].includes(action)?file:null})}:{cache:'no-store'});
      view=await res.json();
      if(!res.ok) throw Error(view.error||'Refresh the workspace.');
      if(!parent.isConnected) return;
      draw(view);actions.replaceChildren();
      status.textContent=view.token?'Preview only · inspect all invoice mappings before staging.':view.queue?
        view.queue.remaining+' revisions remain in the reviewed batch.':'Automatic synchronization off · '+data.site;
      button(actions,'Refresh',()=>{drain=false;request();});
      if(!view.queue) {
        drain=false;
        if(view.canUndo&&!view.token) {
          const undo=add(actions,'details');add(undo,'summary','Undo latest local mapping import');
          add(undo,'p','Revert the entire most recent customer mapping batch, including its payment links. Original evidence remains in the audit history. Recheck with Accounting.');
          const why=add(undo,'input');why.placeholder='Reason';why.setAttribute('aria-label','Mapping reversal reason');why.maxLength=160;
          button(undo,'Confirm local reversal',()=>request('undo',why.value));
        }
        button(actions,'Preview changes',()=>request('preview'));
        if(view.token&&!view.blocked.length&&(view.pending||view.changed||!view.current)&&view.orders.length<=100)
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
