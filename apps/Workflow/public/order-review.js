const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
const size=32768;
export async function transfer(file,version,post,progress) {
  if(!file?.size||file.size>12*1024*1024) throw Error('Choose a Ledger JSON file up to 12 MiB.');
  const hashes=[];
  const read=async i=>new Uint8Array(await file.slice(i*size,(i+1)*size).arrayBuffer());
  for(let i=0;i*size<file.size;i++) hashes.push(await digest(await read(i)));
  const root=await digest(new TextEncoder().encode(hashes.join('')));
  const {id,next}=await post({action:'begin',size:file.size,version,root});
  for(let index=next;index<hashes.length;index++) {
    const data=btoa(String.fromCharCode(...await read(index)));
    await post({action:'part',id,index,data,hash:hashes[index]});
    progress(index+1,hashes.length);
  }
  return post({action:'seal',id});
}

// Preserve the review gate even when a partial snapshot has plausible totals.
export function postingTrail(d) {
  const lines=d.job?.lines??[];
  let revenue=0n,cost=0n;
  const rows=lines.map(({entry,code,kind,cents})=>{
    if(kind==='Revenue') revenue-=BigInt(cents);
    else cost+=BigInt(cents);
    return {entry,code,kind,effect:-cents};
  });
  const matches=rows.length>0&&d.bookedProfit!=null&&!d.issues.length&&
    revenue===BigInt(d.job.revenue)&&cost===BigInt(d.job.cost)&&revenue-cost===BigInt(d.bookedProfit);
  return {rows,matches};
}

// Compare reviewed snapshots only within the same job, site and demand.
export function reviewChanges(previous,current) {
  if(!previous?.job || !current?.job || previous.site!==current.site ||
    previous.demand!==current.demand || previous.job.job!==current.job.job) return null;
  const lines=d=>new Map(postingTrail(d).rows.map(r=>[r.entry+'/'+r.code,r.effect]));
  const before=lines(previous),after=lines(current);
  const changed=[];
  for(const id of new Set([...before.keys(),...after.keys()])) {
    if(before.get(id)!==after.get(id)) changed.push({id,from:before.get(id)??null,to:after.get(id)??null});
  }
  return {changed,from:previous.balance,to:current.balance};
}

