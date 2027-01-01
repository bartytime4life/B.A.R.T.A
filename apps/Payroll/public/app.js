import {money,plain,localDay,shift,weekday,monthEnd,daysBetween,periods,frequencies,filingStatuses,deductionKinds,roles,runStates,timeOff,taxName} from './domain.js'

const $=s=>document.querySelector(s)
const dialog=$('dialog')
let data, page='Overview', open=null, timer, edited=false
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=day=>day?new Date(day+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—'
const at=time=>time?new Date(time).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}):'—'
const paths={
  Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Payrolls:'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  People:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 7M17 15q5 1 4 6',
  Taxes:'M4 9l8-6 8 6M5 9v10M10 9v10M14 9v10M19 9v10M3 21h18',
  Reports:'M4 20V10M10 20V4M16 20v-7M21 20H3',
  History:'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
  Settings:'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6'
}
const icon=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
// Buttons that only open something are for everyone. The server checks the rest.
const views=['go','open','person','stub','close','print','account','logout','password','year','forgot','signin']
const can=action=>views.includes(action) || !data.can || data.can.includes(action)
const btn=(action,label,cls='',need=action.split(' ')[0])=>can(need)?`<button type="button" class="${cls}" data-action="${esc(action)}">${label}</button>`:''
const num=html=>({html,num:true})
function table(heads,rows,{empty='Nothing here yet.',foot}={}) {
  if(!rows.length) return `<p class="empty">${empty}</p>`
  const cell=(c,i,tag='td')=>`<${tag} data-label="${esc(heads[i]?.html??heads[i])}"${c?.num?' class="num"':''}>${c?.num?c.html:c}</${tag}>`
  return `<div class="scroll" tabindex="0"><table><thead><tr>${heads.map(h=>`<th scope="col"${h.num?' class="num"':''}>${h.num?h.html:h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>'<tr>'+r.map((c,i)=>cell(c,i)).join('')+'</tr>').join('')}</tbody>${foot?'<tfoot><tr>'+foot.map((c,i)=>cell(c,i)).join('')+'</tr></tfoot>':''}</table></div>`
}
const person=id=>data.employees.find(e=>e.id===id)
const run=id=>data.runs.find(r=>r.id===id)
const initials=n=>esc(n.split(/\s+/).slice(0,2).map(s=>s[0]).join(''))
const identity=(name,small)=>`<span class="identity"><i>${initials(name)}</i><span>${esc(name)}<small>${esc(small)}</small></span></span>`
const colors={draft:4,review:1,approved:2,paid:3}
const badge=r=>`<span class="badge s${colors[r.status]}">${r.undone && r.kind!=='reversal'?'Reversed':runStates[r.status]}</span>`
const kinds={regular:'Regular',extra:'Extra',reversal:'Reversal'}
const title=r=>`${kinds[r.kind]} payroll #${r.id}`
const termNow=(e,kind)=>e.terms.find(t=>t.kind===kind && t.starts<=data.today) ?? e.terms.findLast(t=>t.kind===kind)
const payText=p=>!p?'Not set':p.kind==='hourly'?money(p.rate)+' an hour':money(p.rate)+' a year'
const taxText=t=>!t?'Not set':(t.exempt?'Exempt · ':'')+filingStatuses[t.status]+(t.step2?' · two jobs':'')+(t.credits?' · '+money(t.credits)+' credits':'')+' · '+(t.state.method==='none'?'no state tax':esc(t.state.name)+' '+(t.state.method==='percent'?t.state.percent/1000+'%':money(t.state.amount)))
const hoursText=n=>(n<0?'−':'')+plain(Math.abs(n))+' hours'
const leaveText=p=>(p.earn?p.worked?plain(p.earn)+' hours for every '+plain(p.worked)+' worked':plain(p.earn)+' hours each regular payroll':'Nothing is earned')+(p.limit?' · up to '+plain(p.limit):'')+(p.balance===undefined?'':' · balance set to '+plain(p.balance))
const list=items=>'<ul>'+[...new Set(items)].map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>'

