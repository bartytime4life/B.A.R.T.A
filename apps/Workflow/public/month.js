// Synthetic single-SKU orders. Whole USD throughout this isolated exercise.
// Forecast shocks and realized shocks stay separate until each due date.
const monthSites=['Salina','Hutchinson','Emporia'];
const monthSignals=[
  [4,0,'Maintenance','Press vibration','Inspect bearings',6,180],
  [9,1,'Purchasing','Frame shipment slipping','Expedite frames',8,340],
  [14,0,'Maintenance','Press wear rising','Service press',9,410],
  [19,2,'Training','Inspector certificate expiring','Book qualified relief',6,290],
  [24,1,'Purchasing','Second late shipment','Reserve alternate stock',7,325],
  [28,2,'Operations','Carrier capacity warning','Reserve truck',5,240]
];

export function monthReplay({budget=1250,margin=80,surge=2,late=true,approved=true}={}) {
  if(![budget,margin,surge].every(v=>Number.isSafeInteger(v)&&v>=0)||budget>100000||margin>10000||surge>3||
    typeof late!=='boolean'||typeof approved!=='boolean') throw Error('Check exercise assumptions.');
  const demand=day=>[10,9,7].map((n,i)=>n+(day>=7&&i!==2?surge:0));
  const capacity=[13,12,10];
  return ['Reactive','Preventive','Optimized'].map(strategy=>{
    const days=[],plans=new Map();
    let spent=0,requested=0,delivered=0,falseCost=0;
    for(let day=1;day<=30;day++) {
      const orders=demand(day),usable=[...capacity],notes=[];
      if(day===1) notes.push('Three plants share one product. All capacity is qualified and supplied.');
      if(day===5) notes.push('Sales confirms '+surge+' extra units per day each at Salina and Hutchinson from day 7.');
      const warning=monthSignals.find(s=>s[0]-2===day);
      if(warning) {
        const [due,site,team,label,work,loss,quote]=warning;
        const target=demand(due);
        const risk=Math.max(0,target[site]-(capacity[site]-loss));
        const plan={due,site,team,work,risk,cost:0,move:0,local:false};
        notes.push(team+' · '+monthSites[site]+' · '+label+'. Day '+due+' scenario puts '+risk+' units at risk. Decide today.');
        if(strategy!=='Reactive'&&approved&&risk) {
          const choices=[{cost:quote,move:0,local:true,value:risk*margin-quote}];
          if(strategy==='Optimized') {
            // Day 24: new road closure cuts the lane to one slot at dispatch.
            const spare=capacity.reduce((s,n,i)=>s+(i===site?0:n-target[i]),0);
            for(let move=1;move<=Math.min(5,risk,spare);move++) {
              const cost=55+move*22;
              choices.push({cost,move,local:false,value:move*margin-cost});
            }
          }
          const pick=choices.filter(c=>spent+c.cost<=budget&&(strategy==='Preventive'||c.value>0))
            .sort((a,b)=>b.value-a.value||a.cost-b.cost)[0];
          if(pick) {
            Object.assign(plan,pick);spent+=pick.cost;
            notes.push('Simulated sign-off · '+(pick.local?work:'Reserve '+pick.move+' network slots')+' · $'+pick.cost);
          } else notes.push('Hold · no qualifying option within the remaining ceiling.');
        } else notes.push(approved?'Hold for direct evidence.':'Review declined. No new commitments.');
        plans.set(due,plan);
      }
      const incident=monthSignals.find(s=>s[0]===day);
      let moved=0,observedLoss=null;
      if(incident) {
        const [,site,team,label,,,quote]=incident,plan=plans.get(day);
        const loss=[0,late?8:0,10,6,8,0][monthSignals.indexOf(incident)];
        observedLoss=Math.max(0,orders[site]-capacity[site]+loss);
        notes.push(label+' · unmitigated shortfall '+observedLoss+' vs '+plan.risk+' forecast.');
        if(!observedLoss) {
          falseCost+=plan.cost;
          notes.push('Warning cleared. Unneeded reservation or inspection cost $'+plan.cost+'.');
        } else {
          if(!plan.local) usable[site]-=loss;
          if(day===24) notes.push('Secondary road closure. Recheck lane availability before dispatch.');
          const slots=Math.min(plan.move,day===24?1:5);
          for(let i=0;i<3;i++) if(i!==site) {
            const count=Math.min(slots-moved,usable[i]-orders[i],Math.max(0,orders[site]-usable[site]));
            usable[i]-=count;usable[site]+=count;moved+=count;
            if(count) notes.push(monthSites[i]+' covers '+count+' units for '+monthSites[site]+'.');
          }
          const gap=Math.max(0,orders[site]-usable[site]);
          const emergency=Math.ceil(quote*1.35);
          if(gap&&approved&&spent+emergency<=budget&&gap*margin>emergency) {
            spent+=emergency;usable[site]+=gap;
            notes.push(team+' · simulated reapproval of qualified emergency cover for $'+emergency+'.');
          } else if(gap) notes.push('No affordable positive-return rescue. Flag remaining commitments.');
        }
      }
      const served=orders.map((n,i)=>Math.min(n,usable[i]));
      requested+=orders.reduce((a,b)=>a+b,0);
      delivered+=served.reduce((a,b)=>a+b,0);
      days.push({day,orders,served,notes,spent,requested,delivered,falseCost,moved,observedLoss,
        forecast:plans.get(day)?.risk??null,net:delivered*margin-spent});
    }
    return {strategy,days};
  });
}

