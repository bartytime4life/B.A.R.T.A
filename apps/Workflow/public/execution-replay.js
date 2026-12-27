import { executeDecision } from './execution.js';
import { outcomeReport } from './execution-outcomes.js';
import { recoveryDefaults, optimizeRecovery, recoveryFixture } from './optimizer.js';

// A handoff is a proposed set of checks. It never books a shift, accepts a
// quote, dispatches material or authorizes a transaction in another app.
export function executionProposal(x,owner,now,basis) {
  if(!x.best || x.timedOut) throw Error('Finish the search before preparing a proposal.');
  const after=minutes=>new Date(now+60000*minutes).toISOString();
  const tasks=[];
  function job(id,team,title,depends,minutes,facility='Network') {
    tasks.push({id,team,title,owner,facility,depends,minutes,due:after((tasks.length+1)*60)});
  }
  job('check','Operations','Recheck affected orders, inventory and equipment availability',[],20);
  for(const [i,a] of x.best.actions.entries())
    job('choice'+i,a.role,'Check '+a.label+' · '+a.source,['check'],20,x.demo?(a.id==='overtime'?'EMP':a.id==='freight'?'HUT':'Network'):'Network');
  const checks=tasks.slice(1).map(t=>t.id);
  job('qualification','Training','Confirm staffing, qualification windows and safety clearance',['check'],15);
  job('plan','Production','Review revised schedule and capacity against deadlines',[...checks,'qualification'],30);
  job('dispatch','Shipping','Verify delivery commitments and shipment evidence',['plan'],20);
  job('reconcile','Accounting','Check costs against supporting records and reconcile the outcome',['dispatch'],15);
  return {id:'REC-'+now,title:'Review '+x.best.id,source:x.workspace+' / '+x.best.id+' / '+new Date(x.asOf).toISOString(),
    goal:x.best.onTime,baselineUnits:x.baseline.onTime,marginCents:x.options.margin,expires:after(1440),
    projectedCents:x.best.cost,limitCents:x.options.budget,tasks,basis};
}

export function offlineRegister() {
  const decisions=new Map(),people=['alex','robin','sam'];
  return async command=>{
    if(command) {
      const actor=command.simulate??'alex';
      if(!people.includes(actor)) throw Error('Select a fictional manager.');
      const next=executeDecision(decisions.get(command.id),command,actor,new Date().toISOString());
      if(next.tasks.some(t=>!people.includes(t.owner))) throw Error('Unknown coordinator.');
      decisions.set(next.id,next);
    }
    return {decisions:structuredClone([...decisions.values()]),people,login:'alex',basis:'exercise'};
  };
}

export function executionStory(budget=65000,actual=9,cost=32000) {
  const base={...recoveryDefaults(),absent:true,budget};
  const first=optimizeRecovery(null,base);
  const second=optimizeRecovery(null,{...base,disabled:['overtime']});
  const clock=Date.parse('2026-12-29T14:00:00Z');
  let d=null,minute=0;
  const scenes=[];
  function scene(label,text) {scenes.push({label,text,decision:d});}
  function change(actor,action,extra={}) {
    d=executeDecision(d,{...extra,id:'REVIEW-51',action,version:d?.version??0},actor,
      new Date(clock+minute++*60000).toISOString());
  }
  function proposal(x) {
    const plan=executionProposal(x,'alex',clock);
    for(const t of plan.tasks) if(t.team==='Training') t.owner='sam';
    return plan;
  }
  for(const [i,name] of ['Original plan','Supplier delay','Press offline','Staff absence'].entries()) {
    const {r}=recoveryFixture({...base,delay:i?72:0,outage:i>=2,absent:i>=3});
    scene(name,['Three facilities share demand.','PO-51 is delayed 72 hours.','SLN-A is unavailable.','E104 loses the second shift.'][i]+
      ' Hold delivers '+r.hold+' units on time. Redispatch delivers '+r.plan.onTime+'.');
  }
  scene('Competing deadlines',first.selectedPlan.orders.map(o=>o.id+' · '+o.onTime+' of '+o.qty+' on time in the candidate').join(' / '));
  const dollars=n=>'$'+(n/100).toFixed(2);
  scene('Financial exposure','Estimate '+dollars(first.best.net)+' incremental contribution versus holding, after '+dollars(first.best.cost)+' in quoted costs.');
  change('alex','propose',proposal(first));
  scene('Compare options','Hold '+first.baseline.onTime+' · dispatch '+first.disrupted+' · preferred '+first.best.onTime+' on time. Review source assumptions.');
  change('robin','approve');
  scene('Independent approval','Robin reviews Alex’s proposed scope and spending ceiling.');
  change('alex','complete',{task:'check',evidence:'Sample inventory check INV-51'});
  scene('Department handoff','Operations submitted evidence. Dependent assignments wait for verification.');
  change('robin','invalidate',{reason:'Relief shift no longer available'});
  scene('Secondary disruption','Relief staffing is withdrawn. Pause the original plan and check available alternatives.');
  change('alex','revise',proposal(second));
  change('robin','approve');
  scene('Replan and approve','New target '+d.goal+' units at '+dollars(d.projectedCents)+'. Prior evidence stays in history. Recheck revised work.');
  for(const t of d.tasks) {
    change(t.owner,'complete',{task:t.id,evidence:'Sample source '+t.id+'-51'});
    change('robin','verify',{task:t.id,evidence:'Sample inspection '+t.id+'-52'});
  }
  scene('Recovery verified','All revised assignments have independent checks. Financial reporting remains open.');
  change('robin','close',{actualUnits:actual,actualCents:cost,evidence:'Fictional dispatch D-51 and cost record GL-51'});
  scene('Reconciliation','Sample dispatch and cost evidence attached. Estimated benefit is never booked as savings.');
  scene('Forecast error',outcomeReport(d).summary);
  scene('Lesson','Check relief staffing before relying on the original service target. One exercise cannot establish a historical trend.');
  return scenes;
}
