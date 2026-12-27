import { scheduleTwin, validateTwin } from './twin.js';

// The desk is a complete event stream, never a batch of deltas. A retry
// may contain identical rows. No missing transition may be inferred.
function pulseCheck(ok) {
  if (!ok) throw Error('Maintenance history incomplete or inconsistent. Verify the source and mapping.');
}
export function replayEvents(rows, through, now) {
  pulseCheck(Array.isArray(rows) && rows.length<=4096 && Number.isSafeInteger(through) && through>=0 && Number.isSafeInteger(now));
  const log=[], state=new Map();
  for (const row of rows) {
    pulseCheck(row?.v===1 && Number.isSafeInteger(row.seq) && row.seq>0 && row.seq<=rows.length &&
      typeof row.asset==='string' && /^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(row.asset) &&
      Number.isSafeInteger(row.at) && row.at>0 && row.at<=now && typeof row.down==='boolean');
    const {v,seq,asset,at,down}=row;
    const event={v,seq,asset,at,down};
    const prior=log[seq-1];
    pulseCheck(!prior || JSON.stringify(prior)===JSON.stringify(event));
    log[seq-1]=event;
  }
  pulseCheck(log.length===through);
  let last=0;
  for(const e of log) {
    pulseCheck(e && e.at>=last && !!state.get(e.asset)!==e.down);
    state.set(e.asset,e.down);
    last=e.at;
  }
  return log;
}

// Evaluate both dispatch policies with the same constraints in every case.
export function compareDispatch(s,network=true) {
  const fast=scheduleTwin(s,{network});
  const balanced=scheduleTwin(s,{network,balance:true});
  const benefit=balanced.onTime-fast.onTime || fast.unplanned-balanced.unplanned || fast.moved-balanced.moved;
  return {...(benefit>0?balanced:fast),strategy:benefit>0?'Qualification and load':'Earliest arrival',
    earliest:fast.onTime,balanced:balanced.onTime};
}

function arrivals(s,inbound,now) {
  const changes=[],taken=new Map();
  if(!inbound) return changes;
  const {lines,history}=inbound;
  for(const lot of s.lots.filter(l=>l.state==='confirmed')) {
    const matches=lines.filter(l=>l.po===lot.po && l.line===lot.line);
    const row=matches[0];
    const total=(taken.get(row)||0)+lot.qty;
    if(matches.length!==1 || row.vendor!==lot.vendor || row.item!==lot.part || row.unit!==lot.unit ||
       row.rev!==lot.rev || total>row.remaining)
      throw Error('Reconcile supplier, item, unit, revision and remaining quantity for '+lot.id+'.');
    taken.set(row,total);
    const event=history.findLast(e=>e.po===lot.po && e.line===lot.line);
    if(!event || event.eta===null) continue;
    if(event.rev!==row.rev || event.eta<=now) throw Error('Reconfirm or withdraw the outdated ETA for '+lot.po+'.');
    const planned=lot.at;
    const minute=Math.ceil((event.eta-Date.parse(s.start))/60000);
    // An earlier estimate cannot release material before the approved plan.
    lot.at=Math.max(planned,Math.min(s.horizon+1,minute));
    changes.push({lot:lot.id,site:lot.site,part:lot.part,po:lot.po,qty:lot.qty-lot.reserved,
      planned,available:lot.at,eta:event.eta,seq:event.seq});
  }
  return changes;
}

