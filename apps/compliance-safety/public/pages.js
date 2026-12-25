// Injury log, training and chemical pages, and the forms that belong to them.
import {caseTypes,categories,logFor,outcomes,outsideStatus,recordable,results,severeKinds,severeStatus,signals,summaryFor,
  tally,trainingStatus,unchecked} from './rules.js'
import {roles} from './domain.js'

export const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const fmt=(d,full=false)=>new Date(d+'T12:00:00').toLocaleDateString('en-US',
  {month:full?'long':'short',day:'numeric',year:'numeric',weekday:full?'long':undefined})
const when=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
const pairs=(values,chosen,first)=>(first===undefined?'':`<option value="">${first}</option>`)+
  Object.entries(values).map(([k,v])=>`<option value="${esc(k)}"${k===chosen?' selected':''}>${esc(v)}</option>`).join('')
const byName=list=>Object.fromEntries([...list].sort((a,b)=>a.name.localeCompare(b.name)).map(i=>[i.id,i.name]))
const active=list=>list.filter(i=>!i.archived)
const heading=text=>`<h2 tabindex="-1" id="dialogTitle">${esc(text)}</h2>`
const yesNo=value=>pairs({yes:'Yes',no:'No'},value===undefined?'':value?'yes':'no','Choose')

// ---- Injury log
export function years(state) {
  return [...new Set([state.today.slice(0,4),...state.rows.filter(r=>r.case?.hurt).map(r=>r.case.date.slice(0,4)),
    ...state.library.years.map(y=>String(y.year))])].sort().reverse()
}
export function injuries(state,year) {
  const log=logFor(year,state.rows,state.library.people), hours=state.library.years.find(y=>String(y.year)===year)
  const sum=summaryFor(log,hours), waiting=unchecked(state.rows)
  const other=state.rows.filter(r=>r.case?.hurt&&!recordable(r)&&r.case.date.startsWith(year)).length
  const tile=(n,label)=>`<div><b>${n??'–'}</b>${label}</div>`
  return `${waiting.length?`<section class="pad noprint"><h2>Was anyone hurt?</h2>
    <p>Check each incident within 7 days of hearing about it.</p>
    ${waiting.map(r=>`<button data-id="${r.id}">${r.id} · ${esc(r.title)}</button>`).join(' ')}</section>`:''}
  <section><div class="tools"><label class="inline">Year <select id="year">${years(state).map(y=>
    `<option${y===year?' selected':''}>${y}</option>`).join('')}</select></label>
    <button data-form="year">Hours worked</button><button id="logCsv">↓ Log CSV</button><button id="print">Print</button></div>
  <div class="tiles">${tile(sum.G,'Deaths')}${tile(sum.H,'Cases with days away')}${tile(sum.I,'Cases with transfer or restriction')}${tile(sum.J,'Other recordable cases')}
    ${tile(sum.K,'Days away')}${tile(sum.L,'Days transferred or restricted')}${tile(sum.rate,'Cases per 100 workers')}${tile(sum.dart,'DART rate')}</div>
  ${log.length?`<div class="scroll"><table><thead><tr><th>Case</th><th>Employee</th><th>Date</th><th>Where and what</th><th>Outcome</th><th>Away</th><th>Restricted</th><th>Type</th></tr></thead>
    <tbody>${log.map(r=>`<tr><td><button class="link" data-id="${r.id}">${r.id}</button></td><td>${esc(r.name)}<small>${esc(r.job)}</small></td><td>${fmt(r.date)}</td>
    <td>${esc(r.description)}<small>${esc(r.place)}</small></td><td>${esc(outcomes[r.outcome])}</td><td>${r.away}</td><td>${r.restricted}</td><td>${categories[r.category]}</td></tr>`).join('')}</tbody></table></div>`
    :'<p class="empty">No recordable injuries or illnesses this year.</p>'}
  <p class="empty">${hours?`${hours.employees.toLocaleString()} employees worked ${hours.hours.toLocaleString()} hours. `:'Enter the hours worked to see rates. '}
    ${other?`${other} first aid or other case${other===1?' is':'s are'} kept off the log. `:''}Days stop counting at 180 a case.
    Use the totals to fill in OSHA Form 300A, which goes up from February 1 to April 30. This page is not the official form.</p></section>`
}
export function logCsv(state,year) {
  return [['Case','Employee','Job title','Date','Where','Description','Outcome','Death (G)','Days away (H)','Transfer or restriction (I)',
    'Other recordable (J)','Days away count (K)','Days restricted count (L)','Type (M)'],
  ...logFor(year,state.rows,state.library.people).map(r=>[r.id,r.name,r.job,r.date,r.place,r.description,outcomes[r.outcome],
    ...['G','H','I','J'].map(c=>r.column===c?'X':''),r.away,r.restricted,categories[r.category]])]
}
// The injury part of one incident record.
export function caseSection(row,state) {
  if(!state.user.injuries) return '<h3>Injury check</h3><p>Only people an owner chose can see whether someone was hurt.</p>'
  const c=row.case
  if(!c?.hurt) return `<h3>Injury check</h3><p>${c?'Nobody was hurt or made ill.':'Nobody has recorded yet whether someone was hurt.'}</p>
    <button data-form="case" data-record="${row.id}">${c?'Change':'Was anyone hurt?'}</button>`
  const person=state.library.people.find(p=>p.id===c.person)
  const settled={reported:s=>'Reported '+when(s.reported)+' · '+s.reference,exempt:s=>'No report needed: '+s.exempt,
    outside:()=>'No report needed. It came too long after the event.'}
  return `<h3>Injury details</h3><dl>${Object.entries({Employee:person?.name??'Not chosen',Date:fmt(c.date)+(c.time?', '+when(c.date+'T'+c.time).split(', ').at(-1):''),
    Outcome:outcomes[c.outcome],'Injury log':recordable(row)?'On the log'+(c.private?', name hidden':''):'Not on the log',
    'Days away':c.days_away||'',Restricted:c.days_restricted||'',Cause:c.cause}).filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${c.severe.map(s=>{
      const {state:st,due}=severeStatus(c,s)
      return `<p class="${['late','open'].includes(st)?'late':''}"><b>${severeKinds[s.kind]}</b>. ${esc(settled[st]?.(s)??(st==='late'?'The OSHA report was due ':'Report to OSHA by ')+when(due)+'. Call 1-800-321-6742.')}</p>
      ${['late','open'].includes(st)?`<button data-form="told" data-record="${row.id}" data-severe="${s.kind}">Record the OSHA report</button>`:''}`
    }).join('')}
    <button data-form="case" data-record="${row.id}">Edit injury details</button>
    ${c.severe.length<4?`<button data-form="severe" data-record="${row.id}">Add death, hospital stay, amputation or eye loss</button>`:''}`
}

