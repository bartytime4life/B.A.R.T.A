import {status,earned,csv,qualified,everyone,managerActions} from './domain.js'
import {types,programs,lessonFor} from './programs.js'
const $=s=>document.querySelector(s)
const dialog=$('dialog')
let sessionTimer
let data,page='Overview',filter='',query='',timer
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(s,long=false)=>s?new Date(s+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(long||!s.startsWith(year())?{year:'numeric'}:{})}):'—'
const year=()=>data.today.slice(0,4)
const person=id=>data.people.find(x=>x.id===id)
const course=id=>data.courses.find(x=>x.id===id)
const paths={
  Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Assignments:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6',
  People:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 7M17 15q5 1 4 6',
  Courses:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  Library:'M4 3h4v18H4zM10 3h4v18h-4zM16 5l4-1 3 16-4 1z',
  Matrix:'M3 4h18v16H3zM3 9h18M9 4v16M12 14l2 2 4-4',
  History:'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
  Overdue:'M12 3 2 21h20zM12 10v4m0 3v.2',
  'Due soon':'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18',
  Current:'M21 12a9 9 0 1 1-9-9q3 0 5 1M8 11l4 4 9-10',
  plus:'M12 5v14M5 12h14',export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
}
const icon=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const entries=['record','review','assign','person','course','class','adopt']
function allowed(action){
  const role=data?.user?.role
  return managerActions.includes(action)?role==='manager':!entries.includes(action) || ['manager','member'].includes(role)
}
const learner=()=>data?.user?.role==='learner'
const btn=(action,label,cls='')=>!allowed(action.split(':')[0])?'':`<button type="button" class="${cls}" data-action="${action}">${label}</button>`
const name=p=>`<span class="identity"><i>${esc(p.name.split(/\s+/).slice(0,2).map(s=>s[0]).join(''))}</i><span>${esc(p.name)}<small>${esc(p.role)} · #${p.id}</small></span></span>`
const table=(heads,rows,empty='No matching records.',labels=heads)=>rows.length?`<div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((cell,index)=>'<td data-label="'+labels[index]+'">'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:`<p class="empty">${empty}</p>`
const states=['Overdue','Due soon','Assigned','Current','Ended']
const badge=a=>`<span class="badge s${states.indexOf(status(a,data.today))}">${status(a,data.today)}</span>`
const progress=p=>{
  const h=earned(data.records,p.id,year())
  return `<span>${h}${p.goal?' / '+p.goal:''} h</span> ${p.goal?`<progress max="${p.goal}" value="${h}"></progress>`:'<small>No goal</small>'}`
}
function rows(){
  if(page==='Library') return programs.filter(p=>(!filter || !p.types || p.types.includes(filter)) &&
    [p.name,p.who,p.basis,...p.lessons.map(l=>l[0])].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a,b)=>filter?!a.types-!b.types:0)
  const set={Overview:'assignments',Assignments:'assignments',Courses:'courses',People:'people',Matrix:'people',History:'records'}[page]
  return data[set].filter(r=>{
    if(page==='Overview') return states.indexOf(status(r,data.today))<2
    if(page==='Assignments' && (filter?status(r,data.today)!==filter:r.ended)) return false
    if(page==='People' || page==='Courses') if(!!r.archived!==(filter==='Archived')) return false
    if(page==='Matrix' && (r.archived || filter && r.role.toLowerCase()!==filter.toLowerCase())) return false
    return [r.name,r.role,r.company,r.evidence,r.instructor,r.outcome,r.voided&&'Voided',person(r.person)?.name,person(r.person)?.company,course(r.course)?.name,'#'+(r.person||r.id)].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  })
}
function taskLabel(id){
  const task=data.workflow.tasks?.find(t=>t.assignment===id)
  return task?'Workflow #'+task.task:''
}
function assignments(list,full=page!=='Overview'){
  return table(['Learner','Course','Due date','Status','Action'],list.map(a=>[
    btn('profile:'+a.person,name(person(a.person)),'plain'),esc(course(a.course).name)+'<small>'+(a.ended?esc(a.ended):!a.passed?'Initial training':a.due?'Renewal':'Completed')+'</small>',
    a.ended?'—':fmt(a.due),badge(a)+(data.workflow.enabled && !a.ended?`<small data-task="${a.id}" aria-live="polite">${taskLabel(a.id)}</small>`:''),'<span class="actions">'+(a.ended?'':btn('record:'+a.id,'Record','outline'))+(!full?'':btn('change:'+a.id,a.ended?'Reopen':'Change','outline'))+'</span>'
  ]),!data.people.length?'Add a person and a course to start assigning training.':page==='Overview'?'No deadlines in the next 30 days or earlier.':'No assignments in this view.')
}
function history(list){
  const named=!learner()
  return table(['Date',...(named?['Learner']:[]),'Course','Result','CE hours','Instructor','Evidence','Renew by'],list.map(r=>[
    fmt(r.day,true),...(named?[esc(person(r.person).name)+' #'+r.person]:[]),esc(course(r.course).name),r.voided?'<s>'+r.outcome+'</s><small>Voided. '+esc(r.voided)+'</small>':r.outcome+btn('void:'+r.id,'Void','link small'),
    r.voided?0:r.hours,esc(r.instructor),esc(r.evidence),r.voided?'—':fmt(r.renewal,true)
  ]),'No assessments in this view.')
}
const active=id=>data.assignments.filter(a=>!a.ended && a.course===id)
// One row per learner, one column per course that somebody has to take.
function matrix(){
  const list=rows()
  const taken=data.courses.filter(c=>!c.archived && active(c.id).some(a=>list.some(p=>p.id===a.person)))
  const cells=new Map(data.assignments.filter(a=>!a.ended).map(a=>[a.person+':'+a.course,a]))
  return {list,taken,cell:(p,c)=>cells.get(p.id+':'+c.id)}
}
function standing(a){
  if(!a) return ''
  if(qualified(a,data.today)) return a.due?'Until '+fmt(a.due):'No expiry'
  return (a.passed?'Expired ':'Due ')+fmt(a.due)
}
function matrixTable(){
  const {list,taken,cell}=matrix()
  if(!taken.length) return '<p class="empty">Assign training to see who is qualified for what.</p>'
  const count=c=>list.filter(p=>{const a=cell(p,c);return a && qualified(a,data.today)}).length
  const heads=['Learner',...taken.map(c=>btn('roster:'+c.id,esc(c.name)+'<small>'+count(c)+' qualified</small>','plain'))]
  return '<div class="matrix">'+table(heads,list.map(p=>[btn('profile:'+p.id,name(p),'plain'),...taken.map(c=>{
    const a=cell(p,c)
    if(!a) return '<span class="none">—</span>'
    const ok=qualified(a,data.today)
    return `<span class="cell s${states.indexOf(status(a,data.today))}"><b>${ok?'✓':'✕'}<span class="sr">${ok?'Qualified':'Not qualified'}</span></b>${standing(a)}</span>`
  })]),undefined,['Learner',...taken.map(c=>esc(c.name))])+'</div>'
}
function requirements(){
  const list=data.requirements
  return `<section class="panel"><header><div><h2>Required by role</h2><small>People with the role are assigned these courses automatically, including new hires.</small></div>
    ${btn('require','Add requirement','outline')}</header>${table(['Role','Course','Time to finish',''],list.map(r=>[esc(r.role),esc(course(r.course).name)+(course(r.course).archived?'<small>Archived</small>':''),
      r.days+' days',btn('unrequire:'+r.id,'Remove','outline')]),'No required courses yet.')}</section>`
}
const renews=days=>days?'Every '+days+' days':'One time'
// A program and its course are linked by title.
const programCourse=p=>data.courses.find(c=>c.name.toLowerCase()===p.name.toLowerCase())
const adopt=p=>{
  const c=programCourse(p)
  return c?`<span class="badge s${c.archived?4:3}">${c.archived?'Archived course':'In Courses'}</span>`:btn('adopt:'+programs.indexOf(p),'Add to Courses','outline')
}
function library(list){
  return table(['Program','Basis','CE hours','Renewal',''],list.map(p=>[
    btn('program:'+programs.indexOf(p),esc(p.name)+'<small>'+esc(p.who)+'</small>','plain title'),p.basis,p.hours,renews(p.days),adopt(p)
  ]),'No programs match.')
}
// Learners see the questions and answer them. Everyone else sees the model answers too.
function questions(p){
  if(!learner()) return `<h3>Questions and answers</h3><ol>${p.quiz.map(([q,a])=>`<li>${esc(q)}<small>${esc(a)}</small></li>`).join('')}</ol>`
  const a=data.assignments.find(a=>lessonFor(course(a.course).name)===p)
  const last=data.answers.find(s=>s.assignment===a.id)
  const list=`<ol>${p.quiz.map(([q])=>`<li>${esc(q)}</li>`).join('')}</ol>`
  if(last && !last.outcome) return `<h3>Questions</h3>${list}<p><b>Sent ${sent(last)}.</b> Your answers are waiting for review.</p>${btn('answers:'+last.id,'See your answers','outline')}`
  if(a.ended || status(a,data.today)==='Current') return `<h3>Questions</h3>${list}`
  return `<h3>Questions</h3>${last?.outcome==='Needs retry'?`<p><b>Try again.</b> ${esc(last.note)}</p>`:''}
    <p>Answer in your own words. Someone reads them and does the practical check with you before it counts as passed.</p>
    <form><input type="hidden" name="action" value="answer"><input type="hidden" name="assignment" value="${a.id}">
    ${p.quiz.map(([q],i)=>`<label>${i+1}. ${esc(q)}<textarea name="answers" rows="3" maxlength="1000" required></textarea></label>`).join('')}
    <div role="alert"></div><button class="primary">Send answers</button></form>`
}
const sent=s=>new Date(s.at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const answered=s=>`<ol class="answers">${s.work.map(([q,a,model])=>`<li>${esc(q)}<p>${esc(a)}</p>${model?`<small>Model answer: ${esc(model)}</small>`:''}</li>`).join('')}</ol>`
const answerCourse=s=>data.assignments.find(a=>a.id===s.assignment)
function waiting(){
  return data.answers.filter(s=>!s.outcome && !['Ended','Current'].includes(status(answerCourse(s),data.today))).reverse()
}
function reviews(){
  const list=allowed('review')?waiting():[]
  return list.length?`<section class="panel"><header><div><h2>Answers to review</h2><small>From learners, oldest first</small></div></header>
    ${table(['Learner','Course','Sent',''],list.map(s=>{const a=answerCourse(s);return [btn('profile:'+a.person,name(person(a.person)),'plain'),esc(course(a.course).name),sent(s),btn('review:'+s.id,'Review','outline')]}))}</section>`:''
}
function answerList(p){
  const list=data.answers.filter(s=>answerCourse(s).person===p.id)
  return list.length?'<h3>Lesson answers</h3>'+table(['Sent','Course','Result',''],list.map(s=>[sent(s),esc(course(answerCourse(s).course).name),
    s.outcome?s.outcome+(s.note?'<small>'+esc(s.note)+'</small>':''):'Waiting for review',btn('answers:'+s.id,'Open answers','outline')])):''
}
function lesson(p){
  return `<p>${esc(p.who)} · ${p.hours} h · ${renews(p.days)}</p>
    <div class="actions">${learner()?'':adopt(p)}${btn('print','Print lesson','outline')}</div>
    <div class="lesson"><p><b>${p.basis}.</b> ${esc(p.rule)}${p.url?` <a href="${esc(p.url)}" target="_blank" rel="noreferrer">Source ↗</a>`:''}</p>
    ${p.lessons.map(([title,text],i)=>`<h3>${i+1}. ${esc(title)}</h3><p>${esc(text)}</p>`).join('')}
    <h3>Practical check</h3><p>${esc(p.check)}</p>
    ${questions(p)}
    ${learner()?'':'<small>Starter content. Add your own procedures, contacts and state rules, and have someone qualified review it before use.</small>'}</div>`
}
function results(){
  if(page==='Library') return library(rows())
  if(page==='Matrix') return matrixTable()
  const list=rows()
  if(page==='People') return table(['Learner','Company',year()+' CE hours','Courses',''],list.map(p=>[name(p),esc(p.company)||'Employee',progress(p),data.assignments.filter(a=>!a.ended && a.person===p.id).length,btn('profile:'+p.id,'Transcript','outline')]))
  if(page==='Courses') return table(['Course','CE hours','Renewal','Learners',''],list.map(c=>[btn('roster:'+c.id,esc(c.name),'plain title'),c.hours,renews(c.days),active(c.id).length,c.archived?btn('restore:course-'+c.id,'Restore','outline'):'<span class="actions">'+btn('assign:'+c.id,'Assign','outline')+btn('class:'+c.id,'Record class','outline')+'</span>']))
  if(page==='History') return history(list)
  return assignments(list)
}
function overview(){
  const cards=states.slice(0,4).map((s,i)=>btn('filter:'+s,`<span class="s${i}">${icon(s==='Assigned'?'Assignments':s)}</span><span>${s}<strong>${data.assignments.filter(a=>status(a,data.today)===s).length}</strong></span>`,'metric')).join('')
  return `<div id="integration-warning" role="alert" ${data.integrationWarning?'':'hidden'}>
    <div><strong>Automatic Workflow test failed</strong>
    <p>Training tasks may be out of sync with Workflow.${data.integration?'':' Ask a Training manager to check the connection.'}</p></div>
    ${data.integration?btn('account','Review test result','outline'):''}
  </div>
  <section class="metrics">${cards}</section>
  ${reviews()}
  <section class="panel"><header><div><h2>Needs attention</h2><small>Overdue or due within 30 days</small></div>${btn('Assignments','All assignments →','link')}</header>${results()}</section>
  <div class="pair"><section class="panel"><header><h2>Education hours · ${year()}</h2>${btn('People','People →','link')}</header>
  ${data.people.filter(p=>!p.archived).slice(0,4).map(p=>btn('profile:'+p.id,name(p)+'<span>'+progress(p)+'</span>','line')).join('')||'<p class="empty">No learners yet.</p>'}</section>
  <section class="panel"><header><h2>Recent assessments</h2>${btn('History','History →','link')}</header>
  ${data.records.filter(r=>!r.voided).slice(0,4).map(r=>`<div class="line"><span>${esc(course(r.course).name)}<small>${esc(person(r.person).name)} · ${fmt(r.day)}</small></span>${r.outcome==='Passed'?r.hours+' h':r.outcome}</div>`).join('')||'<p class="empty">No assessments yet.</p>'}</section></div>`
}
// One learner's hours, courses and history. The dialog and a learner's own page share it.
function transcript(p){
  const mine=data.assignments.filter(a=>a.person===p.id)
  const changes=data.changes.filter(c=>mine.some(a=>a.id===c.assignment))
  const records=data.records.filter(r=>r.person===p.id)
  const earlier=[...new Set(records.map(r=>r.day.slice(0,4)))].filter(y=>y!==year())
  return `<h3>${year()} education hours</h3>${progress(p)}
    ${earlier.length?'<p>Earlier years: '+earlier.map(y=>y+' · '+earned(data.records,p.id,y)+' h').join(', ')+'</p>':''}
    <h3>${learner()?'Courses':'Assignments'}</h3>${learner()?ownCourses(mine):assignments(mine,true)}
    <h3>Assessment history</h3>${history(records)}${answerList(p)}${changes.length?'<h3>Corrections and changes</h3>'+table(['Date','Course','Change',...(learner()?[]:['By'])],changes.map(c=>[
      new Date(c.at).toLocaleDateString(),esc(course(mine.find(a=>a.id===c.assignment).course).name),esc(c.detail),...(learner()?[]:[esc(c.actor)])])):''}
    ${btn('print','Print transcript','primary')}`
}
function ownCourses(list){
  return table(['Course','Due date','Last pass','Status','Lesson'],list.map(a=>{
    const c=course(a.course),lesson=programs.findIndex(p=>p.name.toLowerCase()===c.name.toLowerCase())
    return [esc(c.name)+'<small>'+(a.ended?esc(a.ended):renews(c.days))+'</small>',a.ended?'—':fmt(a.due),fmt(a.passed),badge(a),lesson<0?'—':btn('program:'+lesson,'Open lesson','outline')+(data.answers.some(s=>s.assignment===a.id && !s.outcome)?'<small>Answers sent</small>':'')]
  }),'No training is assigned to you.')
}
function ownPage(){
  const p=data.people[0]
  const late=data.assignments.filter(a=>status(a,data.today)==='Overdue').length,soon=data.assignments.filter(a=>status(a,data.today)==='Due soon').length
  return `<header><div><div class="eyebrow">Continuing education &amp; training</div><h1>My training</h1>
    <small>${esc(p.name)} · ${esc(p.role)} · #${p.id} · ${fmt(data.today,true)}</small></div></header>
    <section class="panel own"><p><b>${late||soon?[late&&late+' overdue',soon&&soon+' due within 30 days'].filter(Boolean).join(', ')+'.':'Nothing is due in the next 30 days.'}</b>
    Ask your training coordinator if something looks wrong.</p>${transcript(p)}</section>`
}
function credentials(action,id){
  const login=action==='login'
  const username='<label>Username<input autocomplete="username" name="login" required maxlength="48"></label>'
  const current='<label>Current password<input type="password" name="current" autocomplete="current-password" required></label>'
  const free=(data.people??[]).filter(p=>!p.archived && !data.team?.some(u=>u.person===p.id))
  const roles=`<label>Role<select name="role">${['learner','viewer','member','manager'].map(r=>`<option ${r===(id?'learner':'viewer')?'selected':''}>${r}</option>`).join('')}</select></label>
    <label id="whose" ${id?'':'hidden'}>Learner<select name="person"><option value="">Choose…</option>${free.map(p=>`<option value="${p.id}" ${p.id===id?'selected':''}>${esc(p.name)} #${p.id}</option>`).join('')}</select></label>`
  return `<form><input type="hidden" name="action" value="${action}">
    ${action==='password'?current:action==='reset'?`<input type="hidden" name="login" value="${esc(id)}"><p>Give ${esc(id)} this password in person. It works until they choose their own, which they have to do first.</p>`:username}
    <label>${login?'Password':action==='reset'?'Temporary password':'New password'}<input type="password" name="password" autocomplete="${login?'current':'new'}-password" minlength="12" maxlength="256" required></label>
    ${action==='invite'?roles+'<small>Learners see only their own record and choose a new password first. Viewers read everything. Members edit all records. Managers also control access.</small>':''}
    ${login?'':'<small>Use 12–256 characters.</small>'}
    <div role="alert"></div><button class="primary">${login?'Sign in':'Save'}</button></form>`
}
function checkText(report){
  if(!report) return 'No integration test recorded yet. Tests use temporary records and remove them automatically.'
  const source=report.retry?'Automatic retry':report.release?'Automatic · Suite update '+report.release:'Manual'
  const when=report.at?' · '+new Date(report.at).toLocaleString():''
  const outcome=report.error?'Failed. '+report.error:
    `Passed. Test task #${report.initial} stayed open on retry and closed on completion. Training credited ${report.hours} hours and linked renewal #${report.next} for ${fmt(report.renewal,true)}. Test records removed.`
  return source+when+' — '+outcome
}
function showCheck(){
  const result=$('#check-result')
  if(!result || !data.integration) return
  const {running,last,retryAt}=data.integration
  const button=$('[data-action="integration-check"]')
  if(button) button.disabled=running
  const next=retryAt?' Next automatic retry at '+new Date(retryAt).toLocaleString()+'.':''
  const text=(running?'Checking Workflow… ':'')+checkText(last)+next
  if(result.textContent!==text) result.textContent=text
}
const suiteNames={BARTA:'B.A.R.T.A',Desk:'Production Demand Desk',Purchasing:'Purchasing Manager',Shipping:'Shipping & Receiving',
  Safety:'Compliance & Safety',Portal:'Employee Portal'}
