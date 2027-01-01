const $=q=>document.querySelector(q);
const main=$('main');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const usd=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const cost=j=>j.labor+j.used.reduce((n,u)=>n+u.qty*u.price,0);
const sum=(jobs,fn)=>jobs.reduce((n,j)=>n+fn(j),0);
const apps={purchasing:'Purchasing',desk:'Demand Desk',shipping:'Shipping & Receiving',ledger:'Accounting',sales:'Sales',operations:'Operations'};
let s,suite;
const tag=(v,w=false)=>`<span class="tag ${w?'warn':''}">${esc(v)}</span>`;
const link=(path,text)=>`<a href="#${esc(path)}">${esc(text)}</a>`;
const heading=(title,sub,extra='')=>`<div class="heading"><div><div class="eyebrow">${esc(sub)}</div><h1>${esc(title)}</h1></div>${extra}</div>`;
const box=(name,body)=>`<section><h2>${esc(name)}</h2>${body||'<small>No records yet.</small>'}</section>`;
const fold=(name,body,open=false)=>`<details ${open?'open':''}><summary>${esc(name)}</summary>${body}</details>`;
const metrics=items=>'<div class="metrics">'+items.map(([title,value])=>`<div class="metric"><small>${title}</small><b>${esc(value)}</b></div>`).join('')+'</div>';
const field=(key,label,type='text',value='',attrs='')=>`<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${attrs} ${attrs.includes('optional')?'':'required'}></label>`;
const num=(key,label,v='',min=0)=>field(key,label,'number',v,'min="'+min+'"');
const money=(key,label,cents)=>field(key,label,'number',cents===undefined?'':(cents/100).toFixed(2),'min="0" step="0.01"');
const pick=(key,label,items,value)=>`<label>${label}<select required name="${key}">${items.map(([id,text])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const hidden=(name,v)=>`<input type="hidden" name="${name}" value="${esc(v)}">`;
const form=(action,body,button)=>`<form data-action="${action}">${body}<button>${button}</button></form>`;
const row=(text,sub,right='')=>`<div class="row"><div>${text}<small>${esc(sub)}</small></div>${right}</div>`;
const assetName=id=>s.assets.find(a=>a.id===id)?.name;
const priorities=['Urgent','High','Normal'];
const priorityField=value=>pick('priority','Priority',priorities.map(x=>[x,x]),value||'Normal');
const rank=j=>priorities.indexOf(j.priority||'Normal');
const unqualified=j=>(j.checks||[]).filter(c=>c.ok===false);
const techField=(label,value)=>field('tech',label,'text',value,'list="people" maxlength="100"')+
  `<datalist id="people">${(s.training?.people||[]).map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
function jobs(list) {
  return list.slice().sort((a,b)=>rank(a)-rank(b)||a.due.localeCompare(b.due)).map(j=>
    row((rank(j)<2?tag(j.priority,true)+' ':'')+(unqualified(j).length?tag('Check training',true)+' ':'')+link('job/'+j.id,j.title),[j.id,j.asset,assetName(j.asset),j.tech,j.kind].join(' · '),
    `<span>${tag(j.status,!j.done && j.due<s.today)}<small>${j.done?usd(cost(j)):'Due '+j.due}</small></span>`)).join('');
}
const newJob=id=>form('job',pick('asset','Asset',s.assets.map(a=>[a.id,a.name]),id)+
  field('title','Task')+priorityField()+techField('Technician','Unassigned')+field('due','Due','date',s.today),'Create order');
function floor() {
  return `<svg class="map" viewBox="0 0 600 350" aria-label="Asset locations">
  <defs><pattern id="tile" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#264952"/></pattern></defs>
  <rect width="600" height="350" fill="url(#tile)"/>
  <path d="M14 14H586V336H14Z" fill="none" stroke="#64838b" stroke-width="3"/>
  ${s.assets.map(a=>`<a href="#asset/${a.id}"><g transform="translate(${55+a.x*4.9} ${22+a.y*3})">
  <title>${esc(a.name+' · '+a.zone)}</title><rect x="-58" y="-20" width="116" height="40" rx="8" fill="${s.jobs.some(j=>j.asset===a.id&&!j.done)?'#9a491a':'#00756e'}"/>
  <text y="6" text-anchor="middle">${a.id.slice(0,10)}</text></g></a>`).join('')}</svg>
  <small>Amber marks open work. Select a tag to open its equipment record.</small>`;
}
const coords=a=>field('zone','Area','text',a?.zone)+num('x','Map X · 3–97',a?.x??50,3)+num('y','Map Y · 3–97',a?.y??50,3);
function dashboard() {
  const open=s.jobs.filter(j=>!j.done),low=s.parts.filter(b=>b.qty<=b.min);
  return heading('Shift overview',s.today+' / Maintenance desk','<a class="button" href="#new">+ Work order</a>')+
    metrics([['Open orders',open.length],['Overdue',open.filter(j=>j.due<s.today).length],
      ['Parts at minimum or lower',low.length],['Recorded costs · all time',usd(sum(s.jobs,cost))]])+
    `<div class="split"><div>${box('Work queue',jobs(open)||'No open orders. '+link('assets','Register equipment'))}
    ${box('Stock alerts',low.map(b=>row(link('parts',b.name),b.id,tag(b.qty+' left',true))).join('')||'No shortages recorded.')}</div>
    <div>${box('Plant floor',link('assets',s.assets.length+' assets')+floor())}
    ${box('Downtime',row('All orders','All time',tag(sum(s.jobs,j=>j.minutes)+' min'))+link('history','Review costs and repairs →'))}</div></div>`;
}
function assets() {
  return heading('Equipment','Asset register',undoLink())+fold('Register equipment',form('asset',
    field('id','Asset tag')+field('name','Name')+coords()+field('plan','PM task')+num('interval','Repeat every (days)',30,1)+
    field('next','Next PM','date',s.today)+field('limit','Vibration limit (mm/s), if it has one','number','','min="1" optional'),'Register'),!s.assets.length)+
    `<div class="split space">${box('Floor plan',floor())}${box('Equipment list',s.assets.map(a=>
      row(link('asset/'+a.id,a.name),a.id+' · '+a.zone+' · PM '+a.next)).join(''))}</div>`;
}
function qualifications(a) {
  const needs=a.needs||[],t=s.training;
  if(!t && !needs.length) return '';
  const chosen=c=>needs.some(n=>n.id===c.id && n.source===t.source);
  const edit=t?.courses?fold('Change qualifications',t.courses.length?form('needs',hidden('asset',a.id)+
      '<div class="wide">'+t.courses.map(c=>`<label class="check"><input type="checkbox" name="courses" value="${c.id}" ${chosen(c)?'checked':''}>${esc(c.name)}</label>`).join('')+'</div>',
      'Save qualifications'):'<small>Add courses in Training first.</small>')
    :`<small>${esc(t?.issue||'Training isn’t connected.')}</small>`+(needs.length?form('needs',hidden('asset',a.id),'Remove all qualifications'):'');
  return box('Qualifications needed',(needs.map(n=>row(esc(n.name),'')).join('')||
    '<small>None chosen. Work on this machine isn’t checked against Training.</small>')+edit);
}
function equipment(a) {
  const key=hidden('asset',a.id);
  return heading(a.name,a.id+' / '+a.zone,link('assets','All equipment'))+
    `<div class="split"><div>${box('Service plan',row(esc(a.plan),'Every '+a.interval+' days',tag(a.next))+fold('Move equipment',form('move',key+coords(a),'Save location')))}
    ${qualifications(a)}
    ${box('Vibration · mm/s',(a.limit?row('Site limit '+a.limit,'Estimate uses the last three rising daily observations.',tag(a.predicted?'Review by '+a.predicted:'No projection',!!a.predicted)):row('No limit set','Readings are kept. Set a limit to get a review date.'))+
      a.readings.slice(-5).map(r=>row(r.day,'',tag(r.value,!!a.limit&&r.value>=a.limit))).join('')+
      form('reading',key+field('day','Reading date','date',s.today)+num('value','Whole mm/s'),'Record')+
      '<br>'+fold(a.limit?'Change the limit':'Set a limit',form('limit',key+field('limit','Vibration limit (mm/s)','number',a.limit,'min="1" optional')+'<small>From the manufacturer or a qualified person. Leave it empty for no limit.</small>','Save limit')))}
    ${s.canReport || a.unavailable ? box('Production availability',
      tag(a.unavailable?'Unavailable':'No open outage',!!a.unavailable)+
      (s.canReport?form('availability',key+hidden('down',a.unavailable?'no':'yes')+
      '<small>Records the server time for planning only. Follow site procedures before reporting a return to service.</small>',
      a.unavailable?'Report return to service':'Report outage'):'')):''}
    ${box('Service history',jobs(s.jobs.filter(j=>j.asset===a.id))+fold('New work order',newJob(a.id)))}
    ${box('Local troubleshooting',s.ai?'For qualified review only. Never use model output to authorize work.'+
      form('assist',key+field('symptoms','Observed symptoms'),'Ask local model')+'<pre id="answer"></pre>':'Ollama is off. Configure CMMS_MODEL on the server to enable local review.')}
    </div><section class="label"><h2>${a.id}</h2>${esc(a.name)}<br><img src="/qr/${a.id}" alt="Scan to open equipment"><br><button id="print">Print label</button></section></div>`;
}
function order(j) {
  const key=hidden('job',j.id);
  return heading(j.title,j.id+' / '+j.kind+' / Due '+j.due,link('asset/'+j.asset,assetName(j.asset)))+
    `<div class="split"><div>${box(j.status,j.done?row(esc(j.note),j.tech+' · '+j.done+' · '+j.minutes+' min down · '+j.ref):
      form('update',key+priorityField(j.priority)+techField('Assigned to',j.tech)+pick('status','Status',['Open','In progress','Waiting','Complete'].map(x=>[x,x]),j.status)+
      field('ref','Suite record ID','text',j.ref,'optional')+
      '<small class="wide">To complete, record the repair, downtime and labor cost.</small>'+
      field('note','Repair notes','text',j.note,'optional maxlength="800"')+num('minutes','Downtime (minutes)',j.minutes)+money('laborUsd','Labor so far ($)',j.labor),'Save order'))}
    ${box('Parts and labor',j.used.map(u=>row(esc(u.part),'Qty '+u.qty,usd(u.qty*u.price))).join('')+
      row('Labor','',usd(j.labor))+row('<strong>Total</strong>','',usd(cost(j)))+
      (j.done?'':s.parts.length?form('issue',key+pick('part','Part',s.parts.map(b=>[b.id,b.name+' · '+b.qty]))+num('qty','Quantity',1,1),'Issue part'):link('parts','Add stock')))}</div>
    <div>${j.checks?box('Qualifications',j.checks.map(c=>row(esc(c.name),c.text,
      tag(c.ok?'Qualified':c.ok===false?'Check training':'Not checked',!c.ok))).join('')+
      '<small>From Training, by name. A warning doesn’t stop the job.</small>'):''}
    ${box('Workflow handoff',form('prepare',key+pick('app','Send review to',Object.entries(apps)),'Prepare draft')+link('suite','Review drafts and related records'))}
    ${box('Linked records',suite?records(j.ref,j.id):link('suite','Refresh Workflow to see records'))}</div></div>`;
}
function inventory() {
  return heading('Spare parts','Inventory',undoLink())+fold('Add stock item',form('part',field('id','SKU')+field('name','Description')+
    num('qty','On hand')+num('min','Minimum')+money('priceUsd','Unit cost ($)'),'Add item'))+
    '<div class="grid space">'+s.parts.map(b=>`<div>${box(b.name,row(esc(b.id),'Min '+b.min+' · '+usd(b.price)+' each',tag(b.qty+' available',b.qty<=b.min))+
    fold('Record receipt',form('receive',hidden('part',b.id)+num('qty','Quantity',1,1)+field('ref','Receipt reference'),'Receive'))+
    (b.qty<=b.min?form('prepare',hidden('part',b.id)+hidden('app','purchasing'),'Prepare purchasing review'):''))}</div>`).join('')+'</div>';
}
// The Switch to B.A.R.T.A guide opens this page and hands over the lists it checked. Both pages are on this
// computer. It can only fill in this review: the person signed in here decides.
let guide,given,switching;
const visit=String(Math.random());
const tell=message=>guide?.source.postMessage({barta:'switch',app:'maintenance',...message},guide.origin);
window.addEventListener?.('message',async event=>{
  if(!window.opener || event.source!==window.opener || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(event.origin) || event.data?.barta!=='switch') return;
  guide=event;
  if(event.data.hello) tell({ready:!!s,page:visit});
  else if(event.data.batch && s) {
    given=event.data.batch;
    try {await review(given.undo?'undo':'import');} catch(err) {message(err.message);}
  }
});
async function review(page) {
  switching??=await import('/switching.mjs');
  await load();
  if(!s) return;
  if(location.hash==='#'+page) render(); else location.hash=page;
}
const count=(n,one)=>n+' '+one+(n===1?'':'s');
const some=(rows)=>'<p>'+rows.slice(0,12).map(esc).join('<br>')+(rows.length>12?'<br>and '+(rows.length-12)+' more':'')+'</p>';
function importing() {
  if(!given || given.undo || !switching) return 'Open this from the Switch to B.A.R.T.A guide.';
  let plan;
  try {plan=switching.planSwitch(s,given);} catch(err) {return heading('These lists can’t be read','Import')+box('Fix this in the guide',esc(err.message));}
  const part=(p,one)=>count(p.add.length,'new '+one)+(p.change.length?', '+p.change.length+' changed':'')+(p.same?', '+p.same+' already here':'');
  const changes=[...plan.machines.change,...plan.parts.change],work=plan.machines.add.length+plan.parts.add.length+changes.length;
  const soon=plan.machines.add.filter(m=>Date.parse(m.next)<=Date.parse(s.today)+7*86400000).length;
  return heading('Check before importing','Import from '+given.source)+box('What will be added','<p>'+[given.machines && part(plan.machines,'machine'),given.parts && part(plan.parts,'spare part')].filter(Boolean).join(' · ')+'.</p>'+
    (soon?'<p>'+count(soon,'machine')+(soon===1?' is':' are')+' due for service within a week or overdue, and '+(soon===1?'gets':'get')+' a work order.</p>':'')+
    (plan.machines.add.length?'<small>New machines are spread over the floor plan. Move them on their own pages.</small>':''))+
    (changes.length?box('Will be updated',some(changes.map(switching.changeText))):'')+
    (plan.kept.length?box('Changed in both places, so yours is kept',some(plan.kept)):'')+
    (plan.stock.length?box('Stock that differs. An import never moves stock, so check these with a count',some(plan.stock.map(x=>x.id+': '+x.file+' in the file, '+x.here+' here'))):'')+
    (work?form('switchImport','','Import these'):'<p>Everything is already here.</p><button id="totals">Send the totals to the guide</button>');
}
function undoing() {
  const last=s.switches?.findLast(x=>!x.undone);
  if(!last) return heading('Nothing to undo','Import')+'There is no import to undo.';
  return heading('Undo the last import','Import from '+last.source)+box(count(last.added.length,'record')+' added, '+last.changed.length+' updated',
    '<p>By '+esc(last.by)+' on '+esc(new Date(last.time).toLocaleString('en-US'))+'. This removes what the import added, with the work orders it opened, and puts back what it changed. Anything used or corrected since stays, and the app names it.</p>')+
    form('switchUndo',hidden('id',last.id),'Undo this import');
}
const undoLink=()=>s.switches?.some(x=>!x.undone)?link('undo','Undo the last import'):'';
function imported() {
  tell({done:true,machines:s.assets.map(a=>({id:a.id,next:a.next})),parts:s.parts.map(b=>({id:b.id,qty:b.qty,cents:b.qty*b.price}))});
}
function records(...filters) {
  const keys=filters.filter(Boolean).map(x=>x.toUpperCase());
  const match=v=>!keys.length || v.some(x=>x && keys.includes(x.toUpperCase()));
  return suite.sales.filter(x=>match([x.id,x.reference,...x.documents.map(d=>d.id)])).map(x=>
    row(esc([x.id,x.reference,x.item,x.qty].filter(Boolean).join(' · ')),x.documents.map(d=>d.id+' '+d.status).join(' / '),tag(x.status))).join('')+
    suite.tasks.filter(t=>match(t.refs)).map(t=>row(esc('#'+t.id+' '+t.title),t.refs.join(', '),tag(t.state))).join('');
}
function safeLink(url) {
  try { const u=new URL(url);return u.origin===url && (u.protocol==='https:' || (u.hostname==='127.0.0.1' && u.protocol==='http:' && location.protocol==='http:')); }catch{return false;}
}
function hub() {
  return heading('Business apps',suite?.name||'Workflow',s.wf?'<button id="refresh">Refresh Workflow</button>':tag(s.demo?'Demo · sending off':'Workflow offline',true))+
    box('Handoffs',s.tickets.slice().reverse().map(t=>row(esc(t.body.title+' → '+apps[t.app]),t.body.detail,
      t.sent?tag('Task #'+t.sent+' · '+(suite?.tasks.find(x=>x.id===t.sent)?.state||'sent')):
      s.wf?form('send',hidden('request',t.body.request),'Send to Workflow'):tag('Draft'))).join(''))+
    '<div class="grid space">'+Object.entries(apps).map(([k,name])=>{
      const f=suite?.feeds[k],url=suite?.links[k];
      return '<div>'+box(name,row(tag(f?.state||'Unchecked',!!f?.stale),f?.stale?'Outdated report':f?.issue||'',
        safeLink(url)?`<a href="${esc(url)}" rel="noreferrer" target="_blank">Open ↗</a>`:'')+
        (f?'<small>'+esc(f.records??0)+' records</small>':''))+'</div>';
    }).join('')+'</div>'+(suite?'<div class="space">'+box('Order records and tasks',records())+'</div>':'');
}
function matchingOrders() {
  const query=$('#search').value.trim().toLowerCase();
  const status=$('#status').value;
  const matches=s.jobs.filter(j=>
    (status==='All'||(status==='Active'?!j.done:j.status===status)) &&
    [j.id,j.title,j.asset,assetName(j.asset),j.tech,j.ref,j.priority||'Normal',j.note]
      .some(x=>x?.toLowerCase().includes(query)));
  return jobs(matches)||'<small>No matching work orders.</small>';
}
document.oninput=e=>{
  if(['search','status'].includes(e.target.id)) $('#results').innerHTML=matchingOrders();
};
function maintenanceHistory() {
  return heading('Maintenance history','All time','<a class="button" href="/orders.csv" download>Export all orders · CSV</a>')+box('Cost and downtime by asset',s.assets.map(a=>{
    const list=s.jobs.filter(j=>j.asset===a.id);
    return row(link('asset/'+a.id,a.name),sum(list,j=>j.minutes)+' min down · '+list.length+' orders',usd(sum(list,cost)));
  }).join(''))+box('Completed work',jobs(s.jobs.filter(j=>j.done)))+box('Recent changes',s.events.slice(-60).reverse().map(e=>
    row(esc(e.actor+' · '+e.change.action),[e.day,e.change.job,e.change.asset,e.change.id,e.change.part,e.change.qty,e.change.ref,e.change.status].filter(Boolean).join(' · '))).join(''));
}
function people() {
  const button=(action,login,text)=>`<button data-person="${action}" data-login="${esc(login)}">${text}</button>`;
  const password=(key,label)=>field(key,label,'password','','minlength="14" maxlength="256" autocomplete="new-password"');
  return heading('People','Sign-in')+(s.owner?box('Who can sign in',s.people.map(p=>row(esc(p.login)+(p.login===s.actor?' (you)':''),
      p.active?p.owner?'Owner':'Member':'Turned off',p.login===s.actor?'':'<span>'+(p.active?
        button(p.owner?'member':'owner',p.login,p.owner?'Make member':'Make owner')+' '+button('off',p.login,'Turn off'):button('on',p.login,'Turn on'))+'</span>')).join(''))+
    fold('Add a person',form('people',hidden('action','add')+field('login','User name','text','','maxlength="36" autocomplete="off"')+password('password','First password (14 characters or more)'),'Add person'))+
    (s.people.length>1?fold('Set a new password for someone',form('people',hidden('action','reset')+
      pick('login','Person',s.people.filter(p=>p.login!==s.actor).map(p=>[p.login,p.login]))+password('password','New password (14 characters or more)'),'Set password')):'')+
    (s.oldSetting?'<p><small>These names came from the CMMS_USERS setting. Passwords are now stored safely with the records, so you can remove that setting.</small></p>':''):'')+
    box('Change your password',form('password',field('current','Current password','password','','autocomplete="current-password"')+password('password','New password (14 characters or more)'),'Change password'))+
    '<small>Everyone who signs in can see and change the plant’s records. Only owners can change who signs in.</small>';
}
function render() {
  const [page,id]=location.hash.slice(1).split('/');
  const tab=({asset:'assets',job:'orders',new:'orders'})[page]||page||'home';
  $('nav').innerHTML=Object.entries({home:'Overview',orders:'Work orders',assets:'Equipment',parts:'Parts',suite:'Business apps',history:'History',...(!s.demo && {people:'People'})})
    .map(([k,v])=>`<a class="${tab===k?'active':''}" href="#${k}">${v}</a>`).join('');
  $('#user').innerHTML=s.practice?'Practice copy · empty again when it stops':s.demo?'Sample plant · resets on exit':esc(s.actor)+' <button id="logout">Sign out</button>';
  const a=s.assets.find(x=>x.id===id),j=s.jobs.find(x=>x.id===id);
  switch(page) {
    case 'assets':main.innerHTML=assets();break;
    case 'asset':main.innerHTML=a?equipment(a):'Unknown asset';break;
    case 'job':main.innerHTML=j?order(j):'Unknown order';break;
    case 'orders':case 'new':
      main.innerHTML=heading('Work orders','Planning')+box('New order',s.assets.length?newJob():link('assets','Register equipment first'))+
        box('Find work orders',`<div class="grid"><label>Search<input id="search" type="search" placeholder="Order, equipment, technician or priority"></label>
          <label>Status<select id="status"><option>Active</option><option>All</option><option>Open</option><option>In progress</option><option>Waiting</option><option>Complete</option></select></label></div>
          <div id="results" aria-live="polite" class="space">${jobs(s.jobs.filter(j=>!j.done))||'No active orders.'}</div>`);break;
    case 'parts':main.innerHTML=inventory();break;
    case 'import':main.innerHTML=importing();break;
    case 'undo':main.innerHTML=undoing();break;
    case 'suite':main.innerHTML=hub();break;
    case 'history':main.innerHTML=maintenanceHistory();break;
    case 'people':main.innerHTML=s.demo?'':people();break;
    default:main.innerHTML=dashboard();
  }
}
function message(v='') {
  const el=$('[role=alert]');el.hidden=!v;el.textContent=v;
}
async function api(path,data) {
  const r=await fetch('/'+path,data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{});
  const result=await r.json();
  if(r.status===401) {
    window.suiteDrafts?.stop();
    s=suite=null;$('nav').textContent=$('#user').textContent='';
    main.innerHTML=result.setup?'<section class="login"><h2>Create the first account</h2><p>Nobody has an account yet. This one will be the owner, who can add everyone else under <b>People</b>.</p>'+
      form('setup',field('user','User name','text','','maxlength="36" autocomplete="username"')+field('password','Password (14 characters or more)','password','','minlength="14" maxlength="256" autocomplete="new-password"'),'Create account')+'</section>':
      '<section class="login"><h2>Plant sign in</h2>'+form('login',field('user','Username','text','','autocomplete="username"')+field('password','Password','password','','autocomplete="current-password"'),'Sign in')+'</section>';
    if(path==='state') return null;
  }
  if(!r.ok) throw Error(result.error);
  return result;
}
async function load() {
  s=await api('state');
  if(s) {
    render();
    if(!s.demo) window.suiteDrafts?.start(['Maintenance',s.actor,s.site],s.rev,render);
  }
}
document.onsubmit=async e=>{
  e.preventDefault();message();
  const f=e.target,action=f.dataset.action,p=Object.fromEntries(new FormData(f));
  for(const el of f.querySelectorAll('[type=number]')) p[el.name]=el.valueAsNumber;
  // People type dollars. Money is kept in whole cents.
  for(const [typed,kept] of [['laborUsd','labor'],['priceUsd','price']]) if(typed in p) {p[kept]=Math.round(p[typed]*100);delete p[typed];}
  if(action==='availability') p.down=p.down==='yes';
  if(action==='switchImport') Object.assign(p,given);
  if(action==='switchUndo') p.id=Number(p.id);
  if(action==='needs') p.courses=[...f.querySelectorAll('[name=courses]:checked')].map(x=>Number(x.value));
  const submit=e.submitter||f.querySelector('button');submit.disabled=true;
  try {
    if(action==='update' && p.status==='Complete' && !p.note.trim()) throw Error('Add repair notes to complete the order.');
    const account=['login','setup','password','people'].includes(action);
    if(account) await api(action,p);
    else if(action==='assist') {
      const out=$('#answer');out.textContent='Reviewing locally…';
      try {out.textContent=(await api('assist',p)).answer;} catch(err){out.textContent='';throw err;}
      return;
    } else {
      await api('change',{action,rev:s.rev,...p});
      window.suiteDrafts?.discard(f);
      if(action==='prepare') location.hash='suite';
      if(action==='send') suite=null;
      if(action==='job') location.hash='orders';
      if(/^switch/.test(action)) location.hash='assets';
    }
    await load();
    const saved=action==='job'?s?.jobs.findLast(j=>j.kind==='Repair'):action==='update'?s?.jobs.find(j=>j.id===p.job):null;
    const concerns=saved?unqualified(saved):[];
    const undone=action==='switchUndo'?s?.switches.findLast(x=>x.undone && x.id===p.id):null;
    if(action==='switchImport') imported();
    if(undone) tell({undone:true});
    if(!['login','setup'].includes(action)) message(action==='switchImport'?'Imported. Go back to the guide to compare the totals with your old system.':
      undone?'Import undone. '+count(undone.removed,'record')+' removed.'+(undone.kept.length?' Used or changed since, so kept: '+undone.kept.slice(0,10).join(', ')+(undone.kept.length>10?' and '+(undone.kept.length-10)+' more':'')+'.':''):
      action==='send'?'Task sent. Refresh Workflow for current status.':
      concerns.length?'Saved. Check training for '+saved.tech+': '+concerns.map(c=>c.name+' ('+c.text+')').join(', ')+'.':'Saved.');
  } catch(err){
    message(err.message);
    // Someone else saved something first, so show what an import would do now.
    if(/^switch/.test(action)) {await load().catch(()=>{});message(err.message);}
  }
  finally {submit.disabled=false;}
};
document.onclick=async e=>{
  try {
    if(e.target.id==='print') window.print();
    if(e.target.id==='totals') {imported();message('Go back to the guide to compare the totals with your old system.');}
    const change=e.target.dataset?.person;
    if(change && (change!=='off' || confirm('Stop '+e.target.dataset.login+' from signing in? Their past work stays.'))) {
      await api('people',{action:change,login:e.target.dataset.login});await load();message('Saved.');
    }
    if(e.target.id==='logout'){window.suiteDrafts?.stop();await api('logout',{});location.reload();}
    if(e.target.id==='refresh'){
      suite=null;render();message('Checking Workflow…');
      suite=await api('suite',{});message();render();
    }
  } catch(err){message(err.message);}
};
window.onhashchange=()=>{message();if(s)render();window.scrollTo(0,0);};
window.suiteEditor={busy:()=>!!$('form button:disabled')};
window.addEventListener?.('suite-reconnected',()=>{
  // Authentication is process-local. Reopen the draft only after sign-in.
  load().catch(err=>message(err.message));
});
load().catch(err=>message(err.message));
