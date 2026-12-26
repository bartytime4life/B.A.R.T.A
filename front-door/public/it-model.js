export const categories = ['Hardware','Software','Access','Network','Cybersecurity','Other'];
export const states = ['New','In progress','Waiting','Resolved','Closed'];
export const priorities = ['Normal','High','Urgent'];
export class Invalid extends Error {}
export function localDay(date = new Date()) {
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function apply(old, input, now = new Date()) {
  const field = (key,max,required=false) => {
    const value = input[key];
    if(typeof value !== 'string' || value.length>max || (required && !value.trim()))
      throw new Invalid('Check '+key+' and its length.');
    return value.trim();
  };
  const category = old?.category ?? input.category;
  const security = category==='Cybersecurity';
  const state = old ? input.state : 'New';
  const priority = security && input.priority==='Normal' ? 'High' : input.priority;
  if(!categories.includes(category)||!states.includes(state)||!priorities.includes(priority))
    throw new Invalid('Choose a valid category, priority and status.');
  const owner=field('owner',60,state!=='New');
  const note=field('note',1000,true);
  const due=state==='Closed'?'':field('due',10,true);
  if(due && (!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||
    new Date(due).toISOString().slice(0,10)!==due)) throw new Invalid('Choose a valid follow-up date.');
  if(old?.state==='Closed' && state!=='In progress') throw new Invalid('Reopen this ticket to continue.');
  if(state==='Closed' && (old?.state!=='Resolved'||input.confirm!==true))
    throw new Invalid('Resolve first, then confirm the follow-up before closing.');
  if(security && ['Resolved','Closed'].includes(state) && input.review!==true)
    throw new Invalid('Confirm security review before resolving or closing.');
  const event={time:now.toISOString(),owner,note,state,priority,due,review:security && input.review===true,confirmed:state==='Closed'};
  return {title:old?.title??field('title',100,true),requester:old?.requester??field('requester',60,true),
    category,owner,state,priority,due,history:[...(old?.history??[]),event]};
}
export function examples() {
  return [
    ['Shipping label printer offline','Shipping','Hardware','Mira','High','Packing station 2 cannot print. Check the spare printer with the shift lead.'],
    ['Unexpected sign-in alert','Finance','Cybersecurity','Lee','Urgent','Security lead notified by phone. Confirm the review outcome with Finance.'],
    ['New starter needs scheduling access','Operations','Access','','Normal','Confirm the requested role with the supervisor.'],
    ['Conference room display flickers','Training','Hardware','Mira','Normal','Check the display after the next class.']
  ].map(([title,requester,category,owner,priority,note],i)=>{
    const date=new Date(); date.setDate(date.getDate()+[0,-1,1,2][i]);
    const fields={title,requester,category,owner,priority,note,due:localDay(date)};
    let row=apply(null,fields);
    if(i===3) row=apply(row,{...fields,state:'Resolved',note:'Cable replaced. Awaiting confirmation from Training.'});
    return {...row,id:i+1};
  });
}