export function projectPulse(source,feed,workflow,price=null) {
  validateTwin(source,workflow);
  const start=Date.parse(source.start);
  pulseCheck(source.workspace===feed.workspace && source.sample===feed.sample);
  if(!source.sample && start<feed.now) throw Error('Choose a future planning window. In-progress work needs a new snapshot.');
  const log=replayEvents(feed.events,feed.through,feed.now);
  const s=structuredClone(source);
  const targets=new Map(s.machines.map(m=>[m.id,m]));
  const mapped=Object.values(feed.assets);
  pulseCheck((mapped.length || (feed.equipmentDisabled && !log.length)) && mapped.every(id=>targets.has(id)) && new Set(mapped).size===mapped.length);
  const open=new Map(), windows=[];
  function block(asset,from,to) {
    const left=Math.max(0,Math.floor((from-start)/60000));
    const right=Math.min(s.horizon,Math.ceil((to-start)/60000));
    if(left>=right || from===to) return;
    const machine=feed.assets[asset];
    targets.get(machine).down.push([left,right]);
    windows.push({machine,left,right});
  }
  for(const e of log) {
    pulseCheck(Object.hasOwn(feed.assets,e.asset));
    if(e.down) open.set(e.asset,e.at);
    else {block(e.asset,open.get(e.asset),e.at);open.delete(e.asset);}
  }
  for(const [asset,at] of open) block(asset,at,start+s.horizon*60000);
  const base=compareDispatch(source);
  const inbound=source.sample?feed.inbound:workflow?.inbound;
  const changes=arrivals(s,inbound,feed.now);
  const blocked=base.jobs.filter(j=>j.steps.some(x=>windows.some(w=>
    w.machine===x.machine && x.start<w.right && x.end>w.left)) ||
    j.draws.some(d=>changes.some(c=>c.lot===d.lot && j.steps[0].start<c.available)));
  for(const c of changes) {
    const affected=base.jobs.filter(j=>j.steps[0].start<c.available && j.draws.some(d=>d.lot===c.lot));
    c.firstNeed=affected.length?Math.min(...affected.map(j=>j.steps[0].start)):null;
    c.short=affected.reduce((n,j)=>n+j.draws.find(d=>d.lot===c.lot).qty,0);
    c.machines=[...new Set(affected.flatMap(j=>j.steps.map(x=>x.machine)))];
  }
  const hold=base.onTime-blocked.reduce((n,j)=>n+(j.arrival<=j.due?j.qty:0),0);
  const home=compareDispatch(s,false), plan=compareDispatch(s);
  const orders=plan.orders.map(o=>{
    const before=base.orders.find(x=>x.id===o.id).onTime;
    const batches=blocked.filter(j=>j.order===o.id);
    return {...o,before,blocked:batches.reduce((n,j)=>n+j.qty,0),
      people:[...new Set(batches.flatMap(j=>j.steps.map(x=>x.employee)))],
      lots:[...new Set(batches.flatMap(j=>j.draws.map(x=>x.lot)))]};
  });
  const lost=orders.reduce((n,o)=>n+Math.max(0,o.before-o.onTime),0);
  pulseCheck(price===null || (Number.isSafeInteger(price) && price>=0 && price<=1000000));
  return {changes,log,open:[...open.keys()].map(a=>feed.assets[a]),windows,base,hold,home,plan,orders,lost,
    exposure:price===null?null:String(BigInt(lost)*BigInt(price))};
}

export function drillFeed(s,step,delayed=false) {
  pulseCheck(s.sample && [0,1,2].includes(step));
  const start=Date.parse(s.start);
  const events=[true,false].slice(0,step).map((down,i)=>({v:1,seq:i+1,at:start+i*60*60000,asset:'HP-01',down}));
  const lot=s.lots.find(l=>l.po==='PO-51');
  const inbound=delayed?{lines:s.lots.filter(l=>l.state==='confirmed').map(l=>({
    po:l.po,line:l.line,rev:l.rev,vendor:l.vendor,item:l.part,unit:l.unit,remaining:l.qty})),
    history:[{v:1,seq:1,po:lot.po,line:lot.line,rev:lot.rev,at:start,eta:start+(lot.at+4320)*60000}]}:undefined;
  return {inbound,sample:true,workspace:s.workspace,assets:{'HP-01':'SLN-A'},events,through:step,now:start+(step===2?3600000:0)};
}
