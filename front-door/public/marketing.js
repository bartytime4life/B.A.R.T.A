import {channels, stages, examples, apply} from './campaign-model.js';
const get = id => document.getElementById(id);
const form = document.querySelector('form'), dialog = document.querySelector('dialog');
const preview = document.body.hasAttribute('data-preview');
const money = cents => (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const node = (tag,text) => {const n=document.createElement(tag); n.textContent=text; return n;};
let rows = [], current;
for (const channel of channels) form.elements.channel.add(new Option(channel, channel));
for (const stage of stages) {
  form.elements.stage.add(new Option(stage,stage));
  get('filter').add(new Option(stage,stage));
}
function draw() {
  const list = rows.filter(r=>!get('filter').value || r.stage===get('filter').value).sort((a,b)=>a.date.localeCompare(b.date));
  const sum = key => list.reduce((total,r)=>total+r[key],0);
  const spend=sum('spend'), leads=sum('leads');
  get('totals').replaceChildren(...Object.entries({Budget:money(sum('budget')),Spent:money(spend),Leads:leads,'Cost per lead':leads?money(spend/leads):'—'}).map(([label,value])=>{
    const item=node('div',label); item.append(node('strong',value)); return item;
  }));
  get('cards').replaceChildren(...list.map(r=>{
    const card = node('article',''), edit=node('button','Edit campaign');
    edit.onclick=()=>openForm(r);
    const balance=r.budget-r.spend;
    card.append(node('small',r.channel+' · '+r.stage),node('h3',r.title),node('p',r.date+' · '+r.owner),
      node('b',r.audience),node('p',r.message),node('progress',''),node('p',money(r.spend)+' spent · '+r.leads+' leads'),
      node('strong',money(Math.abs(balance))+(balance<0?' over budget':' remaining')),edit);
    const bar=card.querySelector('progress');
    bar.max=r.budget||1; bar.value=r.spend; bar.setAttribute('aria-label','Budget used');
    if(balance<0) card.className='over';
    return card;
  }));
  if (!list.length) get('cards').append(node('p','No campaigns here yet.'));
}
function openForm(row) {
  current=row;
  form.reset();
  get('heading').textContent=row?'Edit campaign':'New campaign';
  get('error').textContent='';
  if(row) for(const field of form.elements) if(field.name)
    field.value=['budget','spend'].includes(field.name)?row[field.name]/100:row[field.name];
  get('history').replaceChildren(...(row?.history||[]).slice().reverse().map(h=>
    node('p',[new Date(h.at).toLocaleString(),h.title,h.owner,h.stage,h.date,h.channel,h.audience,h.message,money(h.spend)+' of '+money(h.budget),h.leads+' leads'].join(' · '))));
  form.querySelector('details').open=false;
  dialog.showModal();
}
async function api(options) {
  const response=await fetch('/api/marketing',options);
  const value=await response.json();
  if(!response.ok) throw Error(value.error);
  return value;
}
form.onsubmit=async event=>{
  event.preventDefault();
  const body=Object.fromEntries(new FormData(form));
  for(const key of ['budget','spend']) body[key]=Math.round(Number(body[key])*100);
  body.leads=Number(body.leads);
  if(current) Object.assign(body,{id:current.id,version:current.history.length});
  get('save').disabled=true;
  try {
    const row=preview?{...apply(current,body),id:current?.id??rows.length+1}:
      await api({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    rows=[row,...rows.filter(r=>r.id!==row.id)];
    get('filter').value='';
    draw(); dialog.close(); get('notice').textContent='Saved '+row.title;
  } catch(e){get('error').textContent=e.message;}
  finally {get('save').disabled=false;}
};
get('filter').onchange=draw;
get('cancel').onclick=()=>dialog.close();
get('new').onclick=()=>openForm(null);
try {
  const result=preview?{sample:true,rows:examples()}:await api();
  rows=result.rows;
  get('mode').textContent=preview?'Fictional demo · Reload to reset':result.sample?'Sample data · Resets on stop':'Local records';
  draw(); get('new').disabled=false;
} catch(e){get('notice').textContent=e.message;}
