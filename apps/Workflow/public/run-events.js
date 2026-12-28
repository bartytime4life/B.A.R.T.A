const team=x=>x.crew?.team??[x];
const clashes=(a,b)=>team(a).some(l=>team(b).some(m=>l.operator===m.operator||l.asset===m.asset));
export function checkReservation(runs,f) {
  const need=(ok,message)=>{if(!ok) throw Error(message);};
  if(f.crew) {
    const {stock,start,end}=f.crew;
    let reserved=0;
    for(const x of runs) {
      if(!x.crew||x.state==='Cancelled') continue;
      if(x.state!=='Complete'&&start<x.crew.end&&x.crew.start<end)
        need(!clashes(f,x),'Resource windows overlap. Review the schedule.');
      const prior=x.crew.stock;
      if(x.facility===f.facility&&prior.sku===stock.sku&&prior.lot===stock.lot) {
        need(prior.opening===stock.opening,'Opening stock changed. Reconcile this lot.');
        reserved+=x.state==='Complete'?x.consumed:prior.reserve;
      }
    }
    need(reserved+stock.reserve<=stock.opening,'Insufficient unreserved stock for this lot.');
  }
}

// Shared by the manager register and disconnected exercise. Times are server UTC milliseconds.
export function runStep(runs,event) {
  const {id,action,at,fields:f}=event;
  const need=(x,msg='Check event fields and current run state.')=>{if(!x) throw Error(msg);};
  const code=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(x);
  const qty=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
  const keys=(...names)=>need(f&&Object.keys(f).length===names.length&&names.every(k=>Object.hasOwn(f,k)));
  need(code(id)&&Number.isSafeInteger(at)&&at>0&&code(event.key)&&typeof event.reason==='string'&&
    event.reason.trim()&&event.reason.length<=120);
  const r=runs.find(x=>x.id===id);
  if(action==='plan') {
    keys('facility','demand','sale','job','units','asset','operator','skill',...(f.crew?['crew']:[]),...(f.rates?['rates']:[]));
    if(f.rates) need(Object.keys(f.rates).length===6&&code(f.rates.sku)&&
      ['hour','kwh','material','fixed','revenue'].every(k=>qty(f.rates[k]))&&f.rates.revenue>0,
      'Check the planned cost and revenue assumptions.');
    need(!r&&[f.facility,f.demand,f.sale,f.asset,f.operator,f.skill].every(code)&&
      /^SO-\d{4,9}-[0-9a-f]{8}$/.test(f.sale)&&qty(f.units)&&f.units&&qty(f.job)&&f.job);
    need(!runs.some(x=>x.state!=='Cancelled'&&(x.job===f.job||x.demand===f.demand)),
      'Demand or job already assigned. Review the original run.');
    if(f.crew) checkReservation(runs,f);
    runs.push({...(f.crew?{consumed:0}:{}),...f,id,state:'Planned',logs:[event],intervals:[],materials:[],good:0,scrap:0,reworked:0,wh:0});
    return;
  }
  need(r&&at>=r.logs.at(-1).at&&!['Complete','Cancelled'].includes(r.state));
  const running=r.state==='Running';
  const stop=()=>{
    need(running);
    r.intervals.push({...(r.crew?{team:r.crew.team,review:r.crew.review}:{}),start:r.start,end:event.stopped??at,operator:r.operator,asset:r.asset,clearance:r.clearance});
    if(event.unverified||(event.stopped??at)>=r.until) r.expired=true;
    delete r.start;
  };
  const unique=ref=>need(code(ref)&&!runs.some(x=>x.logs.some(l=>l.fields.ref===ref)||x.materials.some(m=>m.ref===ref)),
    'Resource or inspection reference already used or invalid.');
  switch(action) {
    case 'handoff': {
      keys('crew');
      need(r.state==='Paused'&&!r.expired&&r.crew?.proof&&f.crew?.proof&&f.crew.after===r.crew.review&&
        r.good<r.units&&f.crew.facility===r.facility&&JSON.stringify(f.crew.stock)===JSON.stringify(r.crew.stock));
      r.crew=f.crew;
      const {operator,asset,skill}=f.crew.team[0];
      Object.assign(r,{operator,asset,skill,state:'Planned',until:0});
      delete r.clearance;
      break;
    }
    case 'clear':
      keys('clearance','until');
      need(['Planned','Paused','Ready'].includes(r.state)&&code(f.clearance)&&Number.isSafeInteger(f.until)&&f.until>at&&f.until<=8640000000000000,
        'Record a current qualification and equipment review before starting.');
      r.clearance=f.clearance;r.until=r.crew?r.crew.end:f.until;r.state='Ready';break;
    case 'start':
      keys();need(['Ready','Paused'].includes(r.state)&&(!r.crew?.proof||!r.expired)&&r.until>at,'Check readiness and clearance expiry.');
      need(!runs.some(x=>x.state==='Running'&&clashes(r,x)),
        'Operator or machine already in use.');
      r.start=at;r.state='Running';break;
    case 'pause':
      keys();stop();if(r.crew?.proof) r.until=0;r.state='Paused';break;
    case 'issue':
      keys('ref','sku','lot','units');unique(f.ref);
      need(!r.crew&&running&&at<r.until&&code(f.sku)&&code(f.lot)&&qty(f.units)&&f.units>0);
      r.materials.push({...f});break;
    case 'output':
      keys('good','scrap','reworked','wh');
      need(running&&at<r.until&&[f.good,f.scrap,f.reworked,f.wh].every(qty)&&f.good+f.scrap>0&&
        f.reworked<=f.good&&r.good+f.good<=r.units&&(r.crew||r.materials.length>0),
        'Check issued material, approved time, output and remaining units.');
      if(r.crew) {
        const {sku,lot,perUnit,reserve}=r.crew.stock;
        const units=(f.good+f.scrap)*perUnit;
        need(units<=reserve-r.consumed,'Output exceeds reserved stock. Review consumption.');
        const ref='USE-'+event.seq;
        need(!runs.some(x=>x.materials.some(m=>m.ref===ref)),'Consumption reference in use.');
        r.materials.push({sku,lot,units,ref});
        r.consumed+=units;
      }
      for(const k of ['good','scrap','reworked','wh']) r[k]+=f[k];
      break;
    case 'inspect':
      keys();need(running&&at<r.until&&r.good===r.units&&r.wh>0,'Finish the planned quantity and record metered usage.');
      stop();r.state='Inspection';break;
    case 'hold':
      keys('ref');unique(f.ref);need(r.state==='Inspection');r.state='Quality hold';break;
    case 'recheck':
      keys('ref');unique(f.ref);need(r.state==='Quality hold');r.state='Inspection';break;
    case 'pass':
      keys('ref');unique(f.ref);need(r.state==='Inspection'&&!r.expired,'Resolve holds or expired work intervals first.');
      r.inspection=f.ref;r.state='Accepted';break;
    case 'receive':
      keys('ref','lot','units');unique(f.ref);
      need(r.state==='Accepted'&&code(f.lot)&&f.units===r.good);
      r.finished={...f};r.state='Complete';break;
    case 'cancel':
      keys();need(['Planned','Ready'].includes(r.state)&&!r.intervals.length&&!r.materials.length);
      r.state='Cancelled';break;
    default: need(false);
  }
  r.logs.push(event);
}

