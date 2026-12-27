import { forecast, season, evaluateForecast } from './forecast.js';

const utc=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
const dollars=n=>n===null?'Unknown':'$'+n.toLocaleString('en-US');
function node(parent,tag,text='',cls='') {
  const el=document.createElement(tag);
  el.textContent=text;el.className=cls;parent.append(el);return el;
}
function button(parent,text,run) {
  const b=node(parent,'button',text);b.type='button';b.onclick=run;return b;
}
function field(parent,label,type,value) {
  const input=node(node(parent,'label',label),'input');
  input.type=type;if(value!==undefined) input.value=value;
  return input;
}
function dropdown(parent,label,choices) {
  const select=node(node(parent,'label',label),'select');
  for(const [id,name] of choices) node(select,'option',name).value=id;
  return select;
}
function archive(value) {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  link.download='forecast-'+value.asOf+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export function radarControls(root,demo,render) {
  const group=node(root,'div','','fc-fields');
  const lead=field(group,'Expedite lead · minutes','number',demo?480:'');
  const fee=field(group,'Freight quote · USD','number',demo?300:'');
  const target=dropdown(group,'Expedited lot',[['','Earliest affected lot']]);
  for(const f of [lead,fee]) {
    f.min=0;f.max=1000000;f.step=1;f.placeholder='Unknown';f.oninput=render;
  }
  function clearQuote() { if(!demo) {lead.value='';fee.value='';} }
  target.onchange=()=>{clearQuote();render();};
  const history=[];
  let selection='24 hours',last='',previous;
  return (parent,s,r,now,rate)=>{
    const options=r.changes.filter(c=>c.firstNeed!==null);
    const key=JSON.stringify([s.workspace,s.start,options.map(c=>[c.lot,c.seq])]);
    if(last!==key) {
      clearQuote();target.length=1;
      for(const c of options) node(target,'option',c.po+' · '+c.lot).value=c.lot;
      target.value='';last=key;
    }
    target.disabled=!options.length;
    const read=f=>{
      if(!f.validity.valid) throw Error('Use whole minutes and whole dollars, or leave blank.');
      return f.value===''?null:f.valueAsNumber;
    };
    const model=forecast(s,r,now,{lot:target.value||undefined,lead:read(lead),fee:read(fee),rate});
    const prior=history.at(-1);
    if(!prior || prior.asOf!==model.asOf || prior.start!==model.start) {
      history.push(model);
      if(history.length>20) history.shift();
    } else history[history.length-1]=model;
    const box=node(parent,'section','','fc-box');
    const gap=model.curves.find(c=>c.first!==null);
    const d=model.intervention;
    const risks=model.orders.filter(o=>o.qty>o.onTime);
    const zero=gap?.points.find(p=>p.balance===0 && p.at<gap.first);
    const shortage=gap?gap.site+' · '+gap.part+' first short '+utc(Date.parse(s.start)+gap.first*60000)+
      '. Peak gap '+gap.peak+' against scheduled draws.'+(zero?' Zero balance at '+utc(Date.parse(s.start)+zero.at*60000)+'.':''):'No uncovered scheduled draws. Unscheduled demand is excluded.';
    const deadline=d?.deadline!=null?utc(d.deadline)+' · '+(d.remaining<0?'first cutoff passed':
      Math.floor(d.remaining/60)+' h '+d.remaining%60+' min remaining'):'No verified cutoff. Check the lead time and affected lot.';
    const sales=risks.map(o=>o.id+' · '+(o.qty-o.onTime)+' at risk by '+utc(o.due)).join(' / ')||'All modeled orders on time.';
    const crew=model.qualifications.map(q=>q.employee+' · '+q.skill+' through '+utc(q.until)).join(' / ')||'No qualification end inside coverage.';
    node(box,'small','BUSINESS RISK RADAR   /   '+utc(now));
    node(box,'h3',d?d.po+' · '+d.part+' at '+d.site:'Shift briefing');
    node(box,'p',shortage);
    if(d) {
      const banner=node(box,'div','','fc-deadline');
      node(banner,'small','DECIDE BY · FIRST ORIGINAL BATCH');
      node(banner,'strong',deadline);
      node(banner,'p',d.lot+' · notice #'+d.notice+' · need '+utc(d.needAt)+' · '+d.quantity+' usable units');
      node(box,'p','Purchasing · Verify full-lot availability, lead and '+dollars(d.fee)+' freight. Assumes immediate approval and receipt ready to use.');
      node(box,'h3','Cost of waiting');
      node(box,'small','Original jobs held fixed. Expedite only this lot. Existing equipment blocks and other late lots still apply.');
      for(const opt of d.options) {
        const line=node(box,'div','','fc-line');
        node(line,'span',opt.label);
        node(line,'b',opt.onTime===null?'Unknown':opt.onTime+' on time');
        node(line,'span',dollars(opt.waitExposure)+' exposed');
      }
      node(box,'small','Exposure is the reduction in protected units versus acting now × assumed dollars per unit. Freight is separate. No action costs $0 in extra freight.');
    }
    node(box,'p','Sales · '+sales);
    node(box,'p','Staffing · '+crew);
    if(model.outages.length) node(box,'p','Maintenance · '+model.outages.map(m=>m.machine+' blocked from '+utc(m.start)+' to '+utc(m.end)).join(' / '));
    const horizon=dropdown(box,'Forecast window',model.windows.map(w=>[w.label,w.label]));
    horizon.value=selection;
    const result=node(box,'div','','fc-window');
    function show() {
      selection=horizon.value;result.replaceChildren();
      const w=model.windows.find(x=>x.label===selection);
      if(w.coverage==='unknown') {node(result,'p','No supported window. Refresh shift or schedule coverage.');return;}
      node(result,'b',(w.coverage==='partial'?'Partial coverage · ':'')+utc(w.start)+' → '+utc(w.end));
      node(result,'p',w.demand+' due · '+w.late+' late or unplanned · '+w.capacity+' scheduled machine minutes');
      node(result,'small','Original schedule balance at cutoff · negative values are unmet component demand.');
      const grid=node(result,'div','','fc-grid');
      for(const l of w.stock) node(grid,'span',l.site+' · '+l.part+'  '+l.balance,l.balance<0?'fc-low':'');
    }
    horizon.onchange=show;show();
    const questions=[['What runs short?',shortage],['When must I act?',deadline],['Which orders are at risk?',sales],
      ['Which qualifications end?',crew],['What does waiting a day expose?',d?dollars(d.options.find(x=>x.label==='Next day').waitExposure):'No affected lot selected.']];
    const ask=dropdown(box,'Ask BARTA · evidence from this plan',questions.map(([q],i)=>[i,q]));
    const answer=node(box,'p',questions[0][1]);ask.onchange=()=>answer.textContent=questions[ask.value][1];
    const actions=node(box,'div','','op-controls');
    button(actions,'Save forecast',()=>archive(model));
    button(actions,'Print briefing',()=>window.print());
    if(history.length>1) {
      const past=dropdown(box,'Recent forecasts · this panel only',history.map((m,i)=>[i,(i+1)+' · '+utc(m.asOf)+' · '+m.orders.reduce((n,o)=>n+o.onTime,0)+' on time']));
      past.value=String(history.length-2);
      button(box,'Download selected version',()=>archive(history[+past.value]));
    }
    const note=node(box,'small','Keep saved forecasts private. Compare a saved forecast with matched outcomes below.');
    button(actions,'Keep comparison point',()=>{previous=model;note.textContent='Kept until this panel closes.';});
    if(previous && previous.start===model.start && previous.workspace===model.workspace &&
       JSON.stringify(previous.orders.map(o=>[o.id,o.qty,o.due]))===JSON.stringify(model.orders.map(o=>[o.id,o.qty,o.due]))) {
      const total=m=>m.orders.reduce((n,o)=>n+o.onTime,0);
      node(box,'p','Compared with '+utc(previous.asOf)+' · '+total(previous)+' → '+total(model)+' on time');
    }
    return model;
  };
}

export function outcomePanel(root) {
  const box=node(root,'details');
  node(box,'summary','Compare saved forecast and outcomes');
  const a=field(box,'Saved forecast JSON','file'),b=field(box,'Observed outcomes JSON','file');
  const msg=node(box,'p');
  const read=async input=>{
    const file=input.files[0];
    if(!file || file.size>4194304) throw Error('Choose both files under 4 MiB.');
    return JSON.parse(await file.text());
  };
  a.onchange=b.onchange=()=>msg.textContent='';
  button(box,'Evaluate matched orders',async()=>{
    try {
      const score=evaluateForecast(await read(a),await read(b));
      msg.textContent=score.count+' of '+score.total+' orders · mean absolute error '+score.mae.toFixed(2)+
        ' units · forecast minus observed bias '+score.bias.toFixed(2)+' units. User-provided evidence.';
    } catch(e) {msg.textContent=e.message;}
  });
}

export function seasonPanel(root) {
  const panel=node(root,'details');
  node(panel,'summary','90-day inventory simulation · fictional');
  node(panel,'p','Separate daily model. Three facilities start with eight days of stock. Weekly deliveries replenish seven days. A delayed Hutchinson delivery affects day 15.');
  const day=field(panel,'Simulation day','range',1);day.min=1;day.max=90;
  const slip=field(panel,'Delivery slip in days','number',3);slip.min=0;slip.max=10;
  const rescue=field(panel,'Restore planned delivery','checkbox');
  const output=node(panel,'div');
  function draw() {
    output.replaceChildren();
    if(!slip.validity.valid || !slip.value) return node(output,'p','Select 0 to 10 whole days.');
    const r=season(+day.value-1,+slip.value,rescue.checked);
    node(output,'h3','Day '+day.value+' · '+r.selected.backlog+' unfilled');
    node(output,'p',r.first===null?'No backlog in this scenario.':'First backlog on day '+(r.first+1));
    const chart=node(output,'div','','fc-days');
    for(const x of r.series) {
      const bar=node(chart,'span','','fc-bar'+(x.backlog?' fc-gap':'')+(x.day===+day.value-1?' fc-today':''));
      bar.title='Day '+(x.day+1)+' · '+x.stock+' in stock · '+x.backlog+' unfilled';
    }
    node(output,'small','Green · covered / orange · backlog / outline · selected day');
    for(const x of r.selected.sites) node(output,'p',x.site+' · '+x.stock+' stock · '+x.incoming+' received · '+x.shipped+' shipped · '+x.backlog+' unfilled');
    node(output,'p',r.n?'HUT synthetic daily demand · '+r.n+' one-day forecasts. Seven-day mean absolute error '+r.mae.toFixed(2)+' units vs previous day '+r.naive.toFixed(2)+'.':'Advance past day 7 for demand forecast scoring.');
  }
  day.oninput=slip.oninput=rescue.onchange=draw;
  button(panel,'Reset simulation',()=>{day.value=1;slip.value=3;rescue.checked=false;draw();});
  panel.ontoggle=()=>{if(panel.open) draw();};
}
