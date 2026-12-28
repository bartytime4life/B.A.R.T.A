import { historySample } from './history-sample.js';

// Disconnected exercise. Only synthetic messages reach this reducer.
export function fabricLab(day,offline='',paused=false,fault='',resolved=false) {
  const now=Date.UTC(2026,0,day,23,59);
  const events=historySample().filter(e=>Date.parse(e.recorded)<=now).map(e=>({
    key:e.id+'/'+e.rev,owner:e.source,site:e.facility,at:e.recorded,label:e.label}));
  const received=new Map(),waiting=[],blocked=[],log=[];
  let duplicates=0;
  function deliver(e) {
    if(paused||offline===e.site||offline===e.owner) {waiting.push(e);return;}
    if(e.schema===2){blocked.push('Unsupported schema · '+e.key);return;}
    const old=received.get(e.key);
    if(old) {
      if(old.label===e.label) duplicates++;
      else blocked.push('Conflicting record · '+e.key);
      return;
    }
    received.set(e.key,e);
  }
  for(const e of events) deliver(e);
  const target=events.at(-1);
  if(target&&fault) {
    const extra={...target};
    if(fault==='Conflict') extra.label='Conflicting quantity';
    if(fault==='Older client') extra.schema=2;
    if(!resolved) deliver(extra);
    else log.push('Manager retained the source revision. Simulated retry used a compatible envelope.');
  }
  const late=[...received.values()].filter(e=>/delayed until|offline for|expir/i.test(e.label));
  const latest=events.at(-1)?.at??null;
  const feeds=['Sales','Purchasing','Shipping','Accounting','Maintenance','Training','Workflow'].map(owner=>{
    const records=[...received.values()].filter(e=>e.owner===owner);
    return {id:owner.toLowerCase(),state:waiting.some(e=>e.owner===owner)?'waiting':records.length?'simulated':'no events',latest:records.at(-1)?.at};
  });
  const stages=['Sales order','Demand confirmed','Material allocated','Supplier ETA revised','Press outage','Qualification check','Replacement shift approved','Shipment verified','Invoice reviewed','Payment reconciled'];
  const stage=Math.min(10,Math.ceil(day/3));
  const progress=paused||offline||blocked.length?Math.min(stage,4):stage;
  const order={id:'DS-7001',qty:12,shipped:progress>=8?12:0,returned:0,remaining:progress>=8?0:12,
    mr:progress>=3?['MR-71']:[],po:progress>=4?['PO-71']:[],received:progress>=7?['GR-71']:[],
    refs:progress>=8?['SH-71']:[],ar:progress>=9?{sale:'SO-71',invoice:'INV-71',units:12,totalCents:120000,payments:progress===10?[{id:'PAY-71',cents:120000}]:[]}:null,
    balance:progress===10?0:progress===9?120000:null,state:stages[progress-1],
    problems:progress<stage?['Exercise hold · confirm connectivity and clear conflicts before continuing.']:[]};
  return {feeds,pending:waiting.length,duplicates,blocked,orders:[order],paused,latest,
    trace:[...log,...[...received.values()].slice(-6).reverse().map(e=>e.site+' · '+e.key+' · '+e.label)],
    findings:late.slice(-4).map(e=>({title:e.label,refs:[e.key],resolver:e.owner})),
    current:!paused&&!offline&&!blocked.length,accepted:received.size};
}

export function fabricAsk(view,q) {
  const x=q.trim().toLowerCase();
  if(!x) return 'ERROR · Enter a question.';
  if(/password|salary|payroll|personal/.test(x)) return 'DENY · Private fields excluded.';
  if(/operations receipt|delivery recovery/.test(x)) {
    const v=view.delivery;
    if(!v?.events?.length||!x.toUpperCase().split(/[^A-Z0-9-]/).includes(v.demand)) return 'ABSTAIN · No Operations receipt history for this demand.';
    return 'ANSWER · '+v.demand+' · '+v.mode+' · last event '+v.events.at(-1).at+' · attempts '+v.attempts+
      ' · Open Operations recovery for the receipt chain. This is review delivery only.';
  }
  if(/backup|recoverable|restor/.test(x)) return 'ABSTAIN · No verified restore exercise is attached to this workspace.';
  if(/publisher|applications.*behind|quarantin|observation/.test(x)) {
    const state=view.observer;
    if(!state?.feeds.some(f=>f.at||f.failures)) return 'ABSTAIN · No publisher observations. Open Publisher monitor.';
    return 'ANSWER · '+(state.running?'Watching':'Stopped')+' · Last samples only, not approval. '+
      state.feeds.map(f=>f.id+' · '+f.state+' · batches waiting '+(f.pending??'unknown')+
        (f.at?' · last success '+new Date(f.at).toISOString():'')+(f.reason?' · '+f.reason:'')).join(' / ');
  }
  if(/journal|booked result|order balance/.test(x)) {
    const r=view.journal;
    if(!r||!x.toUpperCase().split(/[^A-Z0-9-]/).includes(r.demand)) return 'ABSTAIN · Inspect one demand ID at a current checkpoint.';
    const money=n=>n==null?'unverified':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
    return 'ANSWER · '+r.demand+' · '+r.state+' · balance '+money(r.balance)+' · booked result '+money(r.bookedProfit)+
      ' · checkpoint '+r.version+' · '+r.shipments.concat(r.invoices.map(x=>x.invoice)).join(', ')+
      (r.issues.length?' · '+r.issues.join(' / '):'')+' · Open the order journal for source revisions.';
  }
  if(/reconsider|outdated|review first|affected/.test(x)) {
    if(!view.value?.checks) return 'ABSTAIN · Attach the current Ledger job snapshot to check prior reviews.';
    const issues=view.value.checks.filter(c=>!['VERIFIED','SUPERSEDED'].includes(c.state));
    return 'ANSWER · '+issues.length+' held at Ledger cutoff '+view.economics.asOf+' · latest reviews compared with current evidence. '+
      issues.slice(0,5).map(c=>c.order+' v'+c.version+' · '+c.owner+' · '+c.reason).join(' / ');
  }
  if(/pending|queue|waiting/.test(x)) return 'Queue · '+view.pending+' revisions awaiting review or delivery.';
  if(/offline|stale|health|trust|sync/.test(x)) return view.current&&!view.blocked.length?
    'Checkpoint matches loaded evidence. Inspect publication dates for freshness.':'Review required · '+(view.blocked[0]??'Check pending records and source coverage.');
  const d=view.orders.find(r=>x.toUpperCase().split(/[^A-Z0-9-]/).includes(r.id));
  if(d) return d.id+' · '+d.state+' · '+(d.problems.join(' / ')||'Review source evidence.')+' · '+d.refs.join(', ');
  return 'ABSTAIN · Ask about sync health, pending work or an exact demand ID.';
}