export function orderReview(parent,login,version,refresh) {
  function el(parent,tag,label='') {
    const x=document.createElement(tag);x.textContent=label;parent.append(x);return x;
  }
  const panel=el(parent,'details');
  el(panel,'summary','Order journal and resumable Ledger upload');
  el(panel,'p','Upload a Ledger v2, multipart v3 or job snapshot. Preview and approve mappings separately. After the checkpoint, upload the job snapshot again to verify costs.');
  const pick=el(el(panel,'label','Ledger JSON · up to 12 MiB '),'input');
  pick.type='file';pick.accept='.json';
  const actions=el(panel,'div');actions.className='row';
  const demand=el(el(panel,'label','Demand ID '),'input');demand.placeholder='DS-2002';
  const choices=el(panel,'div');choices.className='row';
  const status=el(panel,'p');status.role='status';
  const out=el(panel,'div');
  let active=null;
  const detach=()=>{active=null;out.replaceChildren();status.textContent='No staged file selected.';};
  const api=async(path,body)=>{
    const res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,login})}:{cache:'no-store'});
    const json=await res.json();
    if(!res.ok) throw Error(json.error||'Refresh evidence.');
    return json;
  };
  const post=body=>api('ledger-upload',body);
  function button(p,label,run) {
    const b=el(p,'button',label);b.type='button';
    b.onclick=async()=>{
      panel.inert=true;
      try {await run();}
      catch(error){status.textContent=error.message;out.replaceChildren();}
      finally {panel.inert=false;}
    };
  }
  pick.onchange=()=>{detach();refresh();};
  demand.oninput=()=>out.replaceChildren();
  button(actions,'Upload or resume',async()=>{
    detach();
    const s=await transfer(pick.files[0],version(),post,(a,b)=>status.textContent='Saved '+a+' / '+b+' chunks');
    active=s.id;status.textContent='File verified for transport · '+s.size+' bytes. Preview changes to reconcile.';refresh();
  });
  button(actions,'Discard staged file',async()=>{
    const s=await post();
    if(s) await post({id:s.id,action:'discard'});
    detach();refresh();
  });
  async function inspect(action,token) {
    const result=await api('order-journal',{action,demand:demand.value.trim(),upload:active,token});
    out.replaceChildren();
    const d=result.evidence;
    if(d) {
      const cash=n=>n==null?'Unverified':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
      el(out,'h3',d.state+' · '+d.demand);
      el(out,'p','Gross '+cash(d.face)+' · credits '+cash(d.credits)+' · collected '+cash(d.paid)+' · refunded '+cash(d.refunded));
      const trail=postingTrail(d);
      el(out,'p','Outstanding '+cash(d.balance)+' · booked result '+cash(trail.matches?d.bookedProfit:null));
      if(trail.rows.length) {
        const detail=el(out,'details');
        el(detail,'summary','Ledger job #'+d.job.job+' · '+trail.rows.length+' postings · '+d.asOf);
        el(detail,'p',trail.matches?'Revenue '+cash(d.job.revenue)+' less costs '+cash(d.job.cost)+' = '+cash(d.bookedProfit)
          :'Review required. These lines are provisional.');
        el(detail,'p','Each amount shows the effect on profit. Search the same company’s Accounting journal by entry number using All dates.');
        for(const r of trail.rows) el(detail,'p','#'+r.entry+' · '+r.kind+' · account '+r.code+' · '+cash(r.effect));
      }
      const prior=result.history.at(result.recorded?-2:-1);
      const comparison=reviewChanges(prior,d);
      if(comparison) {
        const box=el(out,'details');
        el(box,'summary','Since review '+prior.sequence+' · '+comparison.changed.length+' posting changes');
        el(box,'p','Outstanding '+cash(comparison.from)+' → '+cash(comparison.to));
        const show=n=>n===null?'Absent':cash(n);
        for(const row of comparison.changed) el(box,'p','Entry/account '+row.id+' · '+show(row.from)+' → '+show(row.to));
        el(box,'p','Changes compare submitted evidence. Missing lines do not prove a reversal.');
      }
      for(const issue of d.issues) el(out,'p',issue);
      for(const [label,items] of [['Sales',[d.sale].filter(Boolean)],['Materials',d.materials],['Purchases',d.purchases],
        ['Receipts',d.receipts],['Production',d.production.map(r=>r.id)],['Shipments',d.shipments],['Invoices',d.invoices.map(i=>i.invoice)]]) {
        const detail=el(out,'details');el(detail,'summary',label+' · '+(items.join(', ')||'No link'));
        for(const ref of d.refs.filter(r=>items.includes(r.id))) el(detail,'p',ref.owner+' · '+ref.id+' v'+ref.rev+' · '+ref.status+' · '+ref.at);
        if(label==='Invoices') for(const row of d.invoices) {
          el(detail,'p',row.invoice+' · '+cash(row.totalCents)+(row.void?' · void #'+row.void:''));
          for(const p of row.payments) el(detail,'p','Payment '+p.id+' · '+cash(p.cents)+(p.reversal?' · reversed by #'+p.reversal:''));
          for(const c of row.credits) el(detail,'p','Credit '+c.id+' · '+cash(c.cents)+(c.refundEntry?' · refund #'+c.refundEntry+' '+cash(c.refund):''));
        }
      }
      if(!result.recorded) button(out,'Record reviewed evidence',()=>inspect('record',result.token));
    }
    el(out,'h4','Historical evidence · '+result.history.length+' reviews');
    for(const row of result.history.slice().reverse()) {
      const detail=el(out,'details');el(detail,'summary',row.sequence+' · '+row.recordedAt+' · '+row.state);
      el(detail,'p','Reviewer '+row.actor+' · approval '+row.checkpoint.reviewer);
      const pre=el(detail,'pre',JSON.stringify(row,null,2));pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';
    }
  }
  async function recovery(action='status',token) {
    const v=await api('order-delivery',{action,demand:demand.value.trim(),login,upload:active,token});
    out.replaceChildren();
    el(out,'h4','Operations review · '+v.mode);
    el(out,'p','Review '+v.review+' · queued '+(v.queued??'none')+' · attempts '+v.attempts);
    el(out,'p','Evidence only. An acknowledgement confirms receipt of a review, never customer acceptance or an instruction to move stock or money.');
    const controls=el(out,'div');controls.className='row';
    const next=(label,a)=>button(controls,label,()=>recovery(a,v.token));
    if(v.mode==='Awaiting approval') next('Queue reviewed evidence','queue');
    if(['Queued','Retry required'].includes(v.mode)) next('Check and deliver to Operations','deliver');
    if(v.mode==='Recover acknowledgement') next('Recover existing receipt','recover');
    if(['Queued','Retry required','Quarantined','Superseded'].includes(v.mode)) next('Withdraw undelivered review','withdraw');
    if(v.mode==='Restore mismatch') el(out,'p','Stop delivery. Compare matched Workflow and Operations backups and their receipt histories.');
    if(v.mode==='Quarantined') el(out,'p','Check publisher revisions, totals and receiver availability before withdrawing and reviewing again.');
    for(const e of v.events.slice().reverse()) {
      const d=el(out,'details');el(d,'summary',e.at+' · '+e.action+' · review '+e.review);
      const body=el(d,'pre',JSON.stringify(e,null,2));body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';
    }
  }
  button(choices,'Operations recovery',()=>recovery());
  button(choices,'Inspect order',()=>inspect('inspect'));
  button(choices,'Replay history',()=>inspect('history'));
  return {active:()=>active,detach};
}