export function monthPanel(parent) {
  function add(p,tag,text='',cls='') {
    const el=document.createElement(tag);el.textContent=text;el.className=cls;p.append(el);return el;
  }
  const header=add(parent,'section','','card');
  add(header,'small','30 DAYS / THREE PLANTS / FICTIONAL RECORDS');
  add(header,'h3','When is an early warning worth acting on?');
  add(header,'p','Replay the same orders and shocks under three policies. Approvals and all expenses are simulated. Nothing is saved or sent.');
  const form=add(header,'form','','row');
  function number(label,value,max) {
    const el=add(add(form,'label',label+' '),'input');
    el.type='number';el.min=0;el.max=max;el.step=1;el.required=true;el.value=value;return el;
  }
  const budget=number('Monthly ceiling · USD',1250,100000),margin=number('Contribution per unit · USD',80,10000),surge=number('Demand increase per plant',2,3);
  function toggle(label) {
    const el=add(add(form,'label',label+' '),'input');
    el.type='checkbox';el.checked=true;return el;
  }
  const late=toggle('First delivery slips'),approved=toggle('Simulate manager approvals');
  add(form,'button','Run month');
  const controls=add(header,'div','','row');
  const prev=add(controls,'button','Previous day'),slider=add(controls,'input'),next=add(controls,'button','Next day');
  slider.type='range';slider.min=1;slider.max=30;slider.value=30;slider.setAttribute('aria-label','Simulation day');
  const reset=add(controls,'button','Rewind'),last=add(controls,'button','Month end');
  const status=add(header,'strong');status.role='status';
  const view=add(parent,'div','','grid');
  const legend=add(parent,'details','','card');add(legend,'summary','How the strategies work');
  add(legend,'p','Reactive waits. Preventive takes affordable local precautions. Optimized maximizes forecast contribution for each warning across local work, spare qualified capacity and holding. This is a per-event comparison, not a global optimum. All policies can buy profitable emergency cover if approved and affordable.');
  add(legend,'p','Reservations are paid when made. Every order is due that day. Late units earn no modeled contribution. The margin proxy excludes fixed costs and later recovery. Six scripted signals give no evidence of real-world predictive accuracy.');
  let runs;
  const cash=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  function draw(day) {
    slider.value=day;prev.disabled=day===1;next.disabled=day===30;
    status.textContent='Day '+day+' of 30 · cumulative comparison';view.replaceChildren();
    for(const {strategy,days} of runs) {
      const d=days[day-1],card=add(view,'section','','card');
      add(card,'small',strategy);add(card,'h3',d.delivered+' / '+d.requested+' on time');
      const bar=add(card,'progress');bar.max=d.requested;bar.value=d.delivered;bar.setAttribute('aria-label',strategy+' on-time units');
      add(card,'strong',cash(d.net)+' modeled contribution after response costs');
      add(card,'p',cash(d.net-runs[0].days[day-1].net)+' vs reactive · '+cash(d.spent)+' spent · '+cash(d.falseCost)+' on cleared warnings');
      add(card,'h4','Due today');
      for(const [i,site] of monthSites.entries()) add(card,'p',site+' · '+d.served[i]+' of '+d.orders[i]);
      for(const note of d.notes) add(card,'p',note);
      const recent=days.slice(0,day).filter(x=>x.forecast!==null);
      if(recent.length) {
        const mae=recent.reduce((n,x)=>n+Math.abs(x.forecast-x.observedLoss),0)/recent.length;
        add(card,'p','Mean absolute error · '+mae.toFixed(1)+' units over '+recent.length+' resolved warnings.');
      }
      const log=add(card,'details');add(log,'summary','Review earlier decisions');
      for(const x of days.slice(0,day-1).reverse()) if(x.notes.length) add(log,'p','Day '+x.day+' · '+x.notes.join(' '));
    }
  }
  slider.oninput=()=>draw(slider.valueAsNumber);
  prev.onclick=()=>draw(slider.valueAsNumber-1);next.onclick=()=>draw(slider.valueAsNumber+1);
  reset.onclick=()=>draw(1);last.onclick=()=>draw(30);
  function run() {
    runs=monthReplay({budget:budget.valueAsNumber,margin:margin.valueAsNumber,surge:surge.valueAsNumber,late:late.checked,approved:approved.checked});
    draw(slider.valueAsNumber);
  }
  form.onsubmit=e=>{e.preventDefault();run();};run();
}
