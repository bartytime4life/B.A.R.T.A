import {stages,issueStates,severities,answerStates,kinds,channels,priorities,statuses,resolutions,silent,entryKinds,roles,allowed,caseNumber,money,localDay,shift,daysBetween} from './domain.js'
import {caseFacts,listFacts,helpful} from './facts.js'
import {openAssistant,isOpen} from './assistant.js'

const $=s=>document.querySelector(s)
const dialog=$('dialog'), main=$('main')
let data, extra={}, edited=false, timer, period=90, turn=0
let here=location.hash, back=false
let filter={status:'open',owner:'',q:''}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=day=>day?new Date(day+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—'
const at=time=>time?new Date(time).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—'
const plural=(n,one,many=one+'s')=>n+' '+(n===1?one:many)
const paths={
  today:'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  cases:'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  products:'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  answers:'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  customers:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 7M17 15q5 1 4 6',
  reports:'M4 20V10M10 20V4M16 20v-7M21 20H3',
  settings:'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6',
  clock:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2',
  person:'M12 4a4 4 0 1 1 0 8 4 4 0 1 1 0-8M5 21v-1a7 5 0 0 1 14 0v1',
  tell:'M4 10v4h4l7 4V6l-7 4zM18 9q3 3 0 6'
}
const pages={today:'Today',cases:'Cases',products:'Products',answers:'Answers',customers:'Customers',reports:'Reports',settings:'Settings'}
const icon=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const can=action=>allowed(data.user.role,action)
// A form button names its form and, after that, the record it is about.
const btn=(form,label,cls='outline',need=form.split(' ')[0])=>!need || can(need)?`<button type="button" class="${cls}" data-form="${esc(form)}">${label}</button>`:''
const go=(hash,label,cls='link')=>`<a class="${cls}" href="#${hash}">${label}</a>`
const askButton=what=>`<button type="button" class="outline" data-do="${what}">Ask AI</button>`
const num=html=>({html,num:true})
function table(heads,rows,empty='Nothing here yet.') {
  if(!rows.length) return `<p class="empty">${empty}</p>`
  return `<div class="scroll"><table><thead><tr>${heads.map(h=>`<th scope="col"${h.num?' class="num"':''}>${h.num?h.html:h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>'<tr>'+r.map((c,i)=>`<td data-label="${esc(heads[i].html??heads[i])}"${c?.num?' class="num"':''}>${c?.num?c.html:c}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`
}
const panel=(title,body,{note='',actions=''}={})=>`<section class="panel"><header><div><h2>${title}</h2>${note?`<small>${note}</small>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</header>${body}</section>`
const badge=(label,color)=>`<span class="badge s${color}">${label}</span>`
const statusBadge=c=>badge(statuses[c.status],{open:1,customer:2,parts:4,solved:3}[c.status])
const stageBadge=p=>badge(stages[p.stage],{planned:2,active:3,lastorders:1,support:4,ended:0}[p.stage])
const issueBadge=i=>badge(issueStates[i.status],{open:0,workaround:1,fixed:3,wontfix:4}[i.status])
const product=id=>data.products.find(p=>p.id===Number(id))
const customer=id=>data.customers.find(c=>c.id===Number(id))
const issue=id=>data.issues.find(i=>i.id===Number(id))
const late=c=>c.due && c.due<data.now
const active=()=>data.cases.filter(c=>c.status!=='solved')

/* Cases */
const next=c=>c.status==='solved'?'Solved '+fmt(localDay(new Date(c.solved))):c.due?(late(c)?'<b class="bad">Reply was due '+at(c.due)+'</b>':'Reply by '+at(c.due))
  :c.followup?(c.followup<=data.today?'<b class="bad">Follow up '+fmt(c.followup)+'</b>':'Follow up '+fmt(c.followup)):'No date set'
const flags=c=>(c.safety && !c.decision?' '+badge('Safety',0):'')+(c.priority==='urgent' && !c.safety || c.priority==='high'?' '+badge(priorities[c.priority],c.priority==='urgent'?0:1):'')
const caseRows=(list,hide)=>{
  const keep=(_,i)=>i!=={customer:1,product:2}[hide]
  return table(['Case','Customer','Product','Status','Next step','Owner'].filter(keep),list.map(c=>[
  `${go('case/'+c.id,esc(c.subject),'title')}<small>${caseNumber(c.id)} · ${kinds[c.kind]}${flags(c)}</small>`,esc(c.customerName),c.product?esc(c.productName):'—',statusBadge(c),next(c),c.owner?esc(c.owner):'<b>Nobody</b>'].filter(keep)),'No cases here.')
}
const urgency=c=>(c.safety && !c.decision?'0':late(c)?'1':c.due?'2':'3')+(c.due??c.followup??'9999')
const sorted=list=>list.toSorted((a,b)=>urgency(a)<urgency(b)?-1:1)

function today() {
  const open=active(), mine=open.filter(c=>c.owner===data.user.login)
  const overdue=open.filter(late), free=open.filter(c=>!c.owner), tell=data.cases.filter(c=>c.tell)
  const follow=open.filter(c=>!c.due && c.followup && c.followup<=data.today), safety=open.filter(c=>c.safety && !c.decision)
  const card=(color,label,n,hash,ico)=>`<a class="metric" href="#${hash}"><span class="s${color}">${icon(ico)}</span><span>${label}<strong>${n}</strong></span></a>`
  const back=open.filter(c=>data.arrived[c.id] && !safety.includes(c) && !late(c)), handled=c=>safety.includes(c) || back.includes(c)
  const line=(c,note,action)=>`<div class="line"><span>${go('case/'+c.id,esc(c.subject),'title')}<small>${caseNumber(c.id)} · ${esc(c.customerName)}${note?' · '+note:''}</small></span>${action??go('case/'+c.id,'Open','button outline')}</div>`
  const first=[]
  if(!data.settings.name) first.push(['Set up your business','Working hours and how fast you want to reply',btn('settings','Open settings')])
  // Only a second owner or a recovery code helps an owner who forgets the password.
  if(!data.demo && data.accounts && !data.recovery && data.accounts.filter(u=>u.active && u.role==='owner').length===1) first.push(['Make a recovery code','You are the only owner. Without a code, nobody can let you back in if you forget your password',btn('recovery','Make a code','outline','')])
  if(!data.products.length) first.push(['Add your first product','Or import a list',can('product')?go('products','Open products','button outline'):''])
  const soon=data.products.flatMap(p=>[
    p.stage==='planned' && p.launched && p.launched<=data.today && [p,'Its launch date has passed. Is it on sale?'],
    ['active','lastorders'].includes(p.stage) && p.lastsale && p.lastsale<shift(data.today,30) && [p,p.lastsale<data.today?'The last sale date has passed. Move it to “Support only”?':'Last sale '+fmt(p.lastsale)],
    p.stage!=='ended' && p.ends && p.ends<shift(data.today,60) && [p,(p.ends<data.today?'Support ended ':'Support ends ')+fmt(p.ends)+(p.open?' · '+plural(p.open,'open case'):'')]
  ].filter(Boolean))
  const stale=data.answers.filter(a=>a.status==='approved' && a.checked<shift(data.today,-365)), drafts=data.answers.filter(a=>a.status==='draft')
  const upkeep=[...soon.map(([p,note])=>[go('product/'+p.id,esc(p.name),'title'),note,go('product/'+p.id,'Open','button outline')]),
    ...(can('approve') && drafts.length?[[plural(drafts.length,'answer')+' waiting for approval','Only approved answers are suggested on cases',go('answers','Review','button outline')]]:[]),
    ...(stale.length?[[plural(stale.length,'answer')+' not checked for a year','They may be out of date',go('answers','Check','button outline')]]:[])]
  const lines=list=>list.map(([a,b,c])=>`<div class="line"><span>${a}<small>${b}</small></span>${c}</div>`).join('')
  const todo=[...safety.map(c=>line(c,'<b class="bad">Safety report</b> waiting for a manager’s review')),...sorted(overdue.filter(c=>!safety.includes(c))).map(c=>line(c,next(c))),...back.map(c=>line(c,'<b class="bad">Goods came back</b> '+fmt(data.arrived[c.id].arrived)+' · '+esc(data.arrived[c.id].id))),...follow.filter(c=>!handled(c)).map(c=>line(c,next(c)))]
  return head('Today',fmt(data.today),btn('case','New case','primary'))+(data.backup?.error?`<div class="box stop">${esc(data.backup.error)}</div>`:'')+
  `<section class="metrics">${card(0,'Late replies',overdue.length,'cases/late','clock')}${card(1,'Nobody has it',free.length,'cases/nobody','person')}${card(2,'Open cases',open.length,'cases/open','cases')}${card(3,'Customers to tell',tell.length,'today','tell')}</section>`+
  (first.length?panel('Get started',lines(first)):'')+
  panel('Do first',todo.join('') || '<p class="empty">No late replies, follow-ups or safety reports.</p>')+
  (tell.length?panel('Tell these customers it’s fixed',tell.map(c=>line(c,'Fix ready: '+esc(c.issueTitle),`<span class="actions">${go('case/'+c.id,'Open','button outline')}${can('told')?`<button type="button" class="outline" data-do="told ${c.id}">I told them</button>`:''}</span>`)).join(''),{note:'They had a problem that now has a fix'}):'')+
  panel('My open cases',caseRows(sorted(mine)),{actions:go('cases','All cases →')})+
  (free.length?panel('Nobody has these yet',caseRows(sorted(free))):'')+
  (upkeep.length?panel('Keep up to date',lines(upkeep)):'')
}
function cases() {
  const list=extra.cases ?? sorted(active()).filter(c=>(filter.status==='open' || filter.status==='late' && late(c) || c.status===filter.status) && (!filter.owner || (filter.owner==='-'?!c.owner:c.owner===filter.owner)))
  const pick=(name,options,value)=>`<select data-filter="${name}">${options.map(([v,l])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(l)}</option>`).join('')}</select>`
  return head('Cases',plural(active().length,'open case'),askButton('asklist')+(can('export')?`<button type="button" class="outline" data-do="export cases">Download</button>`:'')+btn('case','New case','primary'))+
  `<form class="filters" id="search" role="search"><label>Search all cases<input type="search" name="q" value="${esc(filter.q)}" maxlength="100" placeholder="Name, serial number, words or CS-1001"></label><button class="outline">Search</button>
  <label>Show${pick('status',[['open','All open cases'],['late','Late replies'],...Object.entries(statuses).filter(([k])=>k!=='open').map(([k,l])=>[k,l])],filter.status)}</label>
  <label>Owner${pick('owner',[['','Anyone'],['-','Nobody'],...data.team.map(t=>[t,t])],filter.owner)}</label></form>`+
  panel(filter.q?'Found':filter.status==='solved'?'Solved':'Cases',caseRows(list),{note:list.length===200?'The newest 200. Search to find older ones.':filter.q?'Everything that matches “'+esc(filter.q)+'”, solved or not':''})
}
const warranty=c=>{
  if(!c.unit) return c.serial?badge('Not registered',4):''
  if(!c.covered) return badge('No warranty date',4)
  const day=localDay(new Date(c.opened))
  return day<=c.covered?badge('Covered to '+fmt(c.covered),3):badge('Ended '+fmt(c.covered),0)
}
// Three days from now, moved to the next working day.
function followUp() {
  const {days,closed}=data.settings
  let day=shift(data.today,3)
  for(let n=0;n<30 && (closed.includes(day) || !days.includes(new Date(day+'T12:00').getDay()));n++) day=shift(day,1)
  return day
}
// What the other apps know about the goods behind a case.
const orderStates={draft:'Draft',confirmed:'To ship',fulfilled:'Shipped',cancelled:'Cancelled'}, shipStates={draft:'Being packed',packed:'Packed',shipped:'Shipped',delivered:'Delivered'}
function orderPanel(c) {
  const s=c.suite
  if(!s) return ''
  const goods=l=>`${esc(l.name)} × ${l.qty}${l.damaged?`, ${l.damaged} damaged`:''}`
  const register=(x,i)=>x.shipped && !c.unit?x.lines.map((l,n)=>data.products.some(p=>p.sku.toLowerCase()===l.sku.toLowerCase())?btn('unit '+i+'-'+n,'Register a '+esc(l.name),'link'):'').join(''):''
  const other=x=>x.customer && x.customer.toLowerCase()!==c.customerName.toLowerCase()?`<small><b class="bad">Sold to ${esc(x.customer)}</b></small>`:''
  const row=(title,state,body)=>`<div class="line"><span><b>${title}</b>${body}</span>${state}</div>`
  const rows=[...s.orders.map(o=>row(esc(o.number),badge(orderStates[o.status]??esc(o.status),{confirmed:1,fulfilled:3}[o.status]??4),`<small>${goods(o)}</small><small>Due ${fmt(o.due)}</small>${other(o)}`)),
    ...s.shipments.map((x,i)=>row(esc(x.id),badge(shipStates[x.status]??esc(x.status),{shipped:2,delivered:3}[x.status]??1),x.lines.map(l=>`<small>${goods(l)}</small>`).join('')+`<small>${[x.shipped?'Left '+fmt(x.shipped):'Not sent yet',esc(x.carrier),esc(x.tracking)].filter(Boolean).join(' · ')}</small>`+other(x)+register(x,i))),
    ...s.returns.map(x=>row(esc(x.id),badge('Came back',1),x.lines.map(l=>`<small>${goods(l)}</small>`).join('')+`<small>Arrived ${fmt(x.arrived)} · from ${esc(x.shipment)}</small>`))]
  if(rows.length) return panel('Order and delivery',rows.join(''),{note:'From Demand Desk and Shipping'})
  if(s.recent.length) return panel('Which order is it?',s.recent.map(o=>`<div class="line"><span><b>${esc(o.number)}</b><small>${goods(o)}</small><small>Due ${fmt(o.due)}</small></span>${can('edit')?`<button type="button" class="outline" data-do="order ${encodeURIComponent(o.number)}">This one</button>`:''}</div>`).join(''),{note:'Recent orders for '+esc(c.customerName)})
  return c.reference?panel('Order and delivery','<p class="empty">The other apps have nothing with this number.</p>'):''
}
function casePage() {
  const c=extra.case, p=product(c.product), k=customer(c.customer), known=issue(c.issue)
  const {issues,answers}=helpful(c,data)
  const ended=p?.ends && p.ends<localDay(new Date(c.opened))
  const otherOwner=c.unit && c.unitCustomer && c.unitCustomer!==c.customer
  const boxes=(c.safety?c.decision?`<div class="box info"><b>Safety review</b> by ${esc(c.decider)}, ${at(c.decided)}<p class="pre">${esc(c.decision)}</p>${btn('safety','Change')}</div>`
    :`<div class="box stop"><b>Safety report.</b> Someone was hurt or could have been. A manager has to review it before the case can be solved. In the US, a business that learns of a possible hazard in a consumer product may have to <a href="https://www.cpsc.gov/Business--Manufacturing/Recall-Guidance/Duty-to-Report-to-CPSC-Rights-and-Responsibilities-of-Businesses" target="_blank" rel="noopener noreferrer">report it within 24 hours</a>. ${btn('safety','Record the review')}</div>`:'')+
    (c.tell?`<div class="box info"><b>There is a fix for this now.</b> ${esc(known?.fix)} ${can('told')?`<button type="button" class="outline" data-do="told ${c.id}">I told them</button>`:''}</div>`:'')+
    (data.arrived[c.id]?`<div class="box info"><b>The goods came back</b> ${fmt(data.arrived[c.id].arrived)}. Shipping recorded them as ${esc(data.arrived[c.id].id)}.</div>`:'')+
    (ended?`<div class="box warn">Support for ${esc(p.name)} ended ${fmt(p.ends)}.${p.successor?' It was replaced by '+esc(product(p.successor)?.name)+'.':''}</div>`:'')+
    (otherOwner?`<div class="box warn">This serial number is registered to ${esc(customer(c.unitCustomer)?.name)}. Check who owns it before you promise anything.</div>`:'')
  const facts=[['Customer',k?go('customer/'+k.id,esc(k.name),'title'):esc(c.customerName)],...(k?.contact?[['Contact',esc(k.contact)]]:[]),...(k?.email?[['Email',`<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>`]]:[]),...(k?.phone?[['Phone',`<a href="tel:${esc(k.phone.replace(/[^\d+]/g,''))}">${esc(k.phone)}</a>`]]:[]),
    ['Product',p?go('product/'+p.id,esc(p.name),'title'):'Not set'],['Serial number',c.serial?esc(c.serial)+' '+warranty(c)+(!c.unit && p?btn('unit case','Register','link'):''):'Not set'],
    ['Type',kinds[c.kind]+' · '+channels[c.channel].toLowerCase()],['Priority',priorities[c.priority]],['Owner',c.owner?esc(c.owner):'Nobody'],...(c.reference?[['Order or return',esc(c.reference)]]:[]),['Opened',at(c.opened)],['Next step',next(c)],
    ...(c.resolution?[['Result',resolutions[c.resolution]]]:[]),...(c.cost?[['Cost',money(c.cost)]]:[])]
  const composer=can('entry')?`<form class="compose" data-action="entry"><fieldset class="seg"><legend class="sr">What are you adding?</legend>${[['reply','Reply'],['customer','Customer said'],['note','Private note']].map(([v,l])=>`<label><input type="radio" name="kind" value="${v}"${v===(c.status==='solved'?'customer':'reply')?' checked':''}${v==='reply' && c.status==='solved'?' disabled':''}><span>${l}</span></label>`).join('')}</fieldset>
    <input type="hidden" name="id" value="${c.id}"><input type="hidden" name="rev" value="${c.rev}"><input type="hidden" name="answer">
    <label><span class="sr">Text</span><textarea name="body" rows="6" maxlength="10000" required placeholder="Write here"></textarea></label>
    <div class="two" data-reply><label>Then the case waits for<select name="status"><option value="customer">The customer</option><option value="parts">Parts or a supplier</option><option value="open">Us, there is more to do</option></select></label>
    <label>Follow up on<input type="date" name="followup" min="${data.today}" value="${followUp()}"></label></div>
    <p role="alert"></p><div class="actions"><button class="primary">Save</button><span data-reply class="actions"><button type="button" class="outline" data-do="copy">Copy text</button>${k?.email?'<button type="button" class="outline" data-do="email">Open in email</button>':''}</span></div>
    <small data-reply>Saving keeps the reply on the case. It doesn’t send anything, so send it from your email or say it on the phone.</small></form>`:''
  const help=(issues.length?`<h3>${known?'Known issue':'Could be a known issue'}</h3>`+issues.map(i=>`<details${known?' open':''}><summary>${esc(i.title)}</summary><p>${issueBadge(i)} ${badge(severities[i.severity],i.severity==='safety'?0:4)}</p><p class="pre">${esc(i.symptom)}</p>${i.affected?`<p><b>Affected:</b> ${esc(i.affected)}</p>`:''}${i.fix?`<p class="pre"><b>Fix:</b> ${esc(i.fix)}</p>`:i.workaround?`<p class="pre"><b>Workaround:</b> ${esc(i.workaround)}</p>`:''}
      <div class="actions">${known?'':can('edit')?`<button type="button" class="outline" data-do="link ${i.id}">This is it</button>`:''}${(i.fix||i.workaround) && can('entry') && c.status!=='solved'?`<button type="button" class="outline" data-do="useissue ${i.id}">Put in reply</button>`:''}</div></details>`).join(''):'')+
    (answers.length?'<h3>Answers that may fit</h3>'+answers.map(a=>`<details><summary>${esc(a.title)}</summary><p class="pre">${esc(a.body)}</p>${can('entry') && c.status!=='solved'?`<button type="button" class="outline" data-do="use ${a.id}">Put in reply</button>`:''}</details>`).join(''):'')
  return head(esc(c.subject),statusBadge(c)+flags(c),askButton('askcase')+btn('edit','Edit')+(data.workflow && can('remind') && c.status!=='solved'?`<button type="button" class="outline" data-do="remind ${c.id}">Put in Workflow</button>`:'')+(c.status==='solved'?btn('reopen','Reopen'):btn('solve','Solve','primary')),caseNumber(c.id))+boxes+
  `<div class="split"><div>${panel('What happened',`<ol class="talk">${c.entries.map(e=>`<li class="${e.kind}"><div><b>${entryKinds[e.kind]}</b><small>${e.kind==='customer'?'written down by ':''}${esc(e.actor)} · ${at(e.at)}</small></div><p class="pre">${esc(e.body)}</p></li>`).join('')}</ol>${composer}`)}</div>
  <div>${panel('Details',`<dl class="facts">${facts.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`)}${orderPanel(c)}${help?panel('What could help',`<div class="inside">${help}</div>`):''}</div></div>`
}

// Records the other apps have and this one doesn't yet.
const bringNames={products:'product',customers:'customer'}
function bringPanel(t) {
  return data.suite?.fresh?.[t]?panel('New in your other apps',`<div class="line"><span><b>${plural(data.suite.fresh[t],bringNames[t])}</b><small>${{products:'Sold or shipped, but not in your product list',customers:'In Ledger, but not here'}[t]}</small></span><button type="button" class="outline" data-do="bring ${t}">Choose</button></div>`):''
}

/* Products and answers */
function products() {
  const actions=(can('import')?`<button type="button" class="outline" data-form="import">Import</button><button type="button" class="outline" data-do="export products">Download</button>`:'')+btn('line','Add line')+(data.lines.length?btn('product','Add product','primary'):'')
  const rows=line=>data.products.filter(p=>p.line===line.id).map(p=>[`${go('product/'+p.id,esc(p.name),'title')}<small>${esc(p.sku)}</small>`,stageBadge(p),p.warranty?plural(p.warranty,'month'):'None',num(p.units),num(p.open),num(p.recent),num(data.issues.filter(i=>i.product===p.id && ['open','workaround'].includes(i.status)).length)])
  const serious=data.issues.filter(i=>['open','workaround'].includes(i.status)).sort((a,b)=>b.recent-a.recent)
  return head('Products',plural(data.products.length,'product')+' in '+plural(data.lines.length,'line'),actions)+bringPanel('products')+
  (data.lines.map(l=>panel(esc(l.name),table(['Product','Stage','Warranty',num('Registered'),num('Open cases'),num('Cases in 90 days'),num('Known issues')],rows(l),'No products in this line yet.'),{actions:btn('line '+l.id,'Rename','link')})).join('') || panel('Start with a product line','<p class="empty">A line is a family of products, such as “Racks” or “Trailers”. Add one, then add its products.</p>'))+
  (serious.length?panel('Known issues without a fix',serious.map(i=>`<div class="line"><span>${go('product/'+i.product,esc(i.title),'title')}<small>${esc(product(i.product).name)} · ${plural(i.cases,'case')}, ${i.recent} in 90 days</small></span>${issueBadge(i)}</div>`).join('')):'')
}
function productPage() {
  const p=product(extra.id), line=data.lines.find(l=>l.id===p.line), issues=data.issues.filter(i=>i.product===p.id), answers=data.answers.filter(a=>a.product===p.id)
  const facts=[['Product line',esc(line.name)],['Warranty',p.warranty?plural(p.warranty,'month')+' from the sale date':'None'],['Launched',fmt(p.launched)],['Last sale',fmt(p.lastsale)],['Support ends',fmt(p.ends)],...(p.successor?[['Replaced by',go('product/'+p.successor,esc(product(p.successor).name),'title')]]:[]),...(p.guide?[['Guide',`<a href="${esc(p.guide)}" target="_blank" rel="noopener noreferrer">Open guide</a>`]]:[])]
  return head(esc(p.name),stageBadge(p),btn('product '+p.id,'Edit')+btn('issue','Add known issue','primary'),esc(p.sku))+
  `<section class="metrics">${[['Registered',p.units],['Open cases',p.open],['Cases in 90 days',p.recent],['Known issues',issues.length]].map(([a,b])=>`<div class="metric"><span>${a}<strong>${b}</strong></span></div>`).join('')}</section>
  <div class="split"><div>${panel('Known issues',issues.map(i=>`<details class="item"><summary><span>${esc(i.title)}<small>${plural(i.cases,'case')} · ${severities[i.severity]}</small></span>${issueBadge(i)}</summary><p class="pre">${esc(i.symptom)}</p>${[['Affected',i.affected],['Workaround',i.workaround],['Fix',i.fix]].filter(x=>x[1]).map(([a,b])=>`<p class="pre"><b>${a}:</b> ${esc(b)}</p>`).join('')}${btn('issue '+i.id,'Edit')}</details>`).join('') || '<p class="empty">None. When the same problem comes in twice, write it down here.</p>')}
  ${panel('Cases',caseRows(extra.cases,'product'))}</div><div>${panel('Details',`<dl class="facts">${facts.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>${p.notes?`<p class="inside pre">${esc(p.notes)}</p>`:''}`)}
  ${answers.length?panel('Answers',answers.map(a=>`<details class="item"><summary>${esc(a.title)}</summary><p class="pre">${esc(a.body)}</p></details>`).join('')):''}</div></div>`+
  panel('Serial numbers',unitRows(extra.units,'customer'),{note:p.units>200?'The newest 200':'',actions:(can('export')?`<button type="button" class="outline" data-do="export owners ${p.id}">Download owner list</button>`:'')+btn('unit','Register')})
}
const unitRows=(list,who)=>table(['Serial number',who==='customer'?'Customer':'Product','Sold','Covered to','Order',''],list.map(u=>[esc(u.serial),who==='customer'?u.customer?go('customer/'+u.customer,esc(u.customerName),'title'):'—':go('product/'+u.product,esc(u.productName),'title'),fmt(u.sold),!u.covered?'—':u.covered<data.today?badge('Ended '+fmt(u.covered),4):fmt(u.covered),esc(u.reference)||'—',btn('unit '+u.id,'Edit')]),'No serial numbers registered.')
function answersPage() {
  const list=data.answers.toSorted((a,b)=>(a.status==='draft'?0:1)-(b.status==='draft'?0:1) || b.uses-a.uses)
  return head('Answers','Write a good answer once and use it again',btn('answer','Add answer','primary'))+
  panel(plural(list.length,'answer'),list.map(a=>`<details class="item"><summary><span>${esc(a.title)}<small>${a.product?esc(product(a.product).name):'All products'} · used ${plural(a.uses,'time')}${a.checked?' · checked '+fmt(a.checked)+' by '+esc(a.checker):' · written by '+esc(a.author)}</small></span>${a.status==='approved' && a.checked<shift(data.today,-365)?badge('Check again',1):badge(answerStates[a.status],a.status==='draft'?1:3)}</summary><p class="pre">${esc(a.body)}</p>
    <div class="actions">${btn('answer '+a.id,'Edit')}${can('approve')?`<button type="button" class="outline" data-do="approve ${a.id}">${a.status==='draft'?'Approve':'Still right'}</button>`:''}</div></details>`).join('') || '<p class="empty">No answers yet. Start with the question you get most.</p>')
}

/* Customers, reports, settings */
function customers() {
  return head('Customers',plural(data.customers.length,'customer'),(can('export')?`<button type="button" class="outline" data-do="export customers">Download</button>`:'')+btn('customer','Add customer','primary'))+
  `<div class="filters"><label>Find a customer<input type="search" data-find placeholder="Name, contact, email or phone"></label></div>`+bringPanel('customers')+
  panel('Customers',table(['Name','Contact','Email','Phone'],data.customers.map(c=>[go('customer/'+c.id,esc(c.name),'title'),esc(c.contact)||'—',esc(c.email)||'—',esc(c.phone)||'—']),'No customers yet. A new case adds its customer by itself.'))
}
function customerPage() {
  const c=customer(extra.id)
  return head(esc(c.name),[c.contact,c.email,c.phone].filter(Boolean).map(esc).join(' · '),btn('customer '+c.id,'Edit')+btn('case for','New case','primary'))+(c.notes?`<div class="box info pre">${esc(c.notes)}</div>`:'')+
  panel('Cases',caseRows(extra.cases,'customer'))+panel('Products they have',unitRows(extra.units,'product'),{actions:btn('unit','Register')})+
  (can('erase')?panel('Erase this customer','<p class="inside">Removes the name, contact details, order numbers and everything written on their cases. The number of cases, products and dates stay for the reports.</p>',{actions:btn('erase','Erase','outline bad')}):'')
}
function reports() {
  const r=extra.report, pct=r.judged?Math.round(100*r.onTime/r.judged)+'%':'—', top=Math.max(1,...r.kinds.map(k=>k.cases),...r.resolutions.map(k=>k.cases))
  const bars=(list,labels)=>list.length?`<div class="bars">${list.map(x=>`<div><span>${labels[x.id]}</span><progress max="${top}" value="${x.cases}" aria-label="${labels[x.id]}"></progress><b>${x.cases}</b></div>`).join('')}</div>`:'<p class="empty">Nothing in this period.</p>'
  return head('Reports',fmt(r.start)+' to '+fmt(data.today),`<label class="inline">Period<select data-period>${[30,90,365].map(d=>`<option value="${d}"${d===r.days?' selected':''}>${d===365?'A year':d+' days'}</option>`).join('')}</select></label>`)+
  `<section class="metrics">${[['Cases opened',r.opened,''],['First reply on time',pct,r.judged?r.onTime+' of '+r.judged:''],['Usual time to solve',r.solveDays===null?'—':r.solveDays<1?'Under a day':plural(Math.round(r.solveDays),'day'),plural(r.solved,'case')+' solved'],['Cost of these cases',money(r.cost),'']].map(([a,b,c])=>`<div class="metric"><span>${a}<strong>${b}</strong>${c?`<small>${c}</small>`:''}</span></div>`).join('')}</section>`+
  panel('Which products need the most help',table(['Product',num('Cases'),num('Registered'),num('Cases per 100 registered'),num('Warranty claims'),num('Cost')],r.products.map(p=>[go('product/'+p.id,esc(p.name),'title'),num(p.cases),num(p.units),num(p.units>=20?(100*p.cases/p.units).toFixed(1):'Too few'),num(p.claims),num(money(p.cost))]),'No cases with a product in this period.'),{note:'The rate shows once 20 serial numbers are registered, because a rate from fewer says little'})+
  panel('Known issues behind the most cases',table(['Known issue',num('Cases'),num('Cost')],r.issues.map(i=>[go('product/'+issue(i.id).product,esc(i.name),'title'),num(i.cases),num(money(i.cost))]),'No cases are linked to a known issue in this period.'))+
  `<div class="half">${panel('What cases are about',bars(r.kinds,kinds))}${panel('How they ended',bars(r.resolutions,resolutions))}</div>`
}
function settings() {
  const s=data.settings, day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], b=data.backup
  return head('Settings','')+panel('Your business',`<dl class="facts"><dt>Name</dt><dd>${esc(s.name)||'Not set'}</dd><dt>Open</dt><dd>${s.days.map(d=>day[d]).join(', ')}, ${s.opens} to ${s.closes}</dd><dt>First reply within</dt><dd>${Object.entries(priorities).map(([k,l])=>l+' '+plural(s.targets[k],'working hour')).join('<br>')}</dd><dt>Closed days</dt><dd>${s.closed.map(fmt).join('<br>')||'None'}</dd></dl>`,{actions:btn('settings','Edit')})+
  (data.demo?'':panel('Your account',`<div class="line"><span>${esc(data.user.login)}<small>${roles[data.user.role]}</small></span><span class="actions">${btn('password','Change password','outline','')}${data.user.role==='owner'?btn('recovery',data.recovery?'New recovery code':'Make a recovery code','outline',''):''}<button type="button" class="outline" data-do="logout">Sign out</button></span></div>${data.user.role==='owner'?`<p class="inside">${data.recovery?'Recovery code made '+fmt(data.recovery.slice(0,10)):'No recovery code yet. It lets you back in if you forget your password'}.</p>`:''}`))+
  (data.accounts?.length?panel('Team',table(['Username','Can do',''],data.accounts.map(u=>[esc(u.login)+(u.active?'':' '+badge('Off',4)),`${u.role[0].toUpperCase()+u.role.slice(1)}<small>${roles[u.role]}</small>`,u.login===data.user.login?'You':`<button type="button" class="outline" data-do="toggle ${esc(u.login)} ${u.active?'off':'on'}">Turn ${u.active?'off':'on'}</button>`])),{actions:btn('invite','Add person')}):'')+
  (b?panel('Daily backup',`<p class="inside">${b.error?`<b class="bad">${esc(b.error)}</b>`:b.latest?'Last copy: '+fmt(b.latest)+'.':'The first copy is being made.'} Kept for 14 days in ${esc(b.folder)}. That is on the same disk, so copy it somewhere else too.</p>`):'')+
  (data.suite?panel('Shared records',Object.entries(data.suite.feeds).map(([app,f])=>`<div class="line"><span><b>${{desk:'Production Demand Desk',shipping:'Shipping & Receiving',ledger:'Ledger',purchasing:'Purchasing Manager'}[app].replace('&','&amp;')}</b><small>${f.state==='connected'?'Reading what it shares':f.state==='missing'?'It hasn’t shared anything yet':esc(f.issue)+' Nothing from it is shown until that is fixed.'}</small></span>${badge(...{connected:['Connected',3],missing:['Nothing yet',4],invalid:['Problem',0]}[f.state])}</div>`).join(''),{note:'Read from the shared folder of '+esc(data.suite.name)}):'')+
  panel('Other apps',extra.apps.map(a=>`<div class="line"><span><a class="title" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name)}</a><small>${esc(a.app==='workflow' && !data.workflow?'Not connected, so cases can’t be sent there yet':a.about)}</small></span>${a.running===null?'':a.running?badge('Running',3):badge('Closed',4)}</div>`).join('') || '<p class="empty">Their addresses are not set.</p>')+
  (extra.activity?panel('History',table(['When','Who','What'],extra.activity.map(a=>[at(a.at),esc(a.actor),esc(a.detail)])),{note:'The latest 200 changes'}):'')
}
const head=(title,note,actions='',eyebrow=esc(data.settings.name))=>`<header class="top"><div>${eyebrow?`<p class="eyebrow">${eyebrow}</p>`:''}<h1>${title}</h1>${note?`<p class="sub">${note}</p>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</header>`

/* Forms */
const field=(label,name,value='',{type='text',required=false,max=120,hint='',...more}={})=>`<label>${label}${hint?`<small>${hint}</small>`:''}${type==='area'?`<textarea name="${name}" rows="${more.rows??3}" maxlength="${max}"${required?' required':''}>${esc(value)}</textarea>`
  :`<input name="${name}" type="${type}" value="${esc(value)}"${type==='text'||type==='password'?` maxlength="${max}"`:''}${required?' required':''}${Object.entries(more).map(([k,v])=>` ${k}="${esc(v)}"`).join('')}>`}</label>`
const pick=(label,name,options,value,{blank,required}={})=>`<label>${label}<select name="${name}"${required?' required':''}>${blank!==undefined?`<option value="">${blank}</option>`:''}${options.map(([v,l])=>`<option value="${esc(v)}"${String(v)===String(value??'')?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`
const productList=()=>data.products.map(p=>[p.id,p.name+' ('+p.sku+')'])
const people=()=>`<datalist id="people">${data.customers.map(c=>`<option value="${esc(c.name)}">${esc([c.contact,c.phone].filter(Boolean).join(' · '))}</option>`).join('')}</datalist>`
const two=(...f)=>`<div class="two">${f.join('')}</div>`
const safetyBox='<label class="check"><input type="checkbox" name="safety"><span>Someone was hurt, or could have been<small>Makes it urgent and asks a manager to review it</small></span></label>'
const forms={
  case(kind) {
    const known=kind==='for'?customer(extra.id):null
    return ['New case',people()+field('Customer','customer',known?.name,{required:true,list:'people',autocomplete:'off',hint:'Pick one, or type a new name'})+two(field('Email','email',known?.email,{type:'email'}),field('Phone','phone',known?.phone,{type:'tel'}))+
      two(pick('Product','product',productList(),'',{blank:'Not sure'}),field('Serial number','serial','',{max:80}))+field('Subject','subject','',{required:true,max:160})+field('What did they say?','body','',{type:'area',required:true,max:10000,rows:5})+
      two(pick('Type','kind',Object.entries(kinds),'question'),pick('They reached us by','channel',Object.entries(channels),'email'))+two(pick('Priority','priority',Object.entries(priorities),'normal'),pick('Owner','owner',data.team.map(t=>[t,t]),data.user.login,{blank:'Nobody yet'}))+field('Order or return number','reference','',{max:80})+safetyBox,'Open case']
  },
  edit() {
    const c=extra.case, owners=[...new Set([...data.team,...(c.owner?[c.owner]:[])])]
    return ['Edit '+caseNumber(c.id),hidden(c)+field('Subject','subject',c.subject,{required:true,max:160})+two(pick('Product','product',productList(),c.product,{blank:'Not sure'}),field('Serial number','serial',c.serial,{max:80}))+
      pick('Known issue','issue',data.issues.map(i=>[i.id,product(i.product).name+': '+i.title]),c.issue,{blank:'None'})+two(pick('Type','kind',Object.entries(kinds),c.kind),pick('Priority','priority',Object.entries(priorities),c.priority))+
      two(pick('Owner','owner',owners.map(t=>[t,t]),c.owner,{blank:'Nobody'}),field('Follow up on','followup',c.followup,{type:'date'}))+field('Order or return number','reference',c.reference,{max:80})+(c.safety?'':safetyBox),'Save']
  },
  solve() {
    const c=extra.case
    return ['Solve '+caseNumber(c.id),hidden(c)+pick('How did it end?','resolution',Object.entries(resolutions),'answered')+field('<span data-told>What did you tell the customer?</span>','body','',{type:'area',required:true,max:10000,rows:5})+field('What did it cost us?','cost','',{inputmode:'decimal',placeholder:'0.00',hint:'Parts, shipping and refunds, in dollars'}),'Solve case']
  },
  reopen:()=>['Reopen '+caseNumber(extra.case.id),hidden(extra.case)+field('Why?','reason','',{required:true,max:500}),'Reopen'],
  safety:()=>['Safety review',hidden(extra.case)+'<p>Write what you found out, whether others could be at risk, whether you are reporting it, and why. This app doesn’t report anything for you.</p>'+field('Your decision','decision',extra.case.decision??'',{type:'area',required:true,max:4000,rows:6}),'Save review'],
  line(id) { const l=data.lines.find(l=>l.id===Number(id)); return [l?'Rename product line':'Add product line',hidden(l)+field('Name','name',l?.name,{required:true,max:80}),'Save'] },
  product(id) {
    const p=product(id)
    return [p?'Edit product':'Add product',hidden(p)+two(field('Name','name',p?.name,{required:true}),field('Product number (SKU)','sku',p?.sku,{required:true,max:60}))+two(pick('Product line','line',data.lines.map(l=>[l.id,l.name]),p?.line),pick('Stage','stage',Object.entries(stages),p?.stage??'active'))+
      two(field('Warranty in months','warranty',p?.warranty??12,{type:'number',min:0,max:600,hint:'Used for new serial numbers'}),pick('Replaced by','successor',data.products.filter(x=>x.id!==p?.id).map(x=>[x.id,x.name]),p?.successor,{blank:'Nothing yet'}))+
      `<div class="three">${field('Launched','launched',p?.launched,{type:'date'})}${field('Last sale','lastsale',p?.lastsale,{type:'date'})}${field('Support ends','ends',p?.ends,{type:'date'})}</div>`+field('Web address of the guide','guide',p?.guide,{type:'url',placeholder:'https://'})+field('Notes for the team','notes',p?.notes,{type:'area',max:4000}),'Save']
  },
  issue(id) {
    const i=issue(id)
    return [i?'Edit known issue':'Add known issue',hidden(i)+(i?'':`<input type="hidden" name="product" value="${extra.id}">`)+field('Short title','title',i?.title,{required:true})+field('What does the customer see?','symptom',i?.symptom,{type:'area',required:true,max:2000})+field('What is affected?','affected',i?.affected,{max:500,hint:'Serial numbers, versions or dates'})+
      two(pick('How serious?','severity',Object.entries(severities),i?.severity??'minor'),pick('Where does it stand?','status',Object.entries(issueStates),i?.status??'open'))+field('Workaround','workaround',i?.workaround,{type:'area',max:4000})+field('Fix','fix',i?.fix,{type:'area',max:4000,hint:'When you choose “Fixed”, everyone who had it goes on the list of customers to tell'}),'Save']
  },
  answer(id) {
    const a=data.answers.find(a=>a.id===Number(id))
    return [a?'Edit answer':'Add answer',hidden(a)+field('Question','title',a?.title,{required:true})+field('Answer','body',a?.body,{type:'area',required:true,max:8000,rows:8,hint:'Write it the way you would say it to a customer'})+pick('Product','product',productList(),a?.product,{blank:'All products'})+(a?.status==='approved'?'<p class="note">A changed answer needs approval again.</p>':''),'Save draft']
  },
  customer(id) {
    const c=customer(id)
    return [c?'Edit customer':'Add customer',hidden(c)+field('Name','name',c?.name,{required:true,hint:'A person or a business'})+field('Contact person','contact',c?.contact)+two(field('Email','email',c?.email,{type:'email'}),field('Phone','phone',c?.phone,{type:'tel'}))+field('Notes','notes',c?.notes,{type:'area',max:2000}),'Save']
  },
  unit(id) {
    // “0-1” is the second item of the first shipment behind the open case.
    const [,ship,item]=/^(\d+)-(\d+)$/.exec(id) ?? [], from=ship && extra.case.suite.shipments[ship], sku=from?.lines[item].sku.toLowerCase()
    const u=from?null:extra.units?.find(u=>u.id===Number(id)), c=from || id==='case'?extra.case:null, on=location.hash.split('/')[0]
    return [u?'Edit serial number':'Register a serial number',people()+hidden(u)+two(pick('Product','product',productList(),u?.product??(sku && data.products.find(p=>p.sku.toLowerCase()===sku)?.id)??c?.product??(on==='#product'?extra.id:''),{required:true,blank:'Choose'}),field('Serial number','serial',u?.serial??c?.serial,{required:true,max:80}))+
      field('Customer','customer',u?.customerName??c?.customerName??(on==='#customer'?customer(extra.id).name:''),{list:'people',autocomplete:'off'})+two(field('Sold on','sold',u?.sold??from?.shipped,{type:'date'}),field('Order number','reference',u?.reference??(from && (extra.case.reference || from.id)),{max:80}))+field('Covered to','covered',u?.covered,{type:'date',hint:'Leave empty to work it out from the sale date and the product’s warranty'}),'Save']
  },
  bring(type) {
    const {total,list}=extra.offer[type], label={products:r=>[r.name,r.sku],customers:r=>[r.name,r.key]}[type]
    return ['Add '+type,`<input type="hidden" name="type" value="${type}">`+
      (type==='products'?two(data.lines.length?pick('Product line','line',data.lines.map(l=>[l.id,l.name]),data.lines[0].id):field('New product line','newline','',{required:true,max:80}),field('Warranty in months','warranty',12,{type:'number',min:0,max:600})):'')+
      `<div class="picks">${list.map(r=>{ const [a,b]=label(r); return `<label class="check"><input type="checkbox" name="pick ${esc(r.key)}"${type==='products'?'':' checked'}><span>${esc(a)}<small>${esc(b)}</small></span></label>` }).join('')}</div>`+(total>list.length?`<p>These are the first ${list.length} of ${total}.</p>`:''),'Add the ticked ones']
  },
  erase:()=>['Erase '+esc(customer(extra.id).name),`<input type="hidden" name="id" value="${extra.id}"><p>This can’t be undone. Daily backups still hold the record for up to 14 days.</p>`+field('Type the customer’s name to confirm','confirm','',{required:true,autocomplete:'off'}),'Erase for good'],
  import:()=>['Import from a CSV file',pick('What is in the file?','type',[['products','Products'],['customers','Customers'],['serial numbers','Serial numbers']],'products')+'<p class="note" data-columns></p><label>File<input type="file" accept=".csv,text/csv" data-into="csv"></label>'+field('Or paste it here','csv','',{type:'area',required:true,max:1900000,rows:6}),'Import'],
  settings() {
    const s=data.settings
    return ['Business settings',`<input type="hidden" name="rev" value="${s.rev}">`+field('Business name','name',s.name,{required:true})+field('Signature for replies','signature',s.signature,{type:'area',max:500})+two(field('Opens','opens',s.opens,{type:'time',required:true}),field('Closes','closes',s.closes,{type:'time',required:true}))+
      `<fieldset class="days"><legend>Working days</legend>${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d,i)=>`<label class="check"><input type="checkbox" name="day${i}"${s.days.includes(i)?' checked':''}>${d}</label>`).join('')}</fieldset>`+
      `<fieldset><legend>First reply within this many working hours</legend><div class="four">${Object.entries(priorities).map(([k,l])=>field(l,k,s.targets[k],{type:'number',min:1,max:400,required:true})).join('')}</div></fieldset>`+field('Closed days','closed',s.closed.join('\n'),{type:'area',max:2000,hint:'Holidays, one date on each line, like 2027-07-05'}),'Save']
  },
  invite:()=>['Add person',field('Username','login','',{required:true,max:48,autocomplete:'off'})+field('First password','password','',{type:'password',required:true,max:256,minlength:12,autocomplete:'new-password',hint:'At least 12 characters. Ask them to change it'})+pick('Role','role',Object.entries(roles).map(([k,l])=>[k,k[0].toUpperCase()+k.slice(1)+': '+l]),'agent'),'Add person'],
  recovery:()=>['Recovery code',`<p>This code lets you choose a new password if you forget yours. ${data.recovery?'The new one replaces the code from '+fmt(data.recovery.slice(0,10))+'.':''}</p>`+field('Your password','current','',{type:'password',required:true,max:256,autocomplete:'current-password'}),'Make a code'],
  password:()=>['Change password',field('Current password','current','',{type:'password',required:true,max:256,autocomplete:'current-password'})+field('New password','password','',{type:'password',required:true,max:256,minlength:12,autocomplete:'new-password',hint:'At least 12 characters'}),'Change password']
}
const hidden=r=>r?`<input type="hidden" name="id" value="${r.id}"><input type="hidden" name="rev" value="${r.rev}">`:''
const importColumns={products:['line, sku, name','stage, launched, lastsale, ends, warranty, guide, notes'],customers:['name','contact, email, phone, notes'],'serial numbers':['sku, serial','customer, sold, covered, reference']}
function openForm(spec) {
  const [name,id]=spec.split(' '), [title,body,submit]=forms[name](id)
  dialog.innerHTML=`<form data-action="${name}"><header><h2 id="dialog-title">${title}</h2><button type="button" class="link" data-do="close">Close</button></header>${body}<p role="alert"></p><button class="primary">${submit}</button></form>`
  hints()
  dialog.showModal()
}
function hints() {
  const type=dialog.querySelector('[name=type]'), note=dialog.querySelector('[data-columns]')
  if(note) { const [must,may]=importColumns[type.value]; note.textContent='The first row names the columns. Needed: '+must+'. Optional: '+may+'. Dates look like 2026-12-31. If one line is wrong, nothing is imported.' }
  const told=dialog.querySelector('[data-told]')
  if(told) told.textContent=silent.includes(dialog.querySelector('[name=resolution]').value)?'Add a short note for the team':'What did you tell the customer?'
  const compose=main.querySelector('.compose')
  if(compose) { const reply=compose.elements.kind.value==='reply'; compose.querySelectorAll('[data-reply]').forEach(e=>{ e.hidden=!reply }) }
}

/* Moving around */
const screens={today,cases,case:casePage,products,product:productPage,answers:answersPage,customers,customer:customerPage,reports,settings}
const parent={case:'cases',product:'products',customer:'customers'}
async function get(path) {
  const res=await fetch(path), body=await res.json().catch(()=>({error:'Product Support is not answering. Is its window still open?'}))
  if(res.status===401) { data={user:null}; signin(); throw Error('Sign in again.') }
  if(!res.ok) throw Error(body.error)
  return body
}
async function show({top=false}={}) {
  const mine=++turn
  // The cards on Today open the case list already filtered.
  const preset={late:{status:'late',owner:''},nobody:{status:'open',owner:'-'},open:{status:'open',owner:''}}[location.hash.match(/^#cases\/(\w+)$/)?.[1]]
  if(preset) { filter={...preset,q:''}; history.replaceState(null,'','#cases'); here='#cases' }
  if(!data.user) return signin()
  let [page,id]=location.hash.slice(1).split('/')
  if(!Object.hasOwn(screens,page)) page='today'
  let loaded={id:Number(id)}
  try {
    if(page==='case') loaded.case=await get('/api/case?id='+encodeURIComponent(id))
    if(page==='cases' && (filter.q || filter.status==='solved')) loaded.cases=await get('/api/cases?'+new URLSearchParams(filter.q?{q:filter.q}:{solved:1}))
    if(page==='cases' && !filter.q && filter.owner && loaded.cases) loaded.cases=loaded.cases.filter(c=>filter.owner==='-'?!c.owner:c.owner===filter.owner)
    if(page==='product' || page==='customer') {
      if(!(page==='product'?product:customer)(id)) throw Error('There is no such '+page+'.')
      ;[loaded.cases,loaded.units]=await Promise.all([get('/api/cases?'+page+'='+id),get('/api/units?'+page+'='+id)])
    }
    if(page==='reports') loaded.report=await get('/api/report?days='+period)
    if(page==='settings') [loaded.apps,loaded.activity]=await Promise.all([get('/api/apps'),data.user.role==='owner'?get('/api/activity'):null])
  } catch(e) {
    if(mine===turn && data.user) { frame(page); main.innerHTML=head('Not found','')+`<div class="box warn">${esc(e.message)}</div>` }
    return
  }
  if(mine!==turn) return
  extra=loaded
  frame(page)
  main.innerHTML=screens[page]()
  edited=false
  hints()
  document.title=(extra.case?caseNumber(extra.case.id)+' '+extra.case.subject:pages[page]??main.querySelector('h1').textContent)+' · Product Support'
  if(top) { scrollTo(0,0); main.focus({preventScroll:true}) }
}
function frame(page) {
  const n=active().filter(c=>late(c) || c.safety && !c.decision).length
  $('nav').innerHTML=Object.entries(pages).map(([k,l])=>`<a href="#${k}"${(parent[page]??page)===k?' class="active" aria-current="page"':''}>${icon(k)}${l}${k==='today' && n?`<b class="count" aria-label="${n} need attention">${n}</b>`:''}</a>`).join('')
  $('#mode').textContent=data.demo?'Sample data':data.user.login
}
function signin() {
  $('nav').innerHTML=$('#mode').textContent=''
  if(dialog.open) dialog.close()
  main.innerHTML=`<section class="panel signin"><h1>${data.setup?'Set up Product Support':'Sign in'}</h1><p>${data.setup?'Create the first account. It owns the settings and adds the rest of the team.':'Use your Product Support account.'}</p>
  <form data-action="${data.setup?'setup':'login'}">${field('Username','login','',{required:true,max:48,autocomplete:'username'})}${field('Password','password','',{type:'password',required:true,max:256,autocomplete:data.setup?'new-password':'current-password',...(data.setup?{minlength:12,hint:'At least 12 characters'}:{})})}<p role="alert"></p><button class="primary">${data.setup?'Create account':'Sign in'}</button></form>${data.setup?'':'<button type="button" class="link" data-do="forgot">Forgot your password?</button>'}</section>`
}
function forgot() {
  main.innerHTML=`<section class="panel signin"><h1>Forgot your password?</h1><p>Another owner can turn off your account and add a new one. An owner with a recovery code can choose a new password here.</p>
  <form data-action="recover">${field('Username','login','',{required:true,max:48,autocomplete:'username'})}${field('Recovery code','code','',{required:true,max:40,autocomplete:'off',spellcheck:'false'})}${field('New password','password','',{type:'password',required:true,max:256,minlength:12,autocomplete:'new-password',hint:'At least 12 characters'})}<p role="alert"></p><button class="primary">Save and sign in</button></form><button type="button" class="link" data-do="signin">Back to sign-in</button></section>`
}
function showCode(code) {
  dialog.innerHTML=`<header><h2 id="dialog-title">Your recovery code</h2></header><p class="code">${esc(code)}</p><p>Write it down with your username, <b>${esc(data.user.login)}</b>, and lock it away. Anyone who has both can open Product Support as you.</p>
  <p>It works once and is not shown again. Don’t keep it on this computer.</p><button type="button" class="primary" data-do="close">I wrote it down</button>`
  dialog.showModal()
}
async function call(body) {
  const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
  const json=await res.json().catch(()=>({error:'Product Support is not answering. Is its window still open?'}))
  if(!res.ok) {
    if(res.status===401 && data.user && !body.current) throw Error('You were signed out. Copy what you typed, then refresh the page to sign in.')
    throw Error(json.error)
  }
  data=json.state
  return json.reply ?? {}
}
function notice(message) { clearTimeout(timer); $('#notice').textContent=message; timer=setTimeout(()=>{ $('#notice').textContent='' },5000) }
function save(file) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+file.text],{type:'text/csv'}))
  a.download=file.name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function putInReply(text,answer='') {
  const f=main.querySelector('.compose'), box=f.elements.body, who=customer(extra.case.customer)
  f.elements.kind.value='reply'
  const name=(who?.contact || who?.name || '').split(' ')[0]
  box.value=box.value.trim()?box.value.trimEnd()+'\n\n'+text:'Hi '+name+',\n\n'+text+(data.settings.signature?'\n\n'+data.settings.signature:'')
  if(answer) f.elements.answer.value=answer
  edited=true
  hints()
  box.focus()
}
// Changes one detail of the open case and leaves the rest as it is.
async function change(values) {
  if(edited && main.querySelector('.compose').elements.body.value.trim()) throw Error('Save or clear your reply first.')
  const c=extra.case
  await call({action:'edit',...Object.fromEntries(['id','rev','subject','product','serial','kind','priority','owner','followup','reference','issue'].map(k=>[k,c[k]??''])),...values})
  await show()
  notice('Linked')
}
const doing={
  close:()=>dialog.close(),
  forgot,signin,
  async logout() { await call({action:'logout'}); location.hash=''; await start() },
  async told(id) { await call({action:'told',id}); await show(); notice('Saved') },
  async approve(id) { const a=data.answers.find(a=>a.id===Number(id)); await call({action:'approve',id,rev:a.rev}); await show(); notice('Approved') },
  async toggle(login,state) { await call({action:'toggle',login,active:state==='on'}); await show(); notice('Saved') },
  async export(type,product) { const {file}=await call({action:'export',type,product}); save(file); notice('Downloaded '+file.name) },
  link:id=>change({issue:id}),
  order:number=>change({reference:decodeURIComponent(number)}),
  async remind(id) {
    if(edited) throw Error('Save or clear your reply first.')
    const {task}=await call({action:'remind',id})
    await show()
    notice('In Workflow as task #'+task)
  },
  async bring(type) { extra.offer=await get('/api/offer'); openForm('bring '+type) },
  use(id) { putInReply(data.answers.find(a=>a.id===Number(id)).body,id) },
  useissue(id) { const i=issue(id); putInReply(i.fix||i.workaround) },
  askcase() {
    const c=extra.case, reply=can('entry') && c.status!=='solved'
    // Until a manager has looked at a safety report, nobody gets a ready-made reply.
    const held=c.safety && !c.decision
    openAssistant({title:'Ask AI about '+caseNumber(c.id),facts:caseFacts(c,data),
      note:'Private notes, email addresses and phone numbers are left out.'+(held?' A manager has to review this safety report before the assistant drafts a reply.':''),
      prompts:[...(reply && !held?[['Draft a reply','Write a reply to the customer’s last message, using the known issue and the approved answers if they fit. If something is missing, ask the customer for it. Leave out the greeting and the signature.']]:[]),
        ['Sum up the case','Sum up this case in at most five sentences: what the customer needs, what we told them, and what is still open.']],
      use:reply && !held?['Put in reply',text=>putInReply(text)]:undefined})
  },
  asklist() {
    openAssistant({title:'Ask AI about open cases',facts:listFacts(active(),data),note:'Customer names and messages are left out.',
      prompts:[['What comes first?','Which cases need attention first, and why? Name at most five.'],['Which products cause trouble?','Which products or problems come up more than once in these cases?']]})
  },
  async copy() {
    const box=main.querySelector('.compose textarea')
    try { await navigator.clipboard.writeText(box.value); notice('Copied') } catch { box.select(); throw Error('Press Ctrl+C to copy the selected text.') }
  },
  email() {
    const c=extra.case, body=main.querySelector('.compose textarea').value
    location.href='mailto:'+encodeURIComponent(customer(c.customer).email).replace('%40','@')+'?subject='+encodeURIComponent('['+caseNumber(c.id)+'] '+c.subject)+'&body='+encodeURIComponent(body.replace(/\r?\n/g,'\r\n'))
  }
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('button[data-form],button[data-do]')
  if(!b) return
  if(b.dataset.form) return openForm(b.dataset.form)
  b.disabled=true
  const [name,...args]=b.dataset.do.split(' ')
  try { await doing[name](...args) } catch(e) { notice(e.message) } finally { b.disabled=false }
})
document.addEventListener('change',async event=>{
  const t=event.target, file=t.files?.[0]
  if(file && t.dataset.into) t.form.elements[t.dataset.into].value=await file.text()
  if(t.dataset.filter) { filter[t.dataset.filter]=t.value; filter.q=''; await show() }
  if('period' in t.dataset) { period=Number(t.value); await show() }
  hints()
})
document.addEventListener('input',event=>{
  const t=event.target
  if(t.closest('.compose')) edited=!!t.form.elements.body.value.trim()
  if('find' in t.dataset) for(const row of main.querySelectorAll('tbody tr')) row.hidden=!row.textContent.toLowerCase().includes(t.value.trim().toLowerCase())
})
document.addEventListener('submit',async event=>{
  event.preventDefault()
  const f=event.target
  if(f.id==='search') { filter.q=f.elements.q.value.trim(); return show() }
  const button=f.querySelector('button.primary'), action=f.dataset.action, body={action,...Object.fromEntries([...new FormData(f)].filter(([,v])=>typeof v==='string'))}
  button.disabled=true
  try {
    const reply=await call(body)
    if(dialog.open) dialog.close()
    edited=false
    const target={case:'case/',product:body.id?'':'product/',customer:body.id?'':'customer/',erase:'customers'}[action]
    if(target) { const hash='#'+(target.endsWith('/')?target+reply.id:target); if(location.hash!==hash) { location.hash=hash } else await show() }
    else await show()
    if(reply.code) showCode(reply.code)
    else if(!['login','setup'].includes(action)) notice(action==='recover'?'Your password is changed. That recovery code no longer works.':action==='import'?'Imported '+plural(reply.count,'line'):action==='bring'?'Added '+reply.count:action==='password'?'Password changed. Sign in again.':'Saved')
  } catch(e) {
    const alert=f.isConnected && f.querySelector('[role=alert]')
    if(alert) alert.textContent=e.message
    else notice(e.message)
  } finally { button.disabled=false }
})
// Leaving a half-written reply asks first, whether by a link or by closing the page.
addEventListener('hashchange',()=>{
  if(back) { back=false; return }
  if(location.hash==='#main') { history.replaceState(null,'',here||'#today'); main.focus(); return }
  if(edited && !confirm('Leave without saving what you wrote?')) { back=true; location.hash=here; return }
  here=location.hash
  if(data) show({top:true})
})
addEventListener('beforeunload',event=>{ if(edited || dialog.open && dialog.querySelector('textarea')?.value) event.preventDefault() })
// After an update the suite restarts this app, which signs everyone out. Unsaved text is never stored, so an open form makes it wait.
window.suiteEditor={busy:()=>edited || isOpen() || dialog.open && !!dialog.querySelector('form')}
window.addEventListener('suite-reconnected',()=>location.reload())
// Someone else may have changed things while this page was in the background.
addEventListener('focus',()=>{ if(data?.user && !edited && !isOpen() && !dialog.open && Date.now()-refreshed>20000) start().catch(()=>{}) })
let refreshed=0
async function start() {
  refreshed=Date.now()
  data=await get('/api')
  await show()
}
start().catch(e=>{ main.textContent=e.message })