export function runCostCheck(r,card,job) {
  const gaps=[];
  if(!r||r.state!=='Complete') return ['Production run is missing or incomplete'];
  if(r.sale!==job.sale||r.job!==job.job||r.demand!==job.demand||r.id!==card.id||
    ['good','scrap','reworked'].some(k=>card[k]!==r[k])) gaps.push('Run identity or output changed');
  const rows=k=>card.rows.filter(x=>x.kind===k);
  const materials=rows('material');
  if(materials.length!==r.materials.length||r.materials.some(m=>!materials.some(x=>
    x.ref===m.ref&&x.data.sku===m.sku&&-x.data.delta===m.units))) gaps.push('Check material issue references and quantities');
  const machines=new Map(),people=new Map();
  for(const interval of r.intervals) for(const t of interval.team??r.crew?.team??[r]) {
    const ms=interval.end-interval.start;
    machines.set(t.asset,(machines.get(t.asset)??0)+ms);
    people.set(t.operator,(people.get(t.operator)??0)+ms);
  }
  if(!machines.size||[...machines].some(([asset,ms])=>!ms||Math.round(ms/60000)!==
    rows('equipment').filter(x=>x.data.asset===asset).reduce((n,x)=>n+x.data.minutes,0))||
    rows('equipment').some(x=>!machines.has(x.data.asset))) gaps.push('Check machine identity and elapsed minutes');
  if([...people.values()].reduce((n,ms)=>n+Math.round(ms/36000),0)!==rows('labor').reduce((n,x)=>n+x.data.hours,0))
    gaps.push('Check labor hundredths against active intervals');
  const sum=(kind,key)=>rows(kind).reduce((n,x)=>n+x.data[key],0);
  if(r.wh!==sum('energy','wh')) gaps.push('Check metered energy');
  return gaps;
}

// Rates describe one planning scenario, never Ledger postings. Round each driver once.
export function floorEstimate(run,now) {
  const p=run.rates;
  if(run.crew?.after||!p||run.state==='Cancelled'||run.expired||run.state==='Running'&&now>=run.until||
    run.materials.some(m=>m.sku!==p.sku)) return null;
  const elapsed=run.intervals.reduce((n,x)=>n+x.end-x.start,0)+(run.state==='Running'?Math.max(0,now-run.start):0);
  const round=(value,base)=>(value+base/2n)/base;
  const time=round(BigInt(elapsed)*BigInt(p.hour),3600000n);
  const energy=round(BigInt(run.wh)*BigInt(p.kwh),1000n);
  const stock=run.materials.reduce((n,m)=>n+BigInt(m.units)*BigInt(p.material),0n);
  const variable=time+energy+stock;
  const incurred=variable+BigInt(p.fixed);
  const forecast=run.good?round(variable*BigInt(run.units),BigInt(run.good))+BigInt(p.fixed):null;
  if((forecast??incurred)>100000000000000n) return null;
  return {time:Number(time),energy:Number(energy),stock:Number(stock),incurred:Number(incurred),
    forecast:forecast===null?null:Number(forecast),margin:forecast===null?null:p.revenue-Number(forecast)};
}
