import {categories,states,priorities,localDay,examples,apply} from './it-model.js';
const el=id=>document.getElementById(id);
const dialog=document.querySelector('dialog');
const preview=document.body.hasAttribute('data-preview');
let rows=[], queue='Open', current=null;
const create=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
const options=(id,items)=>el(id).replaceChildren(...items.map(v=>new Option(v,v)));
options('category',categories);
options('priority',priorities);
function draw(){
  const today=localDay();
  const open=rows.filter(t=>t.state!=='Closed');
  const groups={Open:open,'Follow-ups due':open.filter(t=>t.due<=today),
    Cybersecurity:open.filter(t=>t.category==='Cybersecurity'),Closed:rows.filter(t=>t.state==='Closed')};
  const nav=document.querySelector('nav');
  nav.replaceChildren();
  for(const [name,list] of Object.entries(groups)){
    const b=create('button',name);
    b.append(create('strong',list.length));
    b.setAttribute('aria-pressed',String(queue===name));
    b.onclick=()=>{queue=name;draw();};
    nav.append(b);
  }
  const list=el('tickets');
  list.replaceChildren();
  const term=el('search').value.trim().toLowerCase();
  for(const t of groups[queue].sort((a,b)=>a.due.localeCompare(b.due)||priorities.indexOf(b.priority)-priorities.indexOf(a.priority))){
    if(!['IT-'+t.id,t.title,t.category,t.requester,t.owner,t.state].join(' ').toLowerCase().includes(term)) continue;
    const button=create('button','');
    button.className='row';
    for(const [value,label] of [[t.title,'IT-'+t.id+' · '+t.category],[t.owner||'Unassigned',t.requester],[t.state,t.priority],[t.due||'Complete',!t.due?'Confirmed':t.due<today?'Overdue':t.due===today?'Due today':'Follow-up']]){
      const b=create('b',value);
      if(label==='Overdue')b.className='late';
      b.append(create('span',label));button.append(b);
    }
    button.onclick=()=>edit(t);
    list.append(button);
  }
  if(!list.children.length)list.append(create('p',term?'No matching tickets.':'No tickets in this queue.'));
}
function rules(){
  const security=el('category').value==='Cybersecurity';
  const state=el('state').value, closing=state==='Closed';
  el('warning').hidden=!security;
  el('priority').options[0].disabled=security;
  if(security && el('priority').value==='Normal')el('priority').value='High';
  el('due').disabled=closing;
  el('owner').required=state!=='New';
  el('review').required=security && (closing||state==='Resolved');
  el('confirm').required=closing;
  for(const key of ['review','confirm'])el(key).parentElement.hidden=!el(key).required;
}
function edit(t,security=false){
  current=t;
  el('editor').reset();
  el('error').textContent='';
  el('intake').hidden=el('intake').disabled=!!t;
  el('heading').textContent=t?'IT-'+t.id+' · '+t.title:'New IT ticket';
  el('context').textContent=t?t.requester+' · '+t.category+' · '+t.state:'';
  el('category').value=t?.category??(security?'Cybersecurity':'Hardware');
  el('owner').value=t?.owner??'';
  el('priority').value=t?.priority??'Normal';
  el('due').value=t?.due||localDay();
  el('statusLabel').hidden=!t;
  options('state',t?.state==='Closed'?['In progress']:states.filter(s=>s!=='Closed'||t?.state==='Resolved'));
  el('state').value=t?.state==='Closed'?'In progress':t?.state??'New';
  el('save').textContent=t?.state==='Closed'?'Reopen ticket':t?'Save update':'Create ticket';
  el('history').replaceChildren();
  if(t){
    el('history').append(create('h3','Ticket history'));
    for(const e of [...t.history].reverse()){
      const p=create('p',e.note);
      p.prepend(create('small',[new Date(e.time).toLocaleString(),e.state,e.owner||'Unassigned',e.priority,e.due,e.review?'Security reviewed':'',e.confirmed?'Fix confirmed':''].filter(Boolean).join(' · ')));
      el('history').append(p);
    }
  }
  rules();dialog.showModal();dialog.scrollTop=0;
}
async function request(options){
  const response=await fetch('/api/it',options);
  const data=await response.json();
  if(!response.ok)throw Error(data.error);
  return data;
}
el('editor').onsubmit=async event=>{
  event.preventDefault();
  if(el('save').disabled)return;
  const data=Object.fromEntries(['title','requester','category','owner','note','state','priority','due'].map(k=>[k,el(k).value]));
  if(current)Object.assign(data,{id:current.id,version:current.history.length});
  for(const key of ['review','confirm'])data[key]=el(key).required&&el(key).checked;
  el('save').disabled=true;
  try{
    const saved=preview?{...apply(current,data),id:current?.id??rows.length+1}:
      await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    rows=[saved,...rows.filter(t=>t.id!==saved.id)];
    queue=saved.state==='Closed'?'Closed':saved.category==='Cybersecurity'?'Cybersecurity':'Open';
    el('search').value='';draw();dialog.close();
    el('notice').textContent='IT-'+saved.id+' saved · '+saved.state;
  }catch(e){el('error').textContent=e.message;}
  finally{el('save').disabled=false;}
};
el('category').onchange=el('state').onchange=rules;
el('new').onclick=()=>edit(null);
el('report').onclick=()=>edit(null,true);
el('cancel').onclick=()=>dialog.close();
el('search').oninput=draw;
try{
  const result=preview?{sample:true,rows:examples()}:await request();
  rows=result.rows;
  el('mode').textContent=preview?'Fictional data · Reload to reset':result.sample?'Sample · Clears on stop':'Local records · This computer';
  el('new').disabled=el('report').disabled=false;
  draw();
}catch{el('mode').textContent='Unavailable';el('notice').textContent='Could not load tickets. Check the launcher and reload.';}