// ---- Inspection checklists
export function checklistSection(row) {
  if(row.kind!=='Inspection') return ''
  const items=row.items??[], active=row.status!=='Closed'
  if(!active) return items.length?`<h3>Checklist</h3><dl class="results">${items.map(i=>`<dt><em class="${i.result}">${results[i.result]}</em></dt>
    <dd>${esc(i.text)}${i.note?`<small>${esc(i.note)}</small>`:''}</dd>`).join('')}</dl>`:''
  return `${items.length?`<h3>Checklist</h3><small>${tally(items)}</small><form data-draft="marks" data-record="${row.id}" data-id-record="${row.id}">
    ${items.map((item,i)=>`<fieldset class="wide check"><legend>${esc(item.text)}</legend>
      <select name="result-${i}" aria-label="Answer for ${esc(item.text)}">${pairs(results,item.result,'Choose')}</select>
      <input name="note-${i}" maxlength="200" value="${esc(item.note)}" placeholder="Note" aria-label="Note for ${esc(item.text)}">
      ${item.result==='problem'?`<button type="button" data-source="${row.id}" data-title="${esc(item.text)}">Add action</button>`:''}</fieldset>`).join('')}
    <button class="wide" value="marks">Save checklist</button></form>`:''}
    <details><summary>${items.length?'Change the checklist':'Add a checklist'}</summary><form data-draft="items" data-record="${row.id}" data-id-record="${row.id}">
    <label class="wide">One item per line<textarea name="items" maxlength="5000" rows="6" required>${esc(items.map(i=>i.text).join('\n'))}</textarea></label>
    <button class="wide" value="items">Save items</button></form></details>`
}