function overview() {
  const waiting=data.runs.filter(r=>r.status==='review'), draft=data.runs.find(r=>r.status==='draft'), unpaid=data.runs.filter(r=>r.status==='approved' && r.kind!=='reversal')
  const owed=data.deposits.filter(d=>d.left>0)
  const year=data.reports.people[data.today.slice(0,4)]??[]
  const card=(i,label,value,go,ico)=>btn('go '+go,`<span class="s${i}">${icon(ico)}</span><span>${label}<strong>${value}</strong></span>`,'metric')
  const next=[]
  if(!data.settings.name) next.push(['Set up your business','Pay schedule, tax rates and accounts',btn('go Settings','Open settings','outline')])
  else if(!data.employees.length) next.push(['Add the people you pay','Name, pay and Form W-4 details',btn('go People','Open people','outline')])
  if(alone()) next.push(['Make a recovery code','You are the only owner. Without a code, nobody can let you back in if you forget your password',btn('recovery','Make a code','outline')])
  if(draft) next.push([title(draft)+' is a draft',fmt(draft.start)+' to '+fmt(draft.end),btn('open '+draft.id,'Continue','outline')])
  for(const r of waiting) next.push([title(r)+' is waiting for approval','Payday '+fmt(r.payday)+' · prepared by '+esc(r.hands.join(', ')),btn('open '+r.id,'Review','outline')])
  for(const r of unpaid) next.push([title(r)+' is approved','Payday '+fmt(r.payday)+' · '+money(r.totals.net)+' to pay',btn('open '+r.id,'Pay','outline')])
  for(const d of owed.filter(d=>d.due && daysBetween(data.today,d.due)<=30)) next.push([taxName(d),(d.due<data.today?'<b>Overdue.</b> It was due ':'Due ')+fmt(d.due)+' · '+money(d.left),btn('go Taxes','Open taxes','outline')])
  return `<section class="metrics">
    ${card(1,'Waiting for approval',waiting.length,'Payrolls','Payrolls')}
    ${card(2,'Tax still to pay',money(owed.reduce((n,d)=>n+d.left,0)),'Taxes','Taxes')}
    ${card(3,'Gross pay in '+data.today.slice(0,4),money(year.reduce((n,p)=>n+p.total.gross,0)),'Reports','Reports')}
    ${card(4,'People',data.employees.filter(e=>!e.archived).length,'People','People')}
  </section>
  <section class="panel"><header><h2>What’s next</h2></header>${next.map(([a,b,c])=>`<div class="line"><span>${a}<small>${b}</small></span>${c}</div>`).join('') || '<p class="empty">Nothing is waiting.</p>'}</section>
  <section class="panel"><header><h2>Latest payrolls</h2>${btn('go Payrolls','All payrolls →','link')}</header>${runTable(data.runs.slice(0,4))}</section>`
}
function runTable(rows) {
  return table(['Payroll','Period','Payday',num('Gross'),num('Take-home'),'Status',''],rows.map(r=>{
    const t=(r.preview?.totals && r.status==='draft'?r.preview:r).totals
    return [title(r)+(r.reverses?'<small>Of #'+r.reverses+'</small>':r.source==='service'?'<small>Payroll service’s amounts</small>':''),fmt(r.start)+' to '+fmt(r.end),fmt(r.payday),num(money(t.gross)),num(money(t.net)),badge(r),btn('open '+r.id,'Open','outline')]
  }),{empty:'No payrolls yet. Start one when the period ends.'})
}
const totalRows=r=>r.status==='draft'?r.preview.rows:r.result
function runPage(r) {
  const p=r.preview, rows=totalRows(r), t=(r.status==='draft'?p:r).totals
  const order=['draft','review','approved','paid'], here=order.indexOf(r.status)
  const mine=!data.settings.sole && (r.hands.includes(data.user.login)?'You helped prepare this payroll'
    :r.setters?.includes(data.user.login)?'You entered pay, tax details or deductions that this payroll uses for the first time':'')
  const actions=r.status==='draft'?btn('form hours '+r.id,'Import hours','outline','hours')+btn('form discard '+r.id,'Delete draft','outline','discard')+btn('do submit '+r.id,'Submit for approval','primary','submit')
    :r.status==='review'?btn('form return '+r.id,r.kind==='reversal'?'Withdraw':'Return to draft','outline','return')+(mine?'':btn('form approve '+r.id,'Approve','primary','approve'))
    :(r.status==='approved' && r.kind!=='reversal'?btn('form paid '+r.id,'Mark as paid','primary','paid'):'')+(r.kind==='reversal' || r.undone?'':btn('form reverse '+r.id,'Reverse','outline','reverse'))
  const what={pay:c=>c.name+': pay from '+payText(c.from)+' to '+payText(c.to)+', starting '+fmt(c.starts)+', entered by '+c.actor,
    new:c=>c.name+': new, '+payText(c.to)+', starting '+fmt(c.starts)+', entered by '+c.actor,
    tax:c=>c.name+': tax details changed, entered by '+c.actor,newTax:c=>c.name+': first tax details, entered by '+c.actor,
    deduction:c=>c.name+': '+c.to.name+' added by '+c.actor,deductionEnded:c=>c.name+': '+c.to.name+' ended',
    leave:c=>c.name+': time off plan entered by '+c.actor+', starting '+fmt(c.starts)}
  const pay=rows.map(row=>[btn('stub '+r.id+' '+row.employee,identity(row.name,row.number?'#'+row.number:'No employee number'),'plain'),num(plain(row.hours)),num(money(row.gross)),
    num(money(row.fit)),num(money(row.ss+row.medicare+row.additional)),num(money(row.state)),num(money(row.cafeteria+row.deferral+row.after)),num(money(row.net)),
    r.status==='draft'?btn('form entry '+r.id+' '+row.employee,'Edit','outline','entry'):btn('stub '+r.id+' '+row.employee,'Pay stub','outline')])
  const missing=r.status==='draft'?data.employees.filter(e=>!e.archived && !rows.some(x=>x.employee===e.id)):[]
  return `<ol class="steps">${order.map((s,i)=>`<li class="${i===here?'on':i<here?'past':''}"${i===here?' aria-current="step"':''}>${runStates[s]}</li>`).join('')}</ol>
  ${r.sole?'<div class="box info">Prepared and approved by one person (sole-operator mode).</div>':''}
  ${r.reverses?`<div class="box info">This undoes payroll #${r.reverses}. ${esc(r.note)}</div>`:r.note && r.status==='draft'?`<div class="box info">Returned: ${esc(r.note)}</div>`:''}
  ${r.status==='review' && mine?'<div class="box info">'+mine+', so someone else has to approve it.</div>':''}
  ${p?.problems.length?'<div class="box stop"><b>Fix before you submit</b>'+list(p.problems)+'</div>':''}
  ${p?.warnings.length?'<div class="box warn"><b>Worth a second look</b>'+list(p.warnings)+'</div>':''}
  ${p?.changes.length?'<div class="box info"><b>Changed since the last approved payroll</b>'+list(p.changes.map(c=>what[c.what](c)))+'</div>':''}
  <section class="metrics">${[['Gross pay',t.gross],['Held for taxes',t.fit+t.ss+t.medicare+t.additional+t.state],['Take-home',t.net],['Total cost',t.gross+t.reimbursement+employer(t)]].map(([a,b])=>`<div class="metric figure"><div>${a}<strong>${money(b)}</strong></div></div>`).join('')}</section>
  <section class="panel"><header><div><h2>${title(r)}</h2><small>${fmt(r.start)} to ${fmt(r.end)} · payday ${fmt(r.payday)}</small></div><div class="actions">${actions}</div></header>
    ${table(['Person',num('Hours'),num('Gross'),num('Federal tax'),num('Social Security, Medicare'),num('State tax'),num('Deductions'),num('Take-home'),''],pay,{empty:'Nobody is paid yet.',
      foot:['Total',num(plain(t.hours)),num(money(t.gross)),num(money(t.fit)),num(money(t.ss+t.medicare+t.additional)),num(money(t.state)),num(money(t.cafeteria+t.deferral+t.after)),num(money(t.net)),'']})}
    ${missing.map(e=>`<div class="line">${identity(e.name,payText(termNow(e,'pay')?.data)+' · nothing entered')}${btn('form entry '+r.id+' '+e.id,'Enter','outline','entry')}</div>`).join('')}</section>
  ${r.status==='draft'?'':files(r)}
  ${r.status==='draft'?'':`<section class="panel"><header><div><h2>Who did what</h2><small>Prepared by ${esc(r.hands.join(', '))}</small></div></header>${table(['Step','By','When'],[['Submitted',esc(r.submitted),at(r.submitted_at)],
    ...(r.approved?[['Approved',esc(r.approved),at(r.approved_at)]]:[]),...(r.paid?[['Paid',esc(r.reference),fmt(r.paid)]]:[])])}</section>`}`
}
const employer=t=>t.employerSs+t.employerMedicare+t.futa+t.suta
const services={none:'None',adp:'ADP',paychex:'Paychex',gusto:'Gusto',other:'Another service'}
async function reviewCosts(run) {
  async function review(sheet) {
    const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({action:'costReview',run,sheet})})
    const result=await res.json()
    if(!res.ok) throw Error(result.error)
    return result
  }
  const b=await review()
  const people=data.runs.find(r=>r.id===run).result
  const byKey=new Map(b.components.map(c=>[c.key,c]))
  function format(lines) {
    const jobs=new Map()
    for(const row of lines) jobs.set(row.job,(jobs.get(row.job)??0)+row.cents)
    const totals=table(['Job',num('Amount')],[...jobs].map(([job,n])=>[esc(job),num(money(n))]))
    return totals+'<details><summary>Trace components and evidence</summary>'+
      table(['Job','Component','Department / center','Type','Reference',num('Cost')],lines.map(p=>{
        const c=byKey.get(p.key)
        return [esc(p.job),esc(c.label+' · '+p.key),esc(p.department+' / '+p.center),esc(p.kind),esc(p.evidence),num(money(p.cents))]
      }))+'</details>'
  }
  const components=b.components.map(c=>[esc(c.key),esc(people[c.personIndex].name),esc(c.label),esc(c.units+' '+c.unit),num(money(c.cents))])
  const info=b.history.map(h=>'<p>Revision '+h.revision+' · '+esc(h.actor)+' · '+esc(h.at)+' · '+esc(h.reason)+'</p>').join('')
  show('Job costs · payroll #'+run,`
    <p>Owner review only · ${money(b.total)} of expenses. No Ledger postings. Use approved job records for every component.</p>
    <details><summary>Approved components · ${components.length}</summary>${table(['Component','Person','Source','Units',num('Amount')],components)}</details>
    <p>Approved ${esc(b.approvedAt)} · ${esc(b.start)} to ${esc(b.end)}</p>
    ${info}
    ${b.previous?'<h3>Latest saved split</h3>'+format(b.saved):''}
    ${b.reversal?'<p>Reversal #'+b.reversal.id+' · '+esc(b.reversal.status)+'</p>'+(b.offset.length?format(b.offset):''):`
    <p>Copy a row for each additional job. Divide its original units exactly. Use short reference codes and direct or indirect. Keep the evidence reference free of personal data.</p>
    <label>Allocation CSV<textarea id="sheet" rows="8" style="width:100%;max-width:100%" spellcheck="false">${esc(b.template)}</textarea></label>
    <label>Review or correction reason<input id="costReason" maxlength="160"></label>
    <button id="checkCosts" type="button">Check allocation</button>
    <div id="costPreview"></div>
    <button id="saveCosts" type="button" disabled>Save private review</button>`}
    <p role="alert"></p>`,true)
  dialog.scrollTop=0
  if(b.reversal) return
  const sheet=$('#sheet'), save=$('#saveCosts'), preview=$('#costPreview'), error=dialog.querySelector('[role=alert]')
  sheet.oninput=()=>{save.disabled=true;preview.textContent='';error.textContent=''}
  $('#checkCosts').onclick=async()=>{
    const input=sheet.value
    sheet.oninput()
    try {
      const next=await review(input)
      if(input!==sheet.value) return
      if(next.version!==b.version) throw Error('Refresh Payroll and reopen the review.')
      preview.innerHTML=format(next.lines)
      save.disabled=false
    } catch(e) {error.textContent=e.message}
  }
  save.onclick=async()=>{
    save.disabled=true
    try {
      await act({action:'saveCosts',run,source:b.source,previous:b.previous,version:b.version,
        sheet:sheet.value,reason:$('#costReason').value},'Job cost review saved')
      dialog.close()
    } catch(e) {error.textContent=e.message;save.disabled=false}
  }
}

function files(r) {
  const file=(type,label,note)=>`<div class="line"><span>${label}<small>${note}</small></span>${btn('export '+r.id+' '+type,'Download','outline')}</div>`
  const final=['approved','paid'].includes(r.status), s=data.settings.provider, forward=r.kind!=='reversal'
  const send=[]
  if(forward && s==='adp') send.push(file('adp','Hours for ADP','Workforce Now paydata file. Keep its name when you upload it'))
  if(forward && s==='paychex') send.push(file('paychex','Hours for Paychex','Flex Standard Payroll Import, with one heading row'))
  if(forward && s!=='none') send.push(file('hours',s==='gusto'?'Hours for Gusto':'Hours, one row per person',s==='gusto'?'For Smart Import. Match the columns when it asks':'Plain columns for any service that lets you match them'))
  const compare=r.register?table(['Person',num('Gross'),num('Federal tax'),num('Social Security'),num('Medicare'),num('State tax'),num('Take-home')],r.result.map(row=>{
    const theirs=r.register.find(x=>x.employee===row.employee)
    return [esc(row.name),...['gross','fit','ss','medicare','state','net'].map(k=>num(!theirs?'Missing':theirs[k]===undefined?'—':theirs[k]===row[k]?'Same':`<b>${theirs[k]>row[k]?'+':''}${money(theirs[k]-row[k])}</b>`))]
  })):''
  return `<section class="panel"><header><h2>Files</h2></header>
    ${final && forward && r.source==='payroll'?btn('costReview '+r.id,'Review job costs','outline'):''}
    ${send.join('')}
    ${file('register','Payroll register','Every amount for every person')}
    ${final?(forward?file('payments','Payment list','Who gets what, for checks or your bank’s website'):'')+file('ledger','Journal for Ledger','For Journal → New entry → Fill in from Payroll')+file('quickbooks','Journal for QuickBooks Online','For Settings → Import data → Journal entries')+file('xero','Journal for Xero','For Accounting → Manual journals → Import'):'<p class="note">The payment list and the journals are ready after approval.</p>'}
  </section>
  ${s!=='none' && forward && r.source==='payroll' && r.status==='review' || r.register?`<section class="panel"><header><div><h2>Compare with ${esc(services[s])}</h2><small>Theirs minus ours. Differences are bold</small></div><div class="actions">${r.status==='review' && r.source==='payroll'?btn('form register '+r.id,r.register?'Upload again':'Upload their register','outline','register')+(r.register?btn('form adopt '+r.id,'Use their amounts','primary','adopt'):''):''}</div></header>
    ${compare || '<p class="note">After the service works out its payroll, upload its register here. You see each difference before anyone is paid.</p>'}</section>`:''}
  ${data.workflow && r.status==='review'?`<section class="panel"><div class="line"><span>Workflow<small>${data.tasks['run '+r.id]?'Task #'+data.tasks['run '+r.id]+' is on the list':'Add a task with the due date. No names or amounts are sent'}</small></span>${data.tasks['run '+r.id]?'':btn('remind run '+r.id,'Send reminder','outline')}</div></section>`:''}`
}
function peoplePage() {
  const active=data.employees.filter(e=>!e.archived), gone=data.employees.filter(e=>e.archived)
  const row=e=>[btn('person '+e.id,identity(e.name,(e.title||'No job title')+(e.number?' · #'+e.number:'')),'plain'),payText(termNow(e,'pay')?.data),taxText(termNow(e,'tax')?.data),btn('person '+e.id,'Open','outline')]
  return `<section class="panel">${table(['Person','Pay','Taxes',''],active.map(row),{empty:'Add the first person you pay.'})}</section>
    ${gone.length?`<section class="panel"><header><h2>Archived</h2></header>${table(['Person','Pay','Taxes',''],gone.map(row))}</section>`:''}`
}
function taxesPage() {
  const open=data.deposits.filter(d=>d.left), done=data.deposits.filter(d=>!d.left)
  const due=d=>d.due?fmt(d.due)+(d.rush?'<small>$100,000 rule: next business day</small>':'')+(d.left>0 && d.due<data.today?'<small><b>Overdue</b></small>':''):d.kind==='state'||d.kind==='suta'?'Ask your state':'—'
  const period=d=>d.kind==='state'?d.key.split(':').at(-1):d.runs.map(i=>'#'+i).join(', ')||'Moved by a correction'
  return `<section class="panel"><header><div><h2>Still to pay</h2><small>Pay on the agency’s own site, then record the confirmation number</small></div></header>
    ${table(['Tax','From payrolls','Due',num('Left to pay'),''],open.map(d=>[esc(taxName(d)),period(d),due(d),num(d.left<0?money(-d.left)+' credit':money(d.left)),
      '<span class="actions">'+(d.left>0?btn('form deposit '+d.key,'Record payment','outline','deposit'):'')+(data.workflow && d.due && d.left>0?data.tasks['deposit '+d.key]?'Task #'+data.tasks['deposit '+d.key]:btn('remind deposit '+d.key,'Remind','outline'):'')+'</span>']),{empty:'No payroll taxes are owed.'})}</section>
  <section class="panel"><header><div><h2>Paid</h2><small>For Ledger: Journal → New entry → Fill in from Payroll</small></div></header>${table(['Tax','Paid on','Confirmation',num('Amount'),''],data.deposits.flatMap(d=>d.payments.map(p=>[esc(taxName(d)),fmt(p.day),esc(p.reference),num(money(p.amount)),btn('taxJournal '+p.id,'Journal for Ledger','outline','export')])))}</section>
  <div class="box info">Payrolls that use a payroll service’s amounts aren’t listed, because the service pays and files those taxes. If a quarter’s Form 941 total is under $2,500, you may be able to pay with the form.</div>`
}
function reportsPage() {
  const {quarters,people}=data.reports
  return `<section class="panel"><header><div><h2>Quarters</h2><small>The figures behind Form 941</small></div></header>
    ${table(['Quarter',num('People paid'),num('Line 2 Wages'),num('Line 3 Income tax'),num('Social Security wages'),num('Medicare wages'),num('Additional Medicare wages'),num('Tax for the quarter')],quarters.map(({name,total:t,people:n})=>[name,...[n,money(t.fitWages),money(t.fit),money(t.ssWages),money(t.medicareWages),money(t.additionalWages),money(t.fit+t.ss+t.medicare+t.additional+t.employerSs+t.employerMedicare)].map(num)]))}</section>
  ${Object.entries(people).toReversed().map(([year,list])=>`<section class="panel"><header><div><h2>${year} by person</h2><small>The figures behind Form W-2</small></div>${btn('year '+year,'Download','outline','export')}</header>
    ${table(['Person',num('Gross'),num('Box 1 Wages'),num('Box 2 Income tax'),num('Box 3 Social Security wages'),num('Box 5 Medicare wages'),num('Box 12 TT Overtime'),num('Take-home paid here')],list.map(({name,total:t})=>[esc(name),...[t.gross,t.fitWages,t.fit,t.ssWages,t.medicareWages,t.qualified,t.net].map(n=>num(money(n)))]))}</section>`).join('')}
  ${leaveReport()}
  <div class="box info">Payroll prepares figures. It doesn’t file Form 941, 940 or W-2.</div>`
}
function leaveReport() {
  const rows=data.employees.filter(e=>!e.archived && Object.keys(e.leave).length)
  return rows.length?`<section class="panel"><header><div><h2>Time off left</h2><small>Hours after the latest approved payroll</small></div></header>
    ${table(['Person',num('Paid time off'),num('Sick')],rows.map(e=>[btn('person '+e.id,esc(e.name),'plain title'),...['pto','sick'].map(k=>num(e.leave[k]===undefined?'—':plain(e.leave[k])))]))}</section>`:''
}
const historyPage=()=>`<section class="panel">${table(['When','Who','What'],data.activity.map(a=>[at(a.at),esc(a.actor),esc(a.detail)]))}</section>`
const input=(label,name,value='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`
const amount=(label,name,cents,attrs='')=>input(label,name,cents?plain(cents):'','inputmode="decimal" placeholder="0.00" '+attrs)
const day=(label,name,value)=>input(label,name,value,'type="date" required')
const select=(label,name,options,value)=>`<label>${label}<select name="${name}">${Object.entries(options).map(([k,v])=>`<option value="${k}" ${String(value)===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`
const tick=(label,name,on)=>`<label class="check"><input type="checkbox" name="${name}" ${on?'checked':''}><span>${label}</span></label>`
const hidden=(name,value)=>`<input type="hidden" name="${name}" value="${esc(value)}">`
const wrap=(action,body,save='Save')=>`<form>${hidden('action',action)}${body}<div role="alert"></div><button class="primary">${save}</button></form>`
const weekdays=Object.fromEntries(['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>[i,d]))
const accountLabels={wages:'Gross pay',taxes:'Employer payroll taxes',liabilities:'Taxes and deductions owed',cash:'Bank account',reimbursement:'Reimbursed expenses'}
const codeLabels={regular:'Regular hours',overtime:'Overtime hours',pto:'Paid time off',sick:'Sick',holiday:'Holiday',bonus:'Bonus',reimbursement:'Reimbursement'}
function settingsPage() {
  const s=data.settings
  if(data.can) return '<section class="panel"><p class="empty">Only an owner can change settings.</p></section>'
  return `<section class="panel"><header><h2>Business and taxes</h2></header><div class="inside">${wrap('settings',`
    ${input('Business name','name',s.name,'required maxlength="80"')}
    <div class="two">${select('How often you pay','frequency',frequencies,s.frequency)}${select('First day of the workweek','weekStart',weekdays,s.weekStart)}</div>
    ${select('Federal tax deposits','schedule',{monthly:'Monthly, by the 15th of the next month',semiweekly:'Semiweekly, within 3 business days'},s.schedule)}
    <small>The IRS sets your schedule from what you owed in an earlier 12 months. More than $50,000 means semiweekly.</small>
    <div class="two">${input('Federal unemployment rate, %','futa',s.futa/1000,'inputmode="decimal"')}${input('State unemployment rate, %','suta',s.suta/1000,'inputmode="decimal"')}</div>
    ${amount('State unemployment wage base','sutaBase',s.sutaBase)}
    <small>The federal rate is 0.6% on the first $7,000 when you pay state unemployment tax on time. Your state sends you your own rate each year.</small>
    <h3>Payroll service</h3>
    ${select('Who files taxes and pays people','provider',{none:'We do it ourselves',adp:'ADP',paychex:'Paychex',gusto:'Gusto',other:'Another service'},s.provider)}
    <div class="two">${input('ADP company code','adpCode',s.adpCode,'maxlength="3"')}${input('Paychex client ID','paychexClient',s.paychexClient,'maxlength="8"')}</div>
    <details><summary>Pay codes in the service</summary><div class="two">${Object.entries(codeLabels).map(([k,l])=>input(l,'code_'+k,s.codes[k],'maxlength="20" required')).join('')}</div></details>
    <details><summary>Accounts for the journal</summary><div class="two">${Object.entries(accountLabels).map(([k,l])=>input(l,'account_'+k,s.accounts[k],'maxlength="8" inputmode="numeric" required')).join('')}</div><small>These start with the codes Ledger gives a new company.</small></details>
    <h3>Approval</h3>
    ${tick('Sole-operator mode<small>Lets one person prepare and approve a payroll. It is recorded and shown on the payroll.</small>','sole',s.sole)}`,'Save settings')}</div></section>`
}
const pages={Overview:overview,Payrolls:()=>`<section class="panel">${runTable(data.runs)}</section>`,People:peoplePage,Taxes:taxesPage,Reports:reportsPage,History:historyPage,Settings:settingsPage}

function render() {
  edited=false
  if(!data.user) {
    if(dialog.open) dialog.close()
    dialog.innerHTML=''
    $('nav').innerHTML=''
    $('#mode').textContent='Private records'
    $('main').innerHTML=`<section class="panel signin"><div class="eyebrow">Payroll</div><h1>${data.setup?'Create the first owner':'Sign in'}</h1>
      <p>${data.setup?'This account manages settings and everyone else’s access.':'Use your Payroll account.'}</p>${credentials(data.setup?'setup':'login')}${data.setup?'':btn('forgot','Forgot your password?','link')}</section>`
    return
  }
  const current=page==='Payrolls' && open?run(open):null
  if(!current) open=null
  $('nav').innerHTML=Object.keys(paths).map(k=>btn('go '+k,icon(k)+k,k===page?'active':'').replace('<button',k===page?'<button aria-current="page"':'<button')).join('')+(data.demo?'':btn('account','Account'))
  $('#mode').textContent=data.demo?'Sample data. Gone when you close it':'Signed in as '+data.user.login
  const add=page==='People'?(data.employees.some(e=>!e.archived)?btn('form openings','Import amounts from before','outline','openings'):'')+btn('form employee','Add person','primary','employee'):['Overview','Payrolls'].includes(page) && !current?btn('form run','Start payroll','primary','run'):current?btn('go Payrolls','← All payrolls','link'):''
  $('main').innerHTML=`<header><div><div class="eyebrow">${esc(data.settings.name||'Payroll')}</div><h1>${current?title(current):page}</h1><small>${fmt(data.today)}${data.settings.sole?' · Sole-operator mode':''}</small></div><div class="actions">${add}</div></header>${current?runPage(current):pages[page]()}`
}
function show(heading,html,wide=false) {
  dialog.classList.toggle('wide',wide)
  dialog.innerHTML=`<header><h2 id="dialog-title">${heading}</h2>${btn('close','Close','link')}</header>${html}`
  if(!dialog.open) dialog.showModal()
}
// Only a second owner or a recovery code helps an owner who forgets the password.
const alone=()=>data.user.role==='owner' && !data.demo && !data.recovery && data.team.filter(u=>u.active && u.role==='owner').length===1
function forgot() {
  $('main').innerHTML=`<section class="panel signin"><div class="eyebrow">Payroll</div><h1>Forgot your password?</h1>
    <p>Another owner can turn off your account and add a new one. An owner with a recovery code can choose a new password here.</p>
    ${wrap('recover',input('Username','login','','autocomplete="username" required maxlength="48"')+input('Recovery code','code','','autocomplete="off" spellcheck="false" required maxlength="40"')+
      '<label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="256" required></label><small>Use 12 to 256 characters.</small>','Save and sign in')}${btn('signin','Back to sign-in','link')}</section>`
}
function recoveryForm() {
  show('Recovery code',wrap('recovery',`<p>This code lets you choose a new password if you forget yours. ${data.recovery?'The new one replaces the code from '+fmt(data.recovery.slice(0,10))+'.':''}</p>
    <label>Your password<input type="password" name="current" autocomplete="current-password" required></label>`,'Make a code'))
}
function codePage(code) {
  show('Your recovery code',`<div class="account"><p class="code">${esc(code)}</p><p>Write it down with your username, <b>${esc(data.user.login)}</b>, and lock it away. Anyone who has both can open Payroll as you.</p>
    <p>It works once and is not shown again. Don’t keep it on this computer.</p><div class="actions">${btn('close','I wrote it down','primary')}</div></div>`)
}
function credentials(action) {
  return wrap(action,`${action==='password'?'<label>Current password<input type="password" name="current" autocomplete="current-password" required></label>':'<label>Username<input name="login" autocomplete="username" required maxlength="48"></label>'}
    <label>${action==='login'?'Password':'New password'}<input type="password" name="password" autocomplete="${action==='login'?'current':'new'}-password" minlength="12" maxlength="256" required></label>
    ${action==='invite'?select('Role','role',Object.fromEntries(Object.entries(roles).reverse().map(([k,v])=>[k,k+' · '+v])),'viewer'):''}${action==='login'?'':'<small>Use 12 to 256 characters.</small>'}`,action==='login'?'Sign in':'Save')
}
function accountPage() {
  show('Account',`<div class="account"><p>${esc(data.user.login)} · ${data.user.role}</p><div class="actions">${btn('password','Change password','outline')}${data.demo?'':btn('recovery',data.recovery?'New recovery code':'Make a recovery code','outline')}${btn('logout','Sign out','outline')}</div>
    ${data.user.role==='owner'?`<p class="note">${data.recovery?'Recovery code made '+fmt(data.recovery.slice(0,10)):'No recovery code yet. It lets you back in if you forget your password'}.</p>`:''}
    ${data.team.length?`<header><h3>Accounts</h3>${btn('invite','Add account','primary')}</header>${table(['Username','Role','Access',''],data.team.map(u=>[esc(u.login),u.role,u.active?'Active':'Disabled',u.login===data.user.login?'You':btn('toggle '+u.login+' '+(u.active?0:1),u.active?'Disable':'Enable','outline')]))}`:''}<div role="alert"></div></div>`,true)
}
const amountLabels={gross:'Gross pay',fitWages:'Wages for income tax (box 1)',fit:'Federal income tax (box 2)',ssWages:'Social Security wages (box 3)',ss:'Social Security tax (box 4)',medicareWages:'Medicare wages (box 5)',medicare:'Medicare tax, without the additional tax (box 6)',additional:'Additional Medicare tax (rest of box 6)',futaWages:'Federal unemployment wages',sutaWages:'State unemployment wages',state:'State income tax',deferral:'Retirement deferrals',qualified:'Overtime premium (box 12 TT)'}
function personPage(id) {
  const e=person(id), pay=e.terms.filter(t=>t.kind==='pay'), tax=e.terms.filter(t=>t.kind==='tax')
  const add=(form,label)=>btn('form '+form+' '+id,label,'outline',form)
  show(esc(e.name),`<div class="stub"><p>${esc(e.title||'No job title')} · ${e.number?'Employee number '+esc(e.number):'No employee number'}</p>
    <div class="actions">${add('employee','Edit')}${add('pay','Change pay')}${add('tax','Change taxes')}${add('leave','Time off plan')}${add('deduction','Add deduction')}${add('opening','Amounts from before')}${btn('do archive '+id,e.archived?'Restore':'Archive','outline','archive')}</div>
    <h3>Pay</h3>${table(['From','Pay','Entered by'],pay.map(t=>[fmt(t.starts),payText(t.data),esc(t.actor)]),{empty:'Add an hourly rate or a salary.'})}
    <h3>Taxes</h3>${table(['From','Form W-4 and state','Entered by'],tax.map(t=>[fmt(t.starts),taxText(t.data),esc(t.actor)]),{empty:'Add the details from Form W-4.'})}
    <h3>Paid time off</h3>${Object.keys(e.leave).length?`<p>${Object.entries(e.leave).map(([k,n])=>timeOff[k]+': <b>'+hoursText(n)+' left</b>').join('<br>')}</p>`:''}
    ${table(['From','Plan','Entered by'],e.terms.filter(t=>t.kind==='leave').map(t=>[fmt(t.starts),Object.entries(t.data).map(([k,p])=>timeOff[k]+': '+leaveText(p)).join('<br>')||'No balances',esc(t.actor)]),{empty:'No balances yet. Add a plan to track vacation and sick leave.'})}
    <h3>Deductions</h3>${table(['Name','When','Amount',''],e.deductions.map(d=>[esc(d.name),deductionKinds[d.kind],(d.percent?d.percent/1000+'% of gross':money(d.amount)+' each regular payroll')+(d.limit?'<small>Up to '+money(d.limit)+' a year</small>':''),d.ended?'Ended':btn('do endDeduction '+d.id,'End','outline','endDeduction')]))}
    ${Object.entries(e.openings).map(([y,o])=>`<p class="note">${y} started with ${money(o.gross)} gross from before.</p>`).join('')}<div role="alert"></div></div>`,true)
}
function stub(runId,id) {
  const r=run(runId), row=totalRows(r).find(x=>x.employee===id)
  const facts=(items,sum)=>`<dl class="facts">${items.filter(i=>i[1]).map(([a,b])=>`<dt>${esc(a)}</dt><dd>${money(b)}</dd>`).join('')}${sum?`<dt class="sum">${sum[0]}</dt><dd class="sum">${money(sum[1])}</dd>`:''}</dl>`
  const ytd=data.runs.filter(x=>['approved','paid'].includes(x.status) && x.payday.slice(0,4)===r.payday.slice(0,4) && x.payday<=r.payday && x.id<=r.id || x.id===r.id).map(x=>totalRows(x).find(y=>y.employee===id)).filter(Boolean)
  const before=person(id)?.openings[r.payday.slice(0,4)]??{}
  const year=k=>ytd.reduce((n,y)=>n+y[k],before[k]??0)
  show(esc(row.name),`<div class="stub"><p><b>${esc(data.settings.name)}</b><br>${title(r)} · ${fmt(r.start)} to ${fmt(r.end)} · payday ${fmt(r.payday)}${row.number?' · employee #'+esc(row.number):''}${r.status==='draft'||r.status==='review'?' · <b>not approved</b>':''}</p>
    ${table(['Pay',num('Hours'),num('Rate'),num('Amount')],row.lines.map(l=>[esc(l.label),num(l.hours?plain(l.hours):''),num(l.rate?money(l.rate):''),num(money(l.amount))]),{foot:['Gross pay','','',num(money(row.gross))]})}
    <div class="two"><div><h3>Taxes held</h3>${facts([['Federal income tax',row.fit],['Social Security',row.ss],['Medicare',row.medicare],['Additional Medicare',row.additional],[(row.stateName||'State')+' income tax',row.state]])}</div>
    <div><h3>Deductions</h3>${facts(row.deductions.map(d=>[d.name,d.amount])) }</div></div>
    ${facts([['Reimbursement',row.reimbursement]],['Take-home',row.net])}
    <div><h3>This calendar year</h3>${facts([['Gross pay',year('gross')],['Federal income tax',year('fit')],['Social Security',year('ss')],['Medicare',year('medicare')+year('additional')],['State income tax',year('state')]])}</div>
    ${Object.keys(r.leave[id]??{}).length?`<h3>Time off</h3>${table(['Kind',num('Before'),num('Earned'),num('Used'),num('Hours left')],Object.entries(r.leave[id]).map(([k,b])=>[timeOff[k],num(plain(b.before)),num(plain(b.earned)),num(plain(b.used)),num(plain(b.left))]))}`:''}
    <div class="actions">${btn('print','Print','outline')}</div></div>`,true)
}
function suggest() {
  const s=data.settings, last=data.runs.filter(r=>r.kind==='regular' && !r.undone).map(r=>r.end).sort().at(-1)
  let start=last?shift(last,1):data.today, end
  if(['weekly','biweekly'].includes(s.frequency)) {
    while(weekday(start)!==s.weekStart) start=shift(start,-1)
    if(!last) start=shift(start,s.frequency==='weekly'?-7:-14)
    end=shift(start,s.frequency==='weekly'?6:13)
  } else {
    if(s.frequency==='monthly') { start=start.slice(0,8)+'01'; end=monthEnd(start) }
    else if(start.slice(8)<'16') { start=start.slice(0,8)+'01'; end=start.slice(0,8)+'15' }
    else { start=start.slice(0,8)+'16'; end=monthEnd(start) }
  }
  let payday=shift(end,5)
  while([0,6].includes(weekday(payday))) payday=shift(payday,-1)
  return {start,end,payday}
}
function form(name,...args) {
  const id=Number(args[0]), e=person(id), r=run(id)
  const forms={
    employee:()=>[e?'Edit person':'Add person',(e?hidden('id',id):'')+input('Full name','name',e?.name,'required maxlength="100"')+input('Job title (optional)','title',e?.title,'maxlength="80"')+
      input('Employee number (optional)','number',e?.number,'maxlength="20"')+'<small>Use the number your time clock or payroll service has for this person. Don’t enter a Social Security number. Payroll never needs one.</small>'],
    pay() {
      const p=termNow(e,'pay')?.data
      let start=data.today
      while(weekday(start)!==data.settings.weekStart) start=shift(start,1)
      return ['Pay for '+esc(e.name),hidden('employee',id)+select('Paid by','kind',{hourly:'The hour, with overtime over 40 hours a week',salary:'A yearly salary, exempt from overtime'},p?.kind)+amount('Rate per hour, or salary per year','rate',p?.rate,'required')+day('Starts','starts',start)+
        '<small>Earlier payrolls keep the old rate. An hourly rate starts on the first day of a workweek.</small>']
    },
    tax() {
      const t=termNow(e,'tax')?.data
      return ['Taxes for '+esc(e.name),hidden('employee',id)+'<small>Copy these from a 2020 or later Form W-4.</small>'+select('Step 1(c) Filing status','status',filingStatuses,t?.status)+tick('Step 2(c) is ticked','step2',t?.step2)+
        amount('Step 3 Credits, for the year','credits',t?.credits)+amount('Step 4(a) Other income, for the year','other',t?.other)+amount('Step 4(b) Deductions, for the year','deductions',t?.deductions)+amount('Step 4(c) Extra tax each payday','extra',t?.extra)+
        tick('Claims exemption from federal income tax','exempt',t?.exempt)+'<h3>State income tax</h3>'+select('How much','stateMethod',{'':'Choose…',none:'None. The state has no income tax on wages',percent:'A percent of taxable wages',amount:'An amount from the state’s table'},t?.state.method??'')+
        `<div class="two">${input('State','stateName',t?.state.name,'maxlength="20"')}${input('Percent','statePercent',t?.state.percent?t.state.percent/1000:'','inputmode="decimal"')}</div>`+amount('Amount each payday','stateAmount',t?.state.amount)+
        '<small>Payroll doesn’t hold state tax tables. Look up the rate or amount with your state.</small>'+day('Starts','starts',t?data.today:data.today.slice(0,4)+'-01-01')]
    },
    leave() {
      const p=termNow(e,'leave')?.data??{}, any=Object.keys(p).length
      const part=(k,label)=>`<fieldset class="plan"><legend>${label}</legend>${tick('Track a balance',k,p[k] || !any && k==='pto')}
        ${amount('Hours left on the start day','x').replace('name="x"','name="'+k+'_balance"').replace('placeholder="0.00"',any && p[k]?'placeholder="Carry on from '+plain(e.leave[k]??0)+'"':'placeholder="0.00"')}
        <div class="two">${amount('Hours earned',k+'_earn',p[k]?.earn)}${select('How often',k+'_every',{payroll:'Each regular payroll',worked:'For hours worked'},p[k]?.worked?'worked':'payroll')}</div>
        <div class="two">${amount('For every … hours worked',k+'_worked',p[k]?.worked??3000)}${amount('Most they can keep (optional)',k+'_limit',p[k]?.limit)}</div></fieldset>`
      const last=data.runs.filter(r=>['approved','paid'].includes(r.status) && !r.undone && r.result.some(row=>row.employee===id)).map(r=>r.end).sort().at(-1)
      return ['Time off plan for '+esc(e.name),hidden('employee',id)+day('Starts','starts',last?shift(last,1):data.today)+part('pto','Paid time off')+part('sick','Sick leave')+
        '<small>Balances change when a payroll is approved. Your state may have its own rules for sick leave.</small>']
    },
    deduction:()=>['Deduction for '+esc(e.name),hidden('employee',id)+input('Name','name','','required maxlength="40" placeholder="Health plan"')+select('When it is taken','kind',deductionKinds,'after')+
      `<div class="two">${select('Worked out as','basis',{amount:'A fixed amount',percent:'A percent of gross pay'},'amount')}${input('Amount or percent','amount','','required inputmode="decimal"')}</div>`+amount('Yearly limit (optional)','limit')+'<small>Fixed amounts are taken from regular payrolls only. For a garnishment, work out the legal limit before you enter it.</small>'],
    opening() {
      const year=data.today.slice(0,4), old=e.openings[year]??{}
      return ['Amounts from before',hidden('employee',id)+select('Year','year',Object.fromEntries(data.supported.map(y=>[y,y])),year)+'<small>Moving here in the middle of a year? Copy the year-to-date amounts from the last pay stub, so yearly limits stay right.</small>'+
        '<div class="two">'+Object.entries(amountLabels).map(([k,l])=>amount(l,k,old[k])).join('')+'</div>']
    },
    run() {
      const p=suggest()
      return ['Start payroll',select('Kind','kind',{regular:'Regular payroll',extra:'Extra payroll, for late hours or a bonus'},'regular')+`<div class="two">${day('First day','start',p.start)}${day('Last day','end',p.end)}</div>`+day('Payday','payday',p.payday)+
        '<small>The payday decides which year’s tax rules apply.</small>','Start']
    },
    entry() {
      const who=person(Number(args[1])), entry=r.entries[who.id]??{}, pay=who.terms.find(t=>t.kind==='pay' && t.starts<=r.end)?.data
      const weeks=pay?.kind==='salary'?'':r.weeks.map(w=>{
        const old=entry.weeks?.find(x=>x.start===w)
        return `<div class="two" data-week="${w}">${amount('Hours, week of '+fmt(w),'hours',old?.hours)}${amount('Overtime set by state or policy','overtime',old?.overtime)}</div>`
      }).join('')+'<small>Enter all hours worked. Hours over 40 in a week become overtime by themselves.</small>'
      const off=`<div class="two">${Object.entries(timeOff).map(([k,l])=>amount(l+' hours'+(who.leave[k]===undefined?'':' ('+plain(who.leave[k])+' left)'),k,entry[k])).join('')}</div>`+(pay?.kind==='salary'?'<small>Time off is already in the salary. It only lowers the balance.</small>':'')
      return [esc(who.name),hidden('run',id)+hidden('employee',who.id)+`<p class="note">${payText(pay)}</p>`+weeks+off+
        (pay?.kind==='salary'?input('Salary for this period, if it’s different','salary',entry.salary===undefined?'':plain(entry.salary),'inputmode="decimal" placeholder="Usual amount"'):'')+
        `<div class="two">${amount('Bonus you chose to give','bonus',entry.bonus)}${amount('Bonus promised for work','workBonus',entry.workBonus)}</div>`+amount('Reimbursement, not taxed','reimbursement',entry.reimbursement)+
        '<small>A bonus promised for attendance, output or quality also raises overtime pay.</small>']
    },
    openings:()=>['Import amounts from before',select('Year','year',Object.fromEntries(data.supported.map(y=>[y,y])),data.today.slice(0,4))+'<p>Moving here in the middle of a year? Use a CSV file with one row per person: <b>Employee number</b> or <b>Employee name</b>, and <b>Gross pay</b>. Add any of these from the old system’s year-to-date report: <b>Wages for income tax</b>, <b>Federal income tax</b>, <b>Social Security wages</b>, <b>Social Security tax</b>, <b>Medicare wages</b>, <b>Medicare tax</b>, <b>Additional Medicare tax</b>, <b>Federal unemployment wages</b>, <b>State unemployment wages</b>, <b>State income tax</b>, <b>Retirement deferrals</b> and <b>Overtime premium</b>.</p><label>CSV file<input type="file" accept=".csv,text/csv" data-into="text"></label><label>Or paste the rows<textarea name="text" rows="7" required placeholder="Employee name,Gross pay,Federal income tax"></textarea></label><small>A column you leave out counts as zero. The file replaces amounts from before already entered for the people in it. Check one person against their last pay stub afterwards.</small>','Import'],
    hours:()=>['Import hours',hidden('run',id)+'<p>Use a CSV file with <b>Employee number</b> or <b>Employee name</b>, <b>Date</b> and <b>Hours</b>. <b>Overtime</b> and <b>Type</b> are optional.</p><label>CSV file<input type="file" accept=".csv,text/csv" data-into="text"></label><label>Or paste the rows<textarea name="text" rows="7" required placeholder="Employee number,Date,Hours"></textarea></label><small>Rows for the same week add up. They replace that person’s earlier hours in this payroll.</small>','Import'],
    register:()=>['Upload their register',hidden('run',id)+'<p>Use a CSV file with one row per person and the columns <b>Employee number</b>, <b>Gross pay</b> and <b>Net pay</b>. <b>Federal income tax</b>, <b>Social Security</b>, <b>Medicare</b>, <b>State income tax</b> and <b>Employer taxes</b> are optional.</p><label>CSV file<input type="file" accept=".csv,text/csv" data-into="text"></label><label>Or paste the rows<textarea name="text" rows="7" required></textarea></label>','Compare'],
    adopt:()=>['Use their amounts?',hidden('run',id)+'<p>The service pays people and files the taxes, so its amounts become the record. They replace the amounts worked out here.</p>','Use their amounts'],
    approve:()=>['Approve payroll #'+id+'?',hidden('run',id)+`<p>${r.result.length} people get ${money(r.totals.net)} on ${fmt(r.payday)}. An approved payroll can’t be changed, only reversed.</p>`,'Approve'],
    return:()=>[r.kind==='reversal'?'Withdraw reversal':'Return to draft',hidden('run',id)+input('Reason','note','','required maxlength="300"'),r.kind==='reversal'?'Withdraw':'Return'],
    discard:()=>['Delete this draft?',hidden('run',id)+'<p>The hours in it are lost.</p>','Delete draft'],
    paid:()=>['Mark as paid',hidden('run',id)+day('Paid on','day',r.payday<data.today?r.payday:data.today)+input('Check numbers or bank reference','reference','','required maxlength="80"')+'<small>Payroll doesn’t move money. Pay people first, then record it here.</small>'],
    reverse:()=>['Reverse payroll #'+id,hidden('run',id)+day('Date of the reversal','payday',data.today>r.payday?data.today:r.payday)+input('Reason','note','','required maxlength="300"')+'<p>This makes an opposite payroll that someone approves. It undoes the whole payroll in the records. Getting money back from people or the IRS is up to you.</p>','Prepare reversal'],
    deposit() {
      const d=data.deposits.find(x=>x.key===args.join(' '))
      return ['Record tax payment',hidden('key',d.key)+`<p>${taxName(d)}</p>`+amount('Amount paid','amount',d.left,'required')+day('Paid on','day',data.today)+input('Confirmation number','reference','','required maxlength="80"')]
    }
  }
  const [heading,body,save]=forms[name]()
  show(heading,wrap(name,body,save),['opening','leave'].includes(name))
}

function notice(text) {
  $('#notice').textContent=text
  clearTimeout(timer)
  timer=setTimeout(()=>$('#notice').textContent='',4000)
}
async function call(body) {
  const res=await fetch('/api',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:data?.version,...body})}:{})
  const reply=await res.json().catch(()=>({error:'Payroll is not answering. Is it still running?'}))
  if(res.status===401 && !body?.password && !body?.current) { data={user:null}; render() }
  if(res.status===409 && data?.user) await call()
  if(!res.ok) throw Error(reply.error)
  const {file,code,...rest}=reply
  data=rest
  if(file) {
    const link=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([file.text],{type:'text/csv'})),download:file.name})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  return code
}
async function act(body,message) {
  await call(body)
  render()
  if(message) notice(message)
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]')
  if(!button) return
  const [action,...args]=button.dataset.action.split(' ')
  try {
    if(action==='close') dialog.close()
    else if(action==='print') print()
    else if(action==='go') { page=args[0]; open=null; render(); scrollTo(0,0) }
    else if(action==='open') { page='Payrolls'; open=Number(args[0]); render(); scrollTo(0,0) }
    else if(action==='person') personPage(Number(args[0]))
    else if(action==='costReview') await reviewCosts(Number(args[0]))
    else if(action==='stub') stub(Number(args[0]),Number(args[1]))
    else if(action==='form') form(...args)
    else if(action==='account') accountPage()
    else if(action==='forgot') forgot()
    else if(action==='signin') render()
    else if(action==='recovery') recoveryForm()
    else if(action==='password' || action==='invite') show(action==='invite'?'Add account':'Change password',credentials(action))
    else {
      button.disabled=true
      if(action==='logout') { await act({action}) }
      else if(action==='toggle') { await act({action,login:args[0],active:args[1]==='1'}); accountPage() }
      else if(action==='export') await act({action,run:Number(args[0]),type:args[1]},'File saved to your downloads')
      else if(action==='taxJournal') await act({action:'export',deposit:Number(args[0])},'File saved to your downloads')
      else if(action==='year') await act({action:'export',year:args[0]},'File saved to your downloads')
      else if(action==='remind') await act({action,ref:args.join(' ')},'Task added in Workflow')
      else if(action==='do') {
        const [name,id]=args
        await act({action:name,...(name==='submit'?{run:Number(id)}:{id:Number(id)})},'Saved')
        if(name==='archive') dialog.close()
        if(name==='endDeduction') personPage(data.employees.find(e=>e.deductions.some(d=>d.id===Number(id))).id)
      }
    }
  } catch(e) {
    const alert=dialog.open && dialog.querySelector('[role=alert]')
    render()
    if(alert) alert.textContent=e.message
    else notice(e.message)
  } finally { button.disabled=false }
})
document.addEventListener('change',async event=>{
  const file=event.target.files?.[0]
  if(file && event.target.dataset.into) event.target.form.elements[event.target.dataset.into].value=await file.text()
})
document.addEventListener('submit',async event=>{
  event.preventDefault()
  const target=event.target, button=target.querySelector('button.primary')
  const body={}
  for(const [k,v] of new FormData(target)) if(!target.querySelector('[data-week]') || !['hours','overtime'].includes(k)) body[k]=v
  const weeks=[...target.querySelectorAll('[data-week]')]
  if(weeks.length) body.weeks=weeks.map(w=>({start:w.dataset.week,hours:w.querySelector('[name=hours]').value,overtime:w.querySelector('[name=overtime]').value}))
  button.disabled=true
  try {
    const before=new Set((data.runs??[]).map(r=>r.id))
    const code=await call(body)
    if(['run','reverse'].includes(body.action)) { page='Payrolls'; open=data.runs.find(r=>!before.has(r.id)).id }
    render()
    if(['pay','tax','leave','deduction','opening'].includes(body.action)) personPage(Number(body.employee))
    else if(body.action==='employee') personPage(Number(body.id)||Math.max(...data.employees.map(e=>e.id)))
    else if(code) codePage(code)
    else if(dialog.open) dialog.close()
    if(body.action==='recover') notice('Your password is changed. That recovery code no longer works')
    else if(!['login','setup','recovery'].includes(body.action)) notice('Saved')
  } catch(e) {
    const alert=target.querySelector('[role=alert]')
    if(alert.isConnected) alert.textContent=e.message
    else notice(e.message)
  } finally { button.disabled=false }
})
// After an update the suite restarts Payroll, which signs everyone out. Unsaved wages are never stored, so an open form makes it wait.
document.addEventListener('input',event=>{ if(data?.user && $('main').contains(event.target)) edited=true })
window.suiteEditor={busy:()=>edited || dialog.open && !!dialog.querySelector('form')}
window.addEventListener('suite-reconnected',()=>location.reload())
call().then(render).catch(e=>{ $('main').textContent=e.message })