// Says which apps are open on this computer. The links work without it.
async function showOpen(){
  try{
    const response=await fetch('/suite')
    if(!response.ok) return
    const open=await response.json()
    for(const label of dialog.querySelectorAll('[data-app]'))
      if(label.dataset.app in open) label.textContent=open[label.dataset.app]?'Open now':'Not open'
  }catch{ /* The links still work. */ }
}
function account(){
  const {user,team,workflow:w}=data
  dialog.classList.add('wide')
  show('Account &amp; suite',`<div class="account"><p>${esc(user.login)} · ${user.role}</p>
    <div class="actions">${btn('password','Change password','outline')}${btn('logout','Sign out','outline')}</div>
    <div role="alert"></div></div>`)
  if(learner()) return scheduleSessionCheck()
  dialog.querySelector('.account [role=alert]').insertAdjacentHTML('beforebegin',`<h3>Workflow</h3>${w.enabled?`<p>${esc(w.duty)} · ${w.pending} pending · ${esc(w.issue || (w.last?'Last connected '+new Date(w.last).toLocaleString():'Connecting…'))}</p>
    <div class="actions"><a href="${esc(w.url)}" target="_blank" rel="noreferrer">Open Workflow ↗</a>${team.length?btn('sync','Sync now','outline'):''}</div>`:'<p>Manual handoffs. Configure the WF settings on the server for automatic delivery.</p>'}
    ${team.length && (w.enabled || data.integration?.last)?`<h3>Last integration test</h3><div class="integration">
      ${w.enabled?btn('integration-check','Run integration test','outline'):''}
      <p id="check-result" role="status"></p>
    </div>`:''}
    ${data.backup?'<h3>Central Storage Backup</h3><p>'+esc(data.backup)+'</p>':''}
    <h3>Business Suite</h3><div class="actions">${Object.entries(data.links).filter(([name])=>name!=='Workflow'||!w.enabled)
      .map(([name,url])=>`<a target="_blank" rel="noreferrer" href="${esc(url)}">${suiteNames[name]??name} ↗<small data-app="${name}"></small></a>`).join('')}</div>
    ${team.length?`<header><h3>Training users</h3>${btn('invite','Add account','primary')}</header>
    ${table(['Username','Role','Access',''],team.map(u=>[esc(u.login),u.role+(u.person?'<small>'+esc(person(u.person).name)+' #'+u.person+(person(u.person).archived?' · Archived, can’t sign in':'')+'</small>':''),u.active?'Active':'Disabled',
      u.login===user.login?'You':'<span class="actions">'+btn('reset:'+u.login,'Reset password','outline')+btn('toggle:'+u.login,u.active?'Disable':'Enable','outline')+'</span>']))}`:''}`)
  showCheck()
  void showOpen()
  scheduleSessionCheck()
}
function filters(){
  const [label,all,options]={
    Assignments:['Filter status','All open',states],People:['Show','Active',['Archived']],Courses:['Show','Active',['Archived']],
    Library:['Business type','All business types',types],Matrix:['Filter role','All roles',roles()]
  }[page] ?? []
  return options?`<select aria-label="${label}"><option value="">${all}</option>${options.map(s=>`<option ${filter===s?'selected':''}>${esc(s)}</option>`).join('')}</select>`:''
}
function roles(){
  const seen=new Map(data.people.filter(p=>!p.archived).map(p=>[p.role.toLowerCase(),p.role]))
  return [...seen.values()].sort((a,b)=>a.localeCompare(b))
}
function render(){
  if(!data.user){
    window.suiteDrafts?.stop()
    dialog.close()
    dialog.innerHTML=''
    $('nav').innerHTML=''
    $('#mode').textContent='Private workspace'
    $('main').innerHTML=`<section class="panel signin"><div class="eyebrow">Continuing education &amp; training</div>
      <h1>${data.setup?'Create first manager':'Sign in'}</h1><p>Use your Training account.</p>
      ${credentials(data.setup?'setup':'login')}</section>`
    return
  }
  if(data.user.temporary){
    window.suiteDrafts?.stop()
    dialog.close()
    $('nav').innerHTML=''
    $('#mode').textContent='Signed in as '+data.user.login
    $('main').innerHTML=`<section class="panel signin"><div class="eyebrow">Continuing education &amp; training</div>
      <h1>Choose your password</h1><p>Someone else knows the one you just used. Pick your own, then sign in with it.</p>
      ${credentials('password')}${btn('logout','Sign out','link')}</section>`
    return
  }
  if(learner()){
    window.suiteDrafts?.stop()
    page='My training'
    $('nav').innerHTML=btn(page,icon('Assignments')+page,'active')+btn('account','Account')
    $('#mode').textContent='Signed in as '+data.user.login
    $('main').innerHTML=ownPage()
    return
  }
  if(page==='My training') page='Overview'
  $('nav').innerHTML=Object.keys(paths).slice(0,7).map(k=>btn(k,icon(k)+k,k===page?'active':'')).join('')
  $('#mode').textContent=data.demo?'Sample data · resets on exit':'Signed in as '+data.user.login
  if(!data.demo) $('nav').innerHTML+=btn('account','Account')
  const primary=!data.people.length||page==='People'?['person','Add person']:!data.courses.length||['Courses','Library'].includes(page)?['course','Add course']:['assign','Assign training']
  $('main').innerHTML=`<header><div><div class="eyebrow">Continuing education &amp; training</div><h1>${page}</h1><small>${fmt(data.today,true)}</small></div>
  <div class="actions">${page==='Overview'?'':btn('export',icon('export')+'CSV','outline')}${page==='People'?btn('import','Import CSV','outline'):''}${btn(primary[0],icon('plus')+primary[1],'primary')}</div></header>
  ${page==='Overview'?overview():`<section class="panel"><header><input type="search" placeholder="Search ${page.toLowerCase()}…" aria-label="Search" value="${esc(query)}">
  ${filters()}</header><div id="results">${results()}</div></section>${page==='Courses'?requirements():''}`}`
  if(!data.demo && ['manager','member'].includes(data.user.role)){
    window.suiteDrafts?.start(['Continuing Education & Training',data.user.login,data.user.role,data.workspace],data.version,{
      actions:['person','course','assign','record'],
      open({action,record}){
        if(action==='record' && !data.assignments.some(a=>String(a.id)===record)) return false
        if(['person','course'].includes(action) && record && !data[action==='person'?'people':'courses'].some(r=>String(r.id)===record)) return false
        if(action==='assign' && (!data.courses.length || !data.people.length)) return false
        dialog.classList.remove('wide')
        form(action,Number(record))
        return true
      },
      after(editor){
        if(editor.dataset.draft==='record') editor.elements.hours.disabled=editor.elements.outcome.value!=='Passed'
      }
    })
  }else window.suiteDrafts?.stop()
}
function show(title,html){
  dialog.innerHTML=`<header><h2>${title}</h2>${btn('close','Close','link')}</header>${html}`
  if(!dialog.open) dialog.showModal()
}
// A list of known roles to choose from. New ones can still be typed.
const roleList=all=>`<datalist id="roles">${[...(all?[everyone]:[]),...roles()].map(r=>`<option value="${esc(r)}">`).join('')}</datalist>`
function form(action,id,key){
  const field=(label,key,type='text',attrs='')=>`<label>${label}<input name="${key}" type="${type}" ${attrs} ${key==='company'?'':'required'}></label>`
  const text=v=>v===undefined?'':`value="${esc(v)}"`
  const old=(id && {person,course}[action]?.(id)) || {}
  const hidden=(key,value)=>`<input type="hidden" name="${key}" value="${value}">`
  const reason=field('Reason','reason','text','maxlength="300"')
  let save='Save'
  const hours=(v)=>field('CE hours','hours','number',`min="0" max="8760" step=".01" value="${v}"`)
  const select=(label,key,list,selected)=>`<label>${label}<select name="${key}" required><option value="">Choose…</option>${list.filter(x=>!x.archived).map(x=>`<option value="${x.id}" ${selected===x.id?'selected':''}>${esc(x.name)}${key==='person'?' #'+x.id:''}</option>`).join('')}</select></label>`
  let html='',title='',after=''
  const target=['archive','restore'].includes(action)?[key.split('-')[0],{person,course}[key.split('-')[0]](Number(key.split('-')[1]))]:null
  if(action==='person'){
    title=id?'Edit person':'Add person'
    html=(id?hidden('id',id):'')+field('Full name','name','text',text(old.name))+
      field('Role','role','text',text(old.role)+' list="roles"')+roleList()+field('Contractor company (optional)','company','text',text(old.company))+
      field('Annual CE goal in hours (0 for none)','goal','number',`value="${old.goal??0}" min="0" step=".01"`)
  }else if(action==='course'){
    title=id?'Edit course':'Add course'
    html=(id?hidden('id',id):'')+field('Course title','name','text',text(old.name))+hours(old.hours??1)+
      field('Renew after days (0 for one time)','days','number',`min="0" max="3650" value="${old.days??0}"`)+
      (id?'<small>Hours and renewal changes apply to assessments recorded from now on.</small>':'')
  }else if(action==='assign'){
    if(!data.people.length) return form('person')
    title='Assign training'
    html=select('Learner','person',data.people)+select('Course','course',data.courses,id)+field('Due date','due','date')
  }else if(action==='review'){
    const s=data.answers.find(s=>s.id===id),a=answerCourse(s),c=course(a.course)
    title='Review answers'
    html=hidden('id',id)+`<b>${esc(person(a.person).name)} · ${esc(c.name)}</b>${answered(s)}
      ${lessonFor(c.name)?`<p><b>Practical check.</b> ${esc(lessonFor(c.name).check)}</p>`:''}
      ${field('Assessment date','day','date',`value="${data.today}" max="${data.today}"`)}
      <label>Result<select name="outcome"><option>Passed</option><option>Needs retry</option></select></label>
      ${hours(c.hours)}${field('Instructor or provider','instructor')}${field('Evidence reference','evidence','text',`value="Answers #${id}"`)}
      <label>Note to the learner (optional)<textarea name="note" rows="2" maxlength="500"></textarea></label>
      <small>Pass someone only after the practical check. After a retry they can answer again.</small>`
  }else if(action==='class'){
    const c=course(id),open=new Map(active(id).map(a=>[a.person,a]))
    const rank=p=>{const a=open.get(p.id);return !a?2:qualified(a,data.today)?1:0}
    title='Record a class'
    save='Record passes'
    html=`<b>${esc(c.name)}</b>${hidden('course',id)}${field('Class date','day','date',`value="${data.today}" max="${data.today}"`)}
      ${hours(c.hours)}${field('Instructor or provider','instructor')}${field('Sign-in sheet or evidence reference','evidence')}
      <fieldset><legend>Who passed?</legend>${data.people.filter(p=>!p.archived).sort((a,b)=>rank(a)-rank(b)).map(p=>
        `<label class="check"><input type="checkbox" name="people" value="${p.id}"><span>${esc(p.name)} #${p.id}<small>${esc(p.role)} · ${standing(open.get(p.id))||'Not assigned'}</small></span></label>`).join('')}</fieldset>
      <small>Tick only people who passed. Anyone not assigned yet is assigned. Record retries one at a time.</small>`
  }else if(action==='import'){
    title='Import people'
    save='Import'
    html=`<p>Save a spreadsheet as CSV with a heading row. <b>Name</b> and <b>Role</b> are needed. <b>Company</b> and <b>Goal</b> are optional.</p>
      <label>CSV file<input type="file" accept=".csv,text/csv" id="csv-file"></label>
      <label>Or paste the rows<textarea name="text" rows="7" required placeholder="Name,Role,Company,Goal"></textarea></label>
      <small>People already listed with the same name, role and company are skipped.</small>`
  }else if(action==='require'){
    title='Required course'
    html=field('Role','role','text',`list="roles" value="${everyone}"`)+roleList(true)+select('Course','course',data.courses)+
      field('Days to finish','days','number','min="0" max="3650" value="30"')+
      `<small>${everyone} covers all learners. People who already have the course keep their dates.</small>`
  }else if(action==='unrequire'){
    const r=data.requirements.find(r=>r.id===id)
    title='Remove requirement'
    save='Remove'
    html=hidden('id',id)+`<p>Stop assigning ${esc(course(r.course).name)} to ${esc(r.role)}? Existing assignments stay.</p>`
  }else if(action==='void'){
    const r=data.records.find(r=>r.id===id)
    title='Void assessment'
    save='Void assessment'
    html=hidden('id',id)+`<b>${esc(person(r.person).name)} · ${esc(course(r.course).name)}</b><p>${r.outcome} on ${fmt(r.day,true)} · ${r.hours} h</p>
      <p>The entry stays in history, marked as voided, and its hours are removed. If it set the current deadline, the earlier deadline comes back.</p>${reason}`
  }else if(action==='archive'||action==='restore'){
    const [kind,row]=target
    title=(action==='archive'?'Archive ':'Restore ')+kind
    save=action==='archive'?'Archive':'Restore'
    html=hidden('kind',kind)+hidden('id',row.id)+`<b>${esc(row.name)}</b><p>${action==='restore'?'Open assignments return with their earlier deadlines.':
      kind==='person'?'Their deadlines stop. The transcript is kept and you can restore them later.':'Its deadlines stop for everyone. Past assessments and hours are kept.'}</p>`
  }else if(action==='change'){
    const a=data.assignments.find(x=>x.id===id)
    title=a.ended?'Reopen assignment':'Change assignment'
    save=a.ended?'Reopen':'Save due date'
    html=`<b>${esc(person(a.person).name)} · ${esc(course(a.course).name)}</b>${hidden('assignment',id)}
      ${a.ended?'<p>Ended. '+esc(a.ended)+'</p>':''}${field('Due date','due','date',`value="${a.due??''}"`)}${reason}`
    if(!a.ended) after=`<form class="split">${hidden('action','end')}${hidden('assignment',id)}<h3>Training no longer needed?</h3>${reason}
      <div role="alert"></div><button class="primary danger">End assignment</button></form>`
  }else{
    title='Record assessment'
    const a=data.assignments.find(x=>x.id===id), c=course(a.course)
    html=`<b>${esc(person(a.person).name)} · ${esc(c.name)}</b>
    <input type="hidden" name="assignment" value="${id}">${field('Assessment date','day','date',`value="${data.today}" max="${data.today}"`)}
    <label>Result<select name="outcome"><option>Passed</option><option>Needs retry</option></select></label>
    ${hours(c.hours)}${field('Instructor or provider','instructor')}${field('Certificate ID or evidence reference','evidence')}
    <small>Retries earn no hours and keep the existing deadline. A manager can void a wrong entry.</small>
    ${data.workflow.enabled?'<small>Workflow handoffs are automatic.</small>':btn('draft:'+id,'Prepare Workflow task','outline')}`
  }
  show(title,`<form data-draft="${action}" data-record="${action==='assign'?'':id||''}"><input type="hidden" name="action" value="${action}">${html}<div role="alert"></div><button class="primary">${save}</button></form>${after}`)
}
function download(){
  const list=rows()
  const {taken,cell}=matrix()
  const lines={
    Matrix:[['Learner ID','Name','Role',...taken.flatMap(c=>[c.name,c.name+' date'])],p=>[p.id,p.name,p.role,...taken.flatMap(c=>{
      const a=cell(p,c)
      return a?[qualified(a,data.today)?'Qualified':a.passed?'Expired':'Not yet passed',a.due]:['','']
    })]],
    Assignments:[['Learner ID','Name','Course','Due','Last pass','Status'],r=>[r.person,person(r.person).name,course(r.course).name,r.due,r.passed,status(r,data.today)]],
    People:[['ID','Name','Role','Contractor','Annual goal',year()+' hours'],p=>[p.id,p.name,p.role,p.company,p.goal,earned(data.records,p.id,year())]],
    Library:[['Program','For','Basis','Hours','Renewal days','Rule','Source','Business types'],p=>[p.name,p.who,p.basis,p.hours,p.days,p.rule,p.url,(p.types||['All']).join('; ')]],
    Courses:[['ID','Course','Hours','Renewal days'],c=>[c.id,c.name,c.hours,c.days]],
    History:[['Date','Learner ID','Name','Course','Result','Hours','Instructor','Evidence','Renew by','Voided'],r=>[r.day,r.person,person(r.person).name,course(r.course).name,r.outcome,r.voided?0:r.hours,r.instructor,r.evidence,r.voided?'':r.renewal,r.voided]]
  }[page]
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv([lines[0],...list.map(lines[1])])],{type:'text/csv'}))
  a.download='Training-'+page+'-'+data.today+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
document.addEventListener('click',async e=>{
  const command=e.target.closest('[data-action]')?.dataset.action
  if(!command) return
  const [action,key]=command.split(':'),id=Number(key)
  if(action==='account'){
    try{await request();render();if(data.user) account()}
    catch{$('#notice').textContent='Could not refresh the account. Reload and try again.'}
    return
  }
  if(action==='integration-check'){
    const button=e.target.closest('button')
    const result=$('#check-result')
    button.disabled=true
    result.textContent='Checking the connected Workflow server…'
    try {
      const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action})})
      const report=await response.json()
      if(!response.ok) throw Error(report.error)
      if(!report.cleaned) throw Error('Cleanup could not be confirmed.')
      result.textContent=checkText(report)
    }catch(err){result.textContent=err.message}
    finally{button.disabled=false;await checkSession()}
    return
  }
  if(['sync','toggle','logout'].includes(action)){
    e.target.disabled=true
    try{
      await request({action,login:key,active:key?!data.team.find(u=>u.login===key).active:undefined})
      render()
      if(data.user) account()
    }catch(err){if(dialog.open) dialog.querySelector('[role=alert]').textContent=err.message}
    finally{e.target.disabled=false}
    return
  }
  if(['invite','password','reset'].includes(action)){
    dialog.classList.remove('wide')
    return show({invite:'Add account',password:'Change password',reset:'Reset password'}[action],credentials(action,action==='reset'?key:id))
  }
  if(action==='close') return dialog.close()
  if(action==='export') return download()
  if(action==='print'){
    const copy=document.createElement('article')
    copy.innerHTML=(dialog.open?dialog:$('main')).innerHTML
    document.body.append(copy)
    try{window.print()}finally{copy.remove()}
    return
  }
  if(action==='profile'){
    const p=person(id)
    dialog.classList.add('wide')
    const signIn=!data.demo && data.user.role==='manager' && !p.archived && !data.team.some(u=>u.person===id)
    show(esc(p.name)+' · #'+id,`<p>${esc(p.role)} · ${esc(p.company)||'Employee'}${p.archived?' · Archived':''}</p>
      <div class="actions">${btn('person:'+id,'Edit','outline')}${signIn?btn('invite:'+id,'Add sign-in','outline'):''}${btn((p.archived?'restore':'archive')+':person-'+id,p.archived?'Restore':'Archive','outline')}</div>
      ${transcript(p)}`)
    return
  }
  if(action==='program'){
    dialog.classList.add('wide')
    return show(esc(programs[id].name),lesson(programs[id]))
  }
  if(action==='answers'){
    const s=data.answers.find(s=>s.id===id),a=answerCourse(s)
    dialog.classList.add('wide')
    return show('Answers #'+id,`<p><b>${esc(person(a.person).name)} · ${esc(course(a.course).name)}</b></p>
      <p>Sent ${sent(s)} · ${s.outcome?s.outcome+(s.reviewer?', reviewed by '+esc(s.reviewer):''):'Waiting for review'}</p>${s.note?'<p>'+esc(s.note)+'</p>':''}
      <div class="lesson">${answered(s)}</div>${!s.outcome && !a.ended?btn('review:'+id,'Review','primary'):''}`)
  }
  if(action==='adopt'){
    const {name,hours,days}=programs[id],button=e.target.closest('button')
    button.disabled=true
    try{
      await request({action:'course',version:data.version,name,hours,days})
      if(!data.user) return render()
      if($('#results')) $('#results').innerHTML=results()
      if(dialog.open) show(esc(name),lesson(programs[id]))
      notify('Added to Courses')
    }catch(err){
      button.disabled=false
      notify(err.message)
    }
    return
  }
  if(action==='roster'){
    const c=course(id),list=active(id),program=programs.findIndex(p=>p.name.toLowerCase()===c.name.toLowerCase())
    dialog.classList.add('wide')
    show(esc(c.name),`<p>${c.hours} h · ${renews(c.days)} · ${list.filter(a=>qualified(a,data.today)).length} of ${list.length} qualified today${c.archived?' · Archived':''}</p>
      <div class="actions">${program<0?'':btn('program:'+program,'Open lesson','outline')}${c.archived?'':btn('class:'+id,'Record class','outline')+btn('assign:'+id,'Assign','outline')}${btn('course:'+id,'Edit','outline')}
      ${btn((c.archived?'restore':'archive')+':course-'+id,c.archived?'Restore':'Archive','outline')}</div>${assignments(list,true)}`)
    return
  }
  if(action==='draft'){
    const a=data.assignments.find(r=>r.id===id)
    const draft='Review training #'+id+' — '+course(a.course).name+'\nLearner #'+a.person+' · '+(a.due?'Due '+a.due:'No deadline')+'\nConfirm attendance and return evidence to the training coordinator.'
    const button=e.target.closest('button')
    button.outerHTML=`<label>Copy into a new Workflow task. Nothing is sent.<textarea rows="5" readonly>${esc(draft)}</textarea></label>`
    $('textarea').select()
    return
  }
  dialog.classList.remove('wide')
  if(entries.includes(action) || managerActions.includes(action)) return form(action,id,key)
  page=action==='filter'?'Assignments':action
  filter=key||''
  query=''
  render()
  window.scrollTo(0,0)
})
document.addEventListener('input',e=>{
  if(e.target.closest('#drafts')) return
  if(e.target.matches('main input[type=search]')) query=e.target.value
  else if(e.target.matches('main select')) filter=e.target.value
  else if(e.target.name==='role' && $('#whose')) {
    $('#whose').hidden=e.target.value!=='learner'
    return
  }
  else if(e.target.name==='outcome') {
    $('input[name=hours]').disabled=e.target.value!=='Passed'
    return
  } else return
  $('#results').innerHTML=results()
})
function notify(text){
  $('#notice').textContent=text
  clearTimeout(timer)
  timer=setTimeout(()=>$('#notice').textContent='',2400)
}
async function request(payload){
  const response=await fetch('/api',payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})
  const result=await response.json()
  if(!response.ok){
    if(response.status===401 && data?.user){data={user:null};render()}
    throw Error(result.error)
  }
  data=result
  scheduleSessionCheck()
}
document.addEventListener('change',async e=>{
  if(e.target.id==='csv-file' && e.target.files[0]) $('textarea[name=text]').value=await e.target.files[0].text()
})
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const form=e.target
  const save=form.querySelector('.primary')
  save.disabled=true
  try{
    const values=new FormData(form)
    const payload=Object.fromEntries(values)
    if(payload.action==='class' && !(payload.people=values.getAll('people')).length) throw Error('Tick at least one person.')
    if(payload.action==='answer') payload.answers=values.getAll('answers')
    const before=data.people?.length
    await request({...payload,version:data.version})
    window.suiteDrafts?.discard(form)
    dialog.close()
    page={assign:'Assignments',person:'People',course:'Courses',record:'History',class:'History'}[payload.action]||(data.user?page:'Overview')
    if(!['change','end','void'].includes(payload.action)) query=filter=''
    render()
    if(['invite','reset'].includes(payload.action)) account()
    notify(payload.action==='answer'?'Sent for review':payload.action==='import'?'People added: '+(data.people.length-before):'Saved')
  }catch(err){
    if(form.isConnected) form.querySelector('[role=alert]').textContent=err.message
  }finally{save.disabled=false}
})
window.suiteEditor={busy:()=>!!document.querySelector('button:disabled.primary')}
window.addEventListener('suite-reconnected',()=>location.reload())
try{await request();render()}catch(e){$('main').textContent='Unable to load records. Check the server and reload.'}

// Keep the session heartbeat, checking sooner while a handoff is in flight.
// Update status in place so searches, scroll position and open forms survive.
function scheduleSessionCheck(){
  clearTimeout(sessionTimer)
  if(!data?.user || data.demo) return
  const w=data.workflow
  const watching=page==='Overview' || (dialog.open && $('#check-result'))
  sessionTimer=setTimeout(checkSession,w.syncing?500:data.integration?.running?1000:w.pending || watching?5000:30000)
}
async function checkSession(){
  const snapshot=data
  try{
    const response=await fetch('/session',{signal:AbortSignal.timeout(8000)})
    if(!response.ok) return
    const session=await response.json()
    if(snapshot!==data) return
    if(session.user?.login!==data.user.login || session.user.temporary!==data.user.temporary) return location.reload()
    if(!session.workflow) return
    data.workflow=session.workflow
    data.integration=session.integration
    data.integrationWarning=session.integrationWarning
    const warning=$('#integration-warning')
    if(warning) warning.hidden=!data.integrationWarning
    showCheck()
    for(const label of document.querySelectorAll('[data-task]')){
      const text=taskLabel(Number(label.dataset.task))
      if(label.textContent!==text) label.textContent=text
    }
  }catch{ /* Retry when the local server returns. */ }
  finally{if(snapshot===data) scheduleSessionCheck()}
}