// ---- Training
const trainingLabel={current:'Current',expiring:'Expires',expired:'Expired',missing:'Missing',none:'Not needed'}
// The Training app's own list, read only, in place of the one kept here.
function trainingApp({outside,today}) {
  if(!outside) return '<section><p class="empty">Reading the Training app…</p></section>'
  if(outside.issue) return `<section><p class="empty">${esc(outside.issue)} The records kept here are not shown while the Training app is connected.</p></section>`
  const {url,courses}=outside, people=[...outside.people].sort((a,b)=>a.name.localeCompare(b.name))
  return `<section><div class="tools"><span class="inline">From Continuing Education &amp; Training</span><a href="${esc(url)}" target="_blank" rel="noreferrer">Open Training</a></div>
  ${people.length&&courses.length?`<div class="scroll"><table><thead><tr><th>Person</th>${courses.map(c=>`<th>${esc(c.name)}</th>`).join('')}</tr></thead><tbody>
    ${people.map(p=>`<tr><td>${esc(p.name)}</td>${courses.map(c=>{
      const s=outsideStatus(p,c.id,today)
      return `<td><em class="${s.state}">${trainingLabel[s.state]}</em>${s.date?`<small>${fmt(s.expires??s.date)}</small>`:''}</td>`
    }).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="empty">The Training app has no people or courses yet.</p>'}
  <p class="empty">Change courses and record training there. People you add here are only for the injury log.
    <button data-form="person">Add person</button></p></section>`
}
export function training(state) {
  if(state.linked) return trainingApp(state)
  const {library,today}=state
  const people=active(library.people).sort((a,b)=>a.department.localeCompare(b.department)||a.name.localeCompare(b.name))
  const courses=active(library.courses)
  return `<section><div class="tools"><button class="primary" data-form="certificate">＋ Record training</button>
    <button data-form="person">Add person</button><button data-form="course">Add course</button></div>
  ${people.length&&courses.length?`<div class="scroll"><table><thead><tr><th>Person</th>${courses.map(c=>`<th><button class="link" data-form="course" data-record="${c.id}">${esc(c.name)}</button>
    <small>${c.months?'Every '+c.months+' months':'Does not expire'}</small></th>`).join('')}</tr></thead><tbody>
    ${people.map(p=>`<tr><td><button class="link" data-form="person" data-record="${p.id}">${esc(p.name)}</button><small>${esc(p.job)} · ${esc(p.department)}</small></td>
    ${courses.map(c=>{
      const s=trainingStatus(p,c,library.certificates,today), badge=`<em class="${s.state}">${trainingLabel[s.state]}</em>`
      return `<td>${s.id?`<button class="link" data-form="void" data-record="${s.id}" aria-label="${esc(p.name+', '+c.name+': '+trainingLabel[s.state])}">${badge}</button><small>${s.expires?fmt(s.expires):fmt(s.date)}</small>`:badge}</td>`
    }).join('')}</tr>`).join('')}</tbody></table></div>`
    :`<p class="empty">Add ${people.length?'a course':courses.length?'a person':'the people who work here and the courses they need'} to see who is current.</p>
      <p class="empty">${[...people.map(p=>[p,'person']),...courses.map(c=>[c,'course'])].map(([i,kind])=>
        `<button data-form="${kind}" data-record="${i.id}">${esc(i.name)}</button>`).join(' ')}</p>`}</section>`
}

// ---- Chemicals
export function chemicals({library}) {
  const list=active(library.chemicals).sort((a,b)=>a.name.localeCompare(b.name))
  return `<section><div class="tools"><button class="primary" data-form="chemical">＋ Add chemical</button></div>
  ${list.length?`<div class="scroll"><table><thead><tr><th>Product</th><th>Kept</th><th>Label</th><th>Hazards</th><th>Safety data sheet</th></tr></thead><tbody>
    ${list.map(c=>`<tr><td><button class="link" data-form="chemical" data-record="${c.id}">${esc(c.name)}</button><small>${esc(c.maker)}</small></td>
    <td>${esc(c.place)}<small>${esc(c.amount)}</small></td><td><em class="${c.signal}">${signals[c.signal]}</em></td><td>${esc(c.hazards)}</td>
    <td>${!c.sheet?'<em class="missing">Missing</em>':/^https?:\/\/\S+$/.test(c.sheet)?`<a href="${esc(c.sheet)}" target="_blank" rel="noreferrer">Open sheet</a>`:esc(c.sheet)}</td></tr>`).join('')}</tbody></table></div>`
    :'<p class="empty">List the hazardous products on site and where each safety data sheet is kept.</p>'}</section>`
}

// ---- Accounts
export function signIn(setup,login='') {
  return `<h2 id="gateTitle">${setup?'Create the owner account':'Sign in'}</h2>
    ${setup?'<p>The owner sees everything and decides who else can sign in, and who can see injuries. Your records stay as they are.</p>':''}
    <form><label class="wide">Username<input name="login" value="${esc(login)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="48" required></label>
    <label class="wide">Password<input name="password" type="password" autocomplete="${setup?'new-password':'current-password'}" maxlength="256" ${setup?'minlength="12" ':''}required></label>
    ${setup?`<label class="wide">Password again<input name="again" type="password" autocomplete="new-password" maxlength="256" required></label>
    <small class="wide">At least 12 characters. Then make a recovery code, in case you forget it.</small>`:''}
    <button class="wide primary" value="${setup?'setup':'login'}">${setup?'Create account':'Sign in'}</button></form><p role="alert"></p>${setup?'':'<button class="link" data-gate="forgot">Forgot your password?</button>'}`
}
export function recover(login='') {
  return `<h2 id="gateTitle">Forgot your password?</h2>
    <p>An owner can set a new password for you. An owner with a recovery code can choose a new one here.</p>
    <form><label class="wide">Username<input name="login" value="${esc(login)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="48" required></label>
    <label class="wide">Recovery code<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40" required></label>
    <label class="wide">New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="256" required></label>
    <small class="wide">At least 12 characters.</small>
    <button class="wide primary" value="recover">Save and sign in</button></form><p role="alert"></p><button class="link" data-gate="signin">Back to sign-in</button>`
}
// Only another owner or a recovery code helps an owner who forgets the password.
export const alone=({demo,user,team,recovery})=>!demo && user.role==='owner' && !recovery && team.filter(p=>p.active && p.role==='owner').length===1
const madeOn=recovery=>new Date(recovery).toLocaleDateString()
export function recoveryCode(code,login) {
  return heading('Your recovery code')+`<p class="code">${esc(code)}</p>
    <p>Write it down with your username, <b>${esc(login)}</b>, and lock it away. Anyone who has both can sign in as you and read the injury log.</p>
    <p>It works once and is not shown again. Don’t keep it on this computer.</p><button class="primary" id="written">I wrote it down</button>`
}
const newPassword=label=>`<label>${label}<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="256" required></label>`
export function account({user,team,recovery}) {
  return heading('Account')+`<dl><dt>Signed in</dt><dd>${esc(user.login)}</dd><dt>Can see</dt><dd>${roles[user.role]}</dd></dl>
    <button data-account="logout">Sign out</button>
    <details><summary>Change my password</summary><form data-account="password">
    <label>Current password<input name="current" type="password" autocomplete="current-password" maxlength="256" required></label>
    ${newPassword('New password')}<button class="wide primary">Change password</button></form></details>
    ${user.role==='owner'?`<details ${recovery?'':'open'}><summary>Recovery code</summary><form data-account="recovery">
    <p class="wide">${recovery?`Made ${madeOn(recovery)}. It works once. A new code replaces it.`:'You have none yet. It lets you back in if you forget your password. Without a code or a second owner, nobody can.'}</p>
    <label class="wide">Your password<input name="current" type="password" autocomplete="current-password" maxlength="256" required></label>
    <button class="wide primary">${recovery?'Make a new code':'Make a code'}</button></form></details>
    <h3>People</h3>${team.map(p=>`<article><b>${esc(p.login)}</b><small>${p.active?roles[p.role]:'Switched off'}</small>
      ${p.login===user.login?'':`<details><summary>Change ${esc(p.login)}</summary>
      <form data-account="access" data-login="${esc(p.login)}">${pickOne('Can see','role',pairs(roles,p.role))}<button>Save access</button></form>
      <form data-account="reset" data-login="${esc(p.login)}">${newPassword('New password')}<button>Set password</button></form>
      <button data-account="toggle" data-login="${esc(p.login)}" data-active="${p.active?'':'yes'}">${p.active?'Switch off':'Switch on'}</button></details>`}</article>`).join('')}
    <details><summary>Add someone</summary><form data-account="invite">
    <label>Username<input name="login" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="48" required></label>
    ${newPassword('First password')}${pickOne('Can see','role',pairs(roles,'member'),'class="wide"')}
    <button class="wide primary">Add account</button></form></details>`:''}`
}

// ---- Forms. Injury forms have no data-draft, so health details stay out of draft storage.
const input=(label,name,value='',extra='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`
const area=(label,name,value='',extra='')=>`<label class="wide">${label}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`
const pickOne=(label,name,html,extra='')=>`<label ${extra}>${label}<select name="${name}">${html}</select></label>`
const buttons=(action,label,archive)=>`<div class="wide actions"><button class="primary" value="${action}">${label}</button>
  ${archive?`<button value="archive" formnovalidate>${archive}</button>`:''}</div>`
const formTag=(record,draft)=>`<form data-id-record="${record??''}"${draft?` data-draft="${draft}" data-record="${record??''}"`:''}>`

export const forms={
  case(state,id) {
    const row=state.rows.find(r=>r.id===id), c=row.case?.hurt?row.case:{}
    return heading('Injury check, '+id)+`${formTag(id)}
    ${pickOne('Was anyone hurt or made ill?','hurt',yesNo(row.case?.hurt),'class="wide"')}
    <div class="wide sub" data-when="hurt=yes">
    ${pickOne('Injury or illness','type',pairs(caseTypes,c.type))}
    ${pickOne('Employee','person',pairs(byName(state.library.people.filter(p=>!p.archived||p.id===c.person)),c.person,'Choose'))}
    ${input('Date it happened','date',c.date??row.occurred,`type="date" max="${state.today}"`)}
    ${input('Time, if known','time',c.time,'type="time"')}
    ${pickOne('Was it caused or made worse by work?','work_related',yesNo(c.work_related))}
    ${pickOne('Is it a new case?','new_case',yesNo(c.new_case))}
    ${pickOne('Most serious outcome','outcome',pairs(outcomes,c.outcome,'Choose'),'class="wide"')}
    ${pickOne('Kind of illness','category',pairs(Object.fromEntries(Object.entries(categories).slice(1)),c.category,'Choose'),'class="wide" data-when="type=illness"')}
    ${input('Days away so far','days_away',c.days_away??0,'inputmode="numeric"')}
    ${input('Days restricted so far','days_restricted',c.days_restricted??0,'inputmode="numeric"')}
    <label class="wide">Injury log description<input name="log_text" maxlength="300" value="${esc(c.log_text)}" placeholder="Body part, injury and what caused it"></label>
    ${area('Cause (optional)','cause',c.cause,'maxlength="1200"')}
    ${pickOne('Hide the name on the log?','private',yesNo(c.private??false),'class="wide"')}
    <small class="wide">OSHA requires this for some cases, such as sexual assault, mental illness and needlestick injuries, and when an employee with an illness asks for it.</small></div>
    ${row.case?.hurt?`<label class="wide" data-when="hurt=no">Why this changed<input name="reason" maxlength="500"></label>`:''}
    <small class="wide">Only people with injury access see this in the app. Leave out medical details the log does not need.</small>
    ${buttons('case','Save injury check')}</form>`
  },
  severe(state,id) {
    const row=state.rows.find(r=>r.id===id)
    return heading('Add a severe event')+`${formTag(id)}
    ${pickOne('What happened','severe',pairs(Object.fromEntries(Object.entries(severeKinds).filter(([k])=>!row.case.severe.some(s=>s.kind===k))),undefined,'Choose'),'class="wide"')}
    ${input('When it happened','happened',row.case.date+'T'+(row.case.time||'00:00'),'type="datetime-local" required')}
    ${input('When you learned of it','learned','','type="datetime-local" required')}
    <small class="wide">OSHA must hear about a death within 8 hours, and about the others within 24 hours, of when you learned of it.</small>
    ${buttons('severe','Add to record')}</form>`
  },
  told(state,id,kind) {
    return heading('OSHA report: '+severeKinds[kind])+`${formTag(id)}<input type="hidden" name="severe" value="${kind}">
    ${pickOne('Was OSHA told?','answer',pairs({yes:'Yes, it was reported',no:'No report is needed'},'yes'),'class="wide"')}
    <label class="wide" data-when="answer=yes">When<input name="reported" type="datetime-local"></label>
    ${input('Who you spoke to, reference, or why none is needed','reference','','class="wide" maxlength="200" required')}
    <small class="wide">Call 1-800-321-6742, call the nearest OSHA office, or report at osha.gov. State programs may have other rules.</small>
    ${buttons('told','Save')}</form>`
  },
  person(state,id) {
    const p=state.library.people.find(i=>i.id===id)??{}
    return heading(p.id?p.name:'Add person')+`${formTag(id,'person')}${input('Name','name',p.name,'maxlength="80" required')}
    ${input('Job title','job',p.job,'maxlength="80" required')}${input('Department','department',p.department,'maxlength="60" required')}
    ${buttons('person','Save person',p.id&&!p.archived&&'No longer works here')}</form>`
  },
  course(state,id) {
    const c=state.library.courses.find(i=>i.id===id)??{departments:[]}
    return heading(c.id?c.name:'Add course')+`${formTag(id,'course')}<label class="wide">Course<input name="name" maxlength="100" required value="${esc(c.name)}"></label>
    ${input('Months until it expires (0 for never)','months',c.months??12,'inputmode="numeric" required')}
    ${input('Departments that need it (blank for everyone)','departments',c.departments.join(', '),'maxlength="400" placeholder="Warehouse, Paint"')}
    ${buttons('course','Save course',c.id&&!c.archived&&'Stop using')}</form>`
  },
  certificate(state) {
    const people=active(state.library.people).sort((a,b)=>a.name.localeCompare(b.name))
    return heading('Record training')+(people.length&&active(state.library.courses).length?`${formTag()}
    ${pickOne('Course','course',pairs(byName(active(state.library.courses))),'class="wide"')}
    ${input('Training date','date',state.today,`type="date" max="${state.today}" required`)}${input('Trainer','trainer','','maxlength="100" required')}
    <fieldset class="wide"><legend>Who was trained</legend>${people.map(p=>`<label class="tick"><input type="checkbox" name="people" value="${p.id}">${esc(p.name)}</label>`).join('')}</fieldset>
    ${buttons('certificate','Save training')}</form>`:'<p>Add a person and a course first.</p>')
  },
  void(state,id) {
    const {library}=state, c=library.certificates.find(i=>i.id===id), name=(list,key)=>esc(list.find(i=>i.id===key)?.name)
    return heading('Training record '+id)+`<dl><dt>Person</dt><dd>${name(library.people,c.person)}</dd><dt>Course</dt><dd>${name(library.courses,c.course)}</dd>
    <dt>Date</dt><dd>${fmt(c.date)}</dd><dt>Trainer</dt><dd>${esc(c.trainer)}</dd></dl>
    <details><summary>Remove a mistaken record</summary>${formTag(id)}<label class="wide">Reason<input name="note" maxlength="500" required></label>${buttons('void','Remove record')}</form></details>`
  },
  chemical(state,id) {
    const c=state.library.chemicals.find(i=>i.id===id)??{}
    return heading(c.id?c.name:'Add chemical')+`${formTag(id,'chemical')}${input('Product name on the label','name',c.name,'maxlength="120" required')}
    ${input('Maker','maker',c.maker,'maxlength="100" required')}${input('Where it is kept','place',c.place,'maxlength="100" required')}
    ${input('Amount (optional)','amount',c.amount,'maxlength="60"')}${pickOne('Signal word on the label','signal',pairs(signals,c.signal),'class="wide"')}
    ${area('Hazards on the label (optional)','hazards',c.hazards,'maxlength="500"')}
    <label class="wide">Where the safety data sheet is<input name="sheet" maxlength="500" value="${esc(c.sheet)}" placeholder="Binder and tab, folder, or web link"></label>
    ${buttons('chemical','Save chemical',c.id&&!c.archived&&'No longer on site')}</form>`
  },
  year(state,year) {
    const y=state.library.years.find(i=>String(i.year)===year)??{}
    return heading('Hours worked in '+year)+`${formTag()}<input type="hidden" name="year" value="${esc(year)}">
    ${input('Average number of employees','employees',y.employees,'inputmode="numeric" required')}
    ${input('Total hours worked','hours',y.hours,'inputmode="numeric" required')}${buttons('year','Save hours')}</form>`
  }
}
