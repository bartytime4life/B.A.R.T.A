import {randomUUID} from 'node:crypto';
import {switchImport,switchUndo} from './switching.mjs';

export function check(ok, message='Check the submitted values.') {
  if (!ok) throw new Error(message);
}
function str(x, length=100, optional=false) {
  check(typeof x==='string' && x.trim().length<=length && (optional || x.trim()));
  return x.trim();
}
function num(x, min=0, max=1000000) {
  check(Number.isSafeInteger(x) && x>=min && x<=max);
  return x;
}
function date(x) {
  check(typeof x==='string' && x>='1900-01-01' && x<'9900-01-01' && /^\d{4}-\d\d-\d\d$/.test(x) && new Date(x).toJSON()?.slice(0,10)===x);
  return x;
}
export function plus(day,n) {
  return new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10);
}
export function empty() {
  return {site:randomUUID(),assets:[],jobs:[],parts:[],events:[],tickets:[]};
}
export function forecast(a) {
  const r=a.readings.slice(-3);
  if(!r.length) return null;
  const last=r.at(-1);
  if(!a.limit) return null;
  if(last.value>=a.limit) return last.day;
  if(r.length<3 || !(r[0].value<r[1].value && r[1].value<last.value)) return null;
  const span=(Date.parse(last.day)-Date.parse(r[0].day))/86400000;
  const days=Math.ceil((a.limit-last.value)*span/(last.value-r[0].value));
  return days<=365 ? plus(last.day,days) : null;
}
export function cost(j) {
  return j.labor + j.used.reduce((n,u)=>n+u.qty*u.price,0);
}
function schedule(s,a,today) {
  const predicted=forecast(a);
  for(const [kind,due,title] of [
    ['PM',a.next,a.plan],
    ['Trend',predicted,'Review vibration trend']
  ]) {
    if(!due || due>plus(today,7) || (kind==='Trend' && a.reviewed===a.readings.length)) continue;
    const current=s.jobs.find(j=>j.asset===a.id && j.kind===kind && !j.done);
    if(current && kind==='Trend' && due<current.due) current.due=due;
    if(!current)
      job(s,a,kind,due,title,'Unassigned');
  }
}
// Most machines have no vibration limit. Without one, readings are kept and nothing is estimated.
const vibration=x=>x===undefined||x===null?null:num(x,1,100000);
function priority(value='Normal') {
  check(['Urgent','High','Normal'].includes(value),'Choose a valid priority.');
  return value;
}
function job(s,a,kind,due,title,tech,level) {
  // Undoing an import removes its untouched orders. Their numbers are not given out again.
  s.lastJob=Math.max(s.lastJob||0,s.jobs.length)+1;
  const id='WO-'+String(s.lastJob).padStart(4,'0');
  s.jobs.push({id,asset:a.id,kind,due,title,tech,priority:priority(level),status:'Open',used:[],labor:0,minutes:0,ref:''});
}
export function apply(s,p,actor,today) {
  const a=s.assets.find(x=>x.id===p.asset);
  const j=s.jobs.find(x=>x.id===p.job);
  const b=s.parts.find(x=>x.id===p.part);
  const id=()=> {
    const v=str(p.id,24).toUpperCase();
    check(/^[A-Z0-9][A-Z0-9_-]*$/.test(v),'Use letters, numbers, hyphens or underscores.');
    return v;
  };
  const point=()=>({x:num(p.x,3,97),y:num(p.y,3,97)});
  switch(p.action) {
    case 'availability': {
      check(a && typeof p.down==='boolean' && !!a.unavailable!==p.down,'Check the asset and its current availability.');
      const at=Date.now();
      const previous=s.availability?.at(-1);
      check(!previous || at>=previous.at,'Check the server clock.');
      const event={v:1,seq:(s.availability?.length||0)+1,asset:a.id,down:p.down,at};
      (s.availability??=[]).push(event);
      a.unavailable=p.down;
      p={action:'availability',...event};
      break;
    }
    case 'asset':
      check(!s.assets.some(x=>x.id===id()),'Asset already exists.');
      s.assets.push({id:id(),name:str(p.name),zone:str(p.zone),...point(),plan:str(p.plan),
        next:date(p.next),interval:num(p.interval,1,3650),limit:vibration(p.limit),readings:[]});
      break;
    case 'move':
      check(a); Object.assign(a,point(),{zone:str(p.zone)}); break;
    case 'limit':
      check(a);a.limit=vibration(p.limit);break;
    case 'needs':
      check(a && Array.isArray(p.needs) && p.needs.length<=20,'Choose up to 20 qualifications.');
      a.needs=p.needs.map(({id,name,source})=>({id:num(id,1),name:str(name),source}));break;
    case 'reading':
      check(a && p.day<=today && p.day>(a.readings.at(-1)?.day||''),'Use a later reading date through today.');
      a.readings.push({day:date(p.day),value:num(p.value)});break;
    case 'job':
      check(a);job(s,a,'Repair',date(p.due),str(p.title),str(p.tech,100),p.priority);break;
    case 'part':
      check(!s.parts.some(x=>x.id===id()),'Part already exists.');
      s.parts.push({id:id(),name:str(p.name),qty:num(p.qty),min:num(p.min),price:num(p.price,0,10000000)});break;
    case 'receive':
      check(b);
      const receipt=str(p.ref,60).toUpperCase();
      check(!s.events.some(e=>e.change.action==='receive' && e.change.part===b.id &&
        e.change.ref.trim().toUpperCase()===receipt),'Receipt already recorded for this part.');
      b.qty=num(b.qty+num(p.qty,1));break;
    case 'issue':
      check(j && !j.done && b && b.qty>=num(p.qty,1),'Check stock and open work order.');
      b.qty-=p.qty;j.used.push({part:b.id,qty:p.qty,price:b.price});break;
    case 'update':
      check(j && !j.done && ['Open','In progress','Waiting','Complete'].includes(p.status));
      Object.assign(j,{priority:priority(p.priority??j.priority),tech:str(p.tech,100),status:p.status,ref:str(p.ref,60,true)});
      if(p.note!==undefined) j.note=str(p.note,800,true);
      if(p.labor!==undefined) j.labor=num(p.labor,0,100000000);
      if(p.minutes!==undefined) j.minutes=num(p.minutes);
      if(j.status==='Complete') {
        check(j.note,'Add repair notes to complete the order.');
        j.done=today;
        const asset=s.assets.find(x=>x.id===j.asset);
        if(j.kind==='PM') asset.next=plus(today,asset.interval);
        if(j.kind==='Trend') asset.reviewed=asset.readings.length;
      }
      break;
    case 'switchImport': p=switchImport(s,p,actor);break;
    case 'switchUndo': p=switchUndo(s,p);break;
    default: throw Error('Unknown action.');
  }
  s.events.push({actor,day:today,change:p});
  tick(s,today);
}
export function tick(s,today) {
  for(const a of s.assets) schedule(s,a,today);
}
export function sample(day) {
  const s=empty();
  const add=p=>apply(s,p,'Sample',day);
  for(const [id,name,zone,x,y,n] of [
    ['HP-01','Hydraulic press','Forming',18,26,-2],['CV-02','Transfer conveyor','Assembly',52,53,18],
    ['AC-03','Air compressor','Utilities',81,24,3],['ML-04','Vertical mill','Machining',20,78,26]
  ]) add({action:'asset',id,name,zone,x,y,plan:'Scheduled inspection',interval:30,next:plus(day,n),limit:10});
  for(const asset of ['HP-01','ML-04']) add({action:'needs',asset,needs:[{id:1,name:'Equipment isolation'}]});
  [3,5,7].forEach((value,i)=>add({action:'reading',asset:'CV-02',day:plus(day,i-2),value}));
  add({action:'job',asset:'ML-04',title:'Investigate coolant leak',due:day,tech:'Jordan',priority:'High'});
  add({action:'part',id:'BR-6205',name:'Sealed bearing',price:1850,min:4,qty:3});
  add({action:'part',id:'FT-12',name:'Return filter',price:4290,min:2,qty:9});
  add({action:'update',job:'WO-0001',tech:'Morgan',priority:'Urgent',status:'In progress',ref:'DS-2002'});
  return s;
}
