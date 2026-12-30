// Takes in the machines and spare parts that the Switch to B.A.R.T.A guide checked, and can take an import back.
// The page uses planSwitch to show what would happen, and the server works it out again before it saves.
const kinds={
  machines:{list:'assets',words:{name:'name',zone:'area',plan:'service task',interval:'days between services',next:'next service'}},
  parts:{list:'parts',words:{name:'name',min:'minimum',price:'unit cost'}}
};
const limits={machines:2000,parts:5000};
const refuse=message=>{throw new Error(message);};
export const lastSwitch=s=>s.switches?.findLast(x=>!x.undone);
const pick=(r,names)=>Object.fromEntries(names.map(k=>[k,r[k]]));

function clean(kind,r) {
  if(!r || typeof r!=='object') refuse('One of the rows can’t be read.');
  const id=String(r.id??'').trim().toUpperCase();
  if(!/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(id)) refuse((r.name||id||'A row')+' needs a code of up to 24 letters, numbers, hyphens or underscores.');
  const text=(v,what)=>typeof v==='string' && v.trim() && v.trim().length<=100?v.trim():refuse(id+' needs '+what+' of up to 100 characters.');
  const whole=(v,what,min,max)=>Number.isSafeInteger(v) && v>=min && v<=max?v:refuse(id+' needs '+what+'.');
  if(kind==='parts') return {id,name:text(r.name,'a name'),qty:whole(r.qty,'a whole number in stock',0,1000000),
    min:whole(r.min,'a whole minimum',0,1000000),price:whole(r.price,'a unit cost',0,10000000)};
  const next=r.next;
  if(typeof next!=='string' || !/^\d{4}-\d\d-\d\d$/.test(next) || next<'1900-01-01' || next>='9900-01-01' || new Date(next).toJSON()?.slice(0,10)!==next) refuse(id+' needs a real date for its next service.');
  return {id,name:text(r.name,'a name'),zone:text(r.zone,'an area'),plan:text(r.plan,'a service task'),
    interval:whole(r.interval,'1 to 3,650 days between services',1,3650),next};
}

export function planSwitch(s,batch) {
  const plan={machines:{add:[],change:[],same:0},parts:{add:[],change:[],same:0},kept:[],stock:[]};
  const before=new Map();
  for(const old of s.switches??[]) if(!old.undone)
    for(const {kind,id,now} of [...old.added,...old.changed]) before.set(kind+id,{...before.get(kind+id),...now});
  for(const [kind,{list,words}] of Object.entries(kinds)) {
    const rows=batch[kind]??[],seen=new Set();
    if(!Array.isArray(rows) || rows.length>limits[kind]) refuse('One import can hold '+limits[kind].toLocaleString('en-US')+' '+kind+'.');
    for(const row of rows) {
      const next=clean(kind,row),here=s[list].find(x=>x.id===next.id),last=before.get(kind+next.id)??{};
      if(seen.has(next.id)) refuse(next.id+' is in the list twice.');
      seen.add(next.id);
      if(!here) {plan[kind].add.push(next);continue;}
      const now={};
      let kept=false;
      // A detail typed or corrected here stays. A later import only moves on what an import set.
      for(const f of Object.keys(words)) if(next[f]!==here[f]) {
        if(here[f]===last[f]) now[f]=next[f];
        else if(next[f]!==last[f]) kept=true;
      }
      if(kept) plan.kept.push(here.id+' '+here.name);
      if(kind==='parts' && next.qty!==here.qty) plan.stock.push({id:here.id,file:next.qty,here:here.qty});
      if(Object.keys(now).length) plan[kind].change.push({kind,id:here.id,name:here.name,was:pick(here,Object.keys(now)),now});
      else plan[kind].same++;
    }
  }
  return plan;
}
const shown=(f,v)=>f==='price'?'$'+(v/100).toFixed(2):v;
export const changeText=({kind,id,name,was,now})=>id+' '+name+': '+
  Object.keys(now).map(f=>kinds[kind].words[f]+' '+shown(f,was[f])+' becomes '+shown(f,now[f])).join(', ');

// The service order the app opened by itself, as long as nobody has done anything with it.
const untouched=(s,j)=>j.kind==='PM' && j.status==='Open' && j.tech==='Unassigned' && j.priority==='Normal' && !j.used.length && !j.labor && !j.minutes && !j.ref && !j.note &&
  !s.events.some(e=>e.change.job===j.id) && !JSON.stringify(s.tickets).includes(j.id);
const dropOrders=(s,asset)=>{s.jobs=s.jobs.filter(j=>j.asset!==asset || !untouched(s,j));};
// New machines get their own spot on the floor plan. Moving one there is up to the person.
function spot(n) {
  const col=n%4,row=Math.floor(n/4)%6;
  return {x:12+col*25,y:8+row*17};
}

// Both return what the history shows.
export function switchImport(s,p,actor) {
  const plan=planSwitch(s,p);
  const added=[],changed=[...plan.machines.change,...plan.parts.change].map(({kind,id,was,now})=>({kind,id,was,now}));
  for(const m of plan.machines.add) {
    s.assets.push({...m,...spot(s.assets.length),limit:null,readings:[]});
    added.push({kind:'machines',id:m.id,now:pick(m,Object.keys(kinds.machines.words)),at:pick(s.assets.at(-1),['x','y'])});
  }
  for(const b of plan.parts.add) {
    s.parts.push({...b});
    added.push({kind:'parts',id:b.id,now:pick(b,['qty',...Object.keys(kinds.parts.words)])});
  }
  for(const {kind,id,now} of changed) {
    Object.assign(s[kinds[kind].list].find(x=>x.id===id),now);
    if(now.next) dropOrders(s,id);
  }
  const source=(typeof p.source==='string'?p.source.trim().slice(0,60):'')||'your files';
  if(added.length || changed.length) (s.switches??=[]).push({id:s.switches.length+1,source,time:new Date().toISOString(),by:actor,added,changed});
  return {action:'import',ref:source,qty:added.length+changed.length};
}

export function switchUndo(s,p) {
  const last=lastSwitch(s);
  if(!last || last.id!==p.id) refuse('There is no such import to undo. Refresh and check again.');
  const kept=[];
  let removed=0;
  for(const {kind,id,was,now} of last.changed) {
    const r=s[kinds[kind].list].find(x=>x.id===id);
    if(!r) continue;
    for(const f of Object.keys(was)) if(r[f]===now[f]) r[f]=was[f]; else if(!kept.includes(id)) kept.push(id);
    if(now.next) dropOrders(s,id);
  }
  for(const {kind,id,now,at} of last.added) {
    const list=kinds[kind].list,r=s[list].find(x=>x.id===id);
    if(!r) continue;
    const same=Object.keys(now).every(f=>r[f]===now[f]);
    const used=kind==='parts'?s.jobs.some(j=>j.used.some(u=>u.part===id)) || s.events.some(e=>e.change.part===id):
      r.readings.length || r.limit || r.needs?.length || r.x!==at.x || r.y!==at.y || s.availability?.some(e=>e.asset===id) ||
      s.jobs.some(j=>j.asset===id && !untouched(s,j));
    if(!same || used) {if(!kept.includes(id)) kept.push(id);continue;}
    if(kind==='machines') s.jobs=s.jobs.filter(j=>j.asset!==id);
    s[list]=s[list].filter(x=>x!==r);
    removed++;
  }
  Object.assign(last,{undone:new Date().toISOString(),removed,kept});
  return {action:'import undone',ref:last.source,qty:removed};
}
