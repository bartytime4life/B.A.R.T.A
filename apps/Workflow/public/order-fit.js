import {backtest} from './backtest.js';
import {sampleNetwork} from './twin-sample.js';
import {scheduleTwin} from './twin.js';
import {validatePlan} from './feasible.js';

// All fields describe a fictional offer. Minutes from origin, whole dollars at input.
export const fitFields = {
  units:['Offer units',50,2,100], price:['Sale $ / unit',5000,1,50000],
  due:['Dock deadline · min',2020,480,3360], down:['Repair ends · min',150,0,1440],
  absent:['Operator returns · min',240,0,1920], supply:['PO arrival · min',1500,0,4000],
  material:['Frame $ / unit',2400,1,30000], lane:['Transfer limit',12,0,24],
  cycle:['Build min / unit',20,10,60], extra:['Possible OT · min/day',120,0,240]
};
export const fitDefaults=()=>Object.fromEntries(Object.entries(fitFields).map(([k,v])=>[k,v[1]]));
const policies=[
  ['Decline',{skip:true}],['Full order',{}],['Half order',{half:true}],
  ['Later promise',{later:true}],['Overtime',{ot:true}],['Alternate PO',{rush:true}],
  ['Second site',{move:true}],['Advance booked work',{early:true}],
  ['Cross-training',{train:true}],['Transfer + OT + rush',{move:true,ot:true,rush:true}],
  ['Transfer + OT',{move:true,ot:true}],['Later + transfer',{later:true,move:true}]
];
function scenario(x,a) {
  const s=sampleNetwork();
  s.workspace='quote-lab';
  s.sites=s.sites.slice(0,2);
  s.routes=[{...s.routes[0],limit:a.move?x.lane:0}];
  s.machines=s.machines.slice(0,4);
  s.machines[0].minutes=x.cycle;
  s.machines[0].down=x.down?[[0,x.down]]:[];
  s.people=s.people.slice(0,4);
  for(const p of s.people.slice(0,2)) {
    if(a.ot) for(const shift of p.shifts.slice(0,2)) shift[1]+=x.extra;
  }
  if(x.absent) s.people[0].reserved=[[0,x.absent]];
  // Hypothetical qualified relief only after a successful 180-minute assessment.
  if(a.train) s.people.push({...structuredClone(s.people[0]),id:'Relief',reserved:[],
    skills:[{id:'Assembly',passed:true,from:180,until:s.horizon}]});
  const lot=(site,part,qty)=>({id:site+'-'+part,site,part,qty,reserved:0,state:'stock',at:0});
  s.lots=[lot('SLN','Frame',18),lot('SLN','Wheel',220),lot('SLN','Jig',8),
    lot('HUT','Frame',24),lot('HUT','Wheel',48),
    {...s.lots.find(l=>l.id==='L-51'),site:'SLN',qty:100,at:a.rush?180:x.supply,
      ...(a.rush?{vendor:'Express',po:'ALT',id:'ALT-1'}:{})}];
  const template=s.orders[0];
  const make=(id,qty,release,due,booked)=>({...template,batch:Math.min(qty,2),id,qty,release,due,
    parts:[...template.parts,...(booked?[{id:'Jig',each:1}]:[])]});
  s.orders=[make('River',4,0,540,true),make('Grove',4,a.early?0:1440,1800,true)];
  if(!a.skip) s.orders.push(make('Offer',a.half?Math.floor(x.units/2):x.units,0,
    a.later?Math.min(x.due+1440,s.horizon):x.due,false));
  return s;
}
function evaluate(x,[name,a]) {
  const snapshot=scenario(x,a),plan=scheduleTwin(snapshot);
  validatePlan(snapshot,plan);
  const orders=plan.orders.map(o=>{
    const jobs=plan.jobs.filter(j=>j.order===o.id);
    return {...o,finish:o.unplanned?null:Math.max(...jobs.map(j=>j.arrival))};
  });
  const quote=orders.find(o=>o.id==='Offer'),units=quote?.qty??0;
  const jobs=plan.jobs.filter(j=>j.order==='Offer');
  let minutes=0,extra=0,rush=0;
  // A rush order can displace booked work onto premium hours or express stock.
  // Decline has neither premium, so charge their full schedule-wide delta.
  for(const j of plan.jobs) {
    for(const step of j.steps) {
      if(j.order==="Offer") minutes+=step.end-step.start;
      for(const start of [480,1920])
        extra+=Math.max(0,Math.min(step.end,start+x.extra)-Math.max(step.start,start));
    }
    for(const d of j.draws) if(d.lot==='ALT-1') rush+=d.qty;
  }
  const complete=jobs.reduce((n,j)=>n+j.qty,0)===units;
  const costs={frames:units*x.material*100,wheels:units*2*15000,
    labor:minutes*125,overtime:extra*65,energy:minutes*40,freight:(quote?.moved??0)*35000,
    express:rush*40000,training:a.train?180000:0,setup:units?250000:0};
  const total=Object.values(costs).reduce((n,v)=>n+v,0);
  const revenue=units*x.price*100;
  const finance=complete?{costs,total,revenue,margin:revenue-total,
    breakEven:units?Math.ceil(total/units):null,
    cash:units?[{minute:0,cents:-total},{minute:quote.finish+43200,cents:revenue}]:[]}:null;
  const reasons=orders.filter(o=>o.onTime!==o.qty).map(o=>o.id+' · '+o.late+' late, '+o.unplanned+' unscheduled');
  if(finance && units && finance.margin<=0) reasons.push('No positive contribution');
  const approvals=['Management',...(units?['Sales','Finance','Production']:[]),
    ...(a.half||a.later?['Customer amendment']:[]),...(a.move?['Logistics']:[]),
    ...(a.rush?['Purchasing']:[]),...(a.train?['Qualification sign-off']:[]),
    ...(a.ot?['Labor']:[]),...(a.early?['Earlier release']:[])];
  return {name,units,minutes,extra,rush,orders,snapshot,plan,finance,reasons,approvals,
    due:quote?.due??null,finish:quote?.finish??null,
    original:jobs.reduce((n,j)=>n+(j.arrival<=x.due?j.qty:0),0)};
}
export function compareFit(input,objective='margin') {
  const x={};
  for(const [key,[label,,min,max]] of Object.entries(fitFields)) {
    const v=input[key];
    if(!Number.isSafeInteger(v)||v<min||v>max) throw Error(label+' requires an integer from '+min+' to '+max);
    x[key]=v;
  }
  if(!['margin','service','cash'].includes(objective)) throw Error('Unknown objective');
  const rows=policies.map(p=>evaluate(x,p));
  const valid=rows.filter(r=>!r.reasons.length && r.units);
  const score=r=>objective==='service'?r.original:objective==='cash'?-r.finance.total:r.finance.margin;
  valid.sort((a,b)=>score(b)-score(a)||b.finance.margin-a.finance.margin||a.due-b.due);
  const pick=valid[0]??(rows[0].reasons.length?null:rows[0]);
  return {version:'quote-lab/1',fictional:true,objective,input:x,pick:pick?.name??null,
    ranking:valid.map(r=>r.name),rows};
}
// Paired deterministic shocks. Frequencies have no statistical interpretation.
export function stressFit(input,name) {
  const policy=policies.find(([n])=>n===name);
  if(!policy) throw Error('Unknown option');
  return [['Repair +120',{down:Math.min(1440,input.down+120)}],
    ['PO +1 day',{supply:Math.min(4000,input.supply+1440)}],
    ['Frame +20%',{material:Math.min(30000,Math.ceil(input.material*1.2))}],
    ['Lane closes',{lane:0}],['Combined',{lane:0,absent:1440,down:600,supply:3000}]]
    .map(([shock,changes])=>{
      const r=evaluate({...input,...changes},policy);
      return {shock,changes,margin:r.finance?.margin??null,reasons:r.reasons};
    });
}

// Paired fictional history. Issue before each week, reveal disruptions only
// in the observed replay. Score shortfalls against the requested date.
export function replayFit(input,name) {
  const policy=policies.find(([n])=>n===name);
  if(!policy) throw Error('Unknown option');
  const cases=Array.from({length:24},(_,i)=>{
    const stamp=day=>new Date(Date.UTC(2026,5,1+i*7+day,14)).toISOString();
    const x={...input,units:Math.max(2,input.units-i%6)};
    const late=i%5===0;
    const y={...x,supply:Math.min(4000,x.supply+(late?1440:60)),lane:late?0:x.lane,
      down:Math.min(1440,x.down+(i%4)*45)};
    return {id:'Week-'+(i+1),issued:stamp(0),due:stamp(3),observed:stamp(4),
      forecast:x.units-evaluate(x,policy).original,actual:x.units-evaluate(y,policy).original};
  });
  return {cases,score:backtest(cases)};
}
export function fitReceipt(input,objective) {
  const report=compareFit(input,objective);
  return {...report,stress:report.rows.map(r=>[r.name,stressFit(report.input,r.name)]),
    history:report.pick?replayFit(report.input,report.pick):null};
}
